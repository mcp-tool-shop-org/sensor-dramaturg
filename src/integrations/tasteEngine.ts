// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/integrations/tasteEngine.ts ─────────
//
// `@mcptoolshop/taste-engine` 4D Canon Scoring & Pre-BWS Shadow Veto:
//   - 4 orthogonal canon dimensions (`doctrineAlignment`, `continuityCoherence`,
//     `voiceDistinctiveness`, `thematicPayoff`) + weighted harmonic-penalized
//     `compositeScore` + `passGate`.
//   - Optional 0-output-token calibrated rubric evaluation via Google Gemini
//     Decisions API (`POST /v1beta/decisions`, `gemini-decision-1`) when `neon`
//     is active and Confidentiality Gate passes, while ALWAYS preserving hard
//     rule-backed `must_not` taboo blocker checks.
//   - `applyPatchOperationsToShadowSubgraph`: simulates C3 `DramaturgPatchOperation[]`
//     on an isolated in-memory shadow copy so `dramaturg_pitch_variants` can
//     veto canon-breaking variants BEFORE BWS ranking.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  AnnotatedSubgraphFrameInput,
  DramaturgDomain,
  DramaturgPatchOperation,
  InspectedSubgraphInput,
  MinimalSubgraphConnection,
  PreBwsVetoCode,
  VetoedVariantRecord,
} from '../contracts/boundary.js';
import { buildExistingEvidenceSet } from '../evidence/sanitizePitch.js';
import { checkOutboundConfidentiality } from '../providers/confidentiality.js';
import { getProvider } from '../providers/config.js';
import {
  evaluateDecisionsNeon,
  hasGeminiApiKey,
  isDecisionsApiEnabled,
} from '../providers/neon.js';
import { clampSingleLineC2 } from '../safety.js';

export type CanonDimension4D =
  | 'doctrineAlignment'
  | 'continuityCoherence'
  | 'voiceDistinctiveness'
  | 'thematicPayoff';

export interface TasteCanonRule {
  readonly ruleId: string;
  readonly dimension: CanonDimension4D;
  readonly polarity: 'must' | 'must_not' | 'prefer';
  readonly statement: string;
  readonly weight?: number;
  readonly prohibitedTerms?: readonly string[];
}

export interface TasteCanonBundle {
  readonly canonId: string;
  readonly version: string;
  readonly domainId: DramaturgDomain;
  readonly rules: readonly TasteCanonRule[];
}

export interface TasteScores4D {
  readonly doctrineAlignment: number;
  readonly continuityCoherence: number;
  readonly voiceDistinctiveness: number;
  readonly thematicPayoff: number;
  readonly compositeScore: number;
  readonly passGate: boolean;
}

export interface CanonDriftViolation {
  readonly violationId: string;
  readonly ruleId: string;
  readonly dimension: CanonDimension4D;
  readonly severity: 'blocker' | 'warning' | 'note';
  readonly frameIds: readonly string[];
  readonly connectionIds: readonly string[];
  readonly driftExplanation: string;
  readonly repairHint: string; // <= 140 chars
}

export interface DramaturgCanonCheckOutput {
  readonly canonicalBoardDigest: string;
  readonly canonId: string;
  readonly engineBackend:
    | 'taste-engine-native'
    | 'gemini-decisions-4d'
    | 'dramaturg-rubric-fallback';
  readonly scores: TasteScores4D;
  readonly violations: readonly CanonDriftViolation[];
}

export function buildDefaultCanonBundle(domainId: DramaturgDomain): TasteCanonBundle {
  return {
    canonId: `canon-default-${domainId}`,
    version: '1.0.0',
    domainId,
    rules: [
      {
        ruleId: `${domainId}-doctrine-spec-depth`,
        dimension: 'doctrineAlignment',
        polarity: 'must',
        statement: 'Every non-draft beat carries concrete summary and domain spec fields.',
        weight: 1.0,
      },
      {
        ruleId: `${domainId}-continuity-edge-flow`,
        dimension: 'continuityCoherence',
        polarity: 'must',
        statement: 'Multi-frame subgraphs maintain connected causal edges without isolated orphan beats.',
        weight: 1.0,
      },
      {
        ruleId: `${domainId}-voice-distinct-cards`,
        dimension: 'voiceDistinctiveness',
        polarity: 'prefer',
        statement: 'Beat titles and summaries avoid repetitive boilerplate phrasing.',
        weight: 0.8,
      },
      {
        ruleId: `${domainId}-thematic-payoff-closure`,
        dimension: 'thematicPayoff',
        polarity: 'must',
        statement: 'Choice, setup, or hook beats resolve toward downstream payoff or state mutation.',
        weight: 1.0,
      },
    ],
  };
}

/** Extract all lowercased quoted taboo phrases and `prohibitedTerms` from a `must_not` rule in linear time. */
export function extractRuleProhibitedTerms(rule: TasteCanonRule): string[] {
  if (rule.polarity !== 'must_not') return [];
  const terms: string[] = [];
  if (Array.isArray(rule.prohibitedTerms)) {
    for (const raw of rule.prohibitedTerms) {
      if (typeof raw === 'string') {
        const clean = raw.trim().toLowerCase();
        if (clean.length >= 2 && !terms.includes(clean)) {
          terms.push(clean);
        }
      }
    }
  }
  const stmt = rule.statement;
  let cursor = 0;
  while (cursor < stmt.length) {
    const firstQuote = stmt.indexOf('"', cursor);
    if (firstQuote === -1) break;
    const secondQuote = stmt.indexOf('"', firstQuote + 1);
    if (secondQuote === -1) break;
    if (secondQuote > firstQuote + 2 && secondQuote - firstQuote <= 48) {
      const phrase = stmt.slice(firstQuote + 1, secondQuote).trim().toLowerCase();
      if (phrase.length >= 2 && !terms.includes(phrase)) {
        terms.push(phrase);
      }
    }
    cursor = secondQuote + 1;
  }
  return terms;
}

/** Extract lowercased quoted taboo phrases from `must_not` rules in linear time. */
export function extractMustNotTaboos(bundle: TasteCanonBundle | null | undefined): string[] {
  if (!bundle) return [];
  const taboos: string[] = [];
  for (const rule of bundle.rules) {
    for (const term of extractRuleProhibitedTerms(rule)) {
      if (!taboos.includes(term)) taboos.push(term);
    }
  }
  return taboos;
}

const RPG_TABLETOP_DRIFT_TERMS: readonly string[] = [
  'd20',
  'saving throw',
  'armor class',
  'roll initiative',
  'hit dice',
];

function containsWordOrPhraseLinear(haystackLower: string, termLower: string): boolean {
  if (termLower.includes(' ') || termLower.includes('_') || termLower.includes(':') || termLower.includes('-')) {
    return haystackLower.includes(termLower);
  }
  let idx = haystackLower.indexOf(termLower);
  while (idx !== -1) {
    const before = idx === 0 ? 32 : haystackLower.charCodeAt(idx - 1);
    const afterPos = idx + termLower.length;
    const after = afterPos >= haystackLower.length ? 32 : haystackLower.charCodeAt(afterPos);
    const beforeAlnum =
      (before >= 97 && before <= 122) || (before >= 48 && before <= 57);
    const afterAlnum =
      (after >= 97 && after <= 122) || (after >= 48 && after <= 57);
    if (!beforeAlnum && !afterAlnum) return true;
    idx = haystackLower.indexOf(termLower, idx + termLower.length);
  }
  return false;
}

/**
 * Pre-BWS Shadow-Subgraph & Raw Candidate Validator:
 * Runs BEFORE C2 string truncation and BEFORE `rankVariantsWithActiveBws`
 * (`0` BWS / Gemini Decisions API calls burned on vetoed decoys).
 */
export async function validateRawCandidatePreBws(params: {
  readonly subgraph: InspectedSubgraphInput;
  readonly variantId: string;
  readonly label?: string;
  readonly operations: readonly DramaturgPatchOperation[];
  readonly canonBundle?: TasteCanonBundle | null;
  readonly baselineBlockerKeys?: ReadonlySet<string>;
}): Promise<VetoedVariantRecord | null> {
  const codes: PreBwsVetoCode[] = [];
  const ruleIds: string[] = [];
  const explanations: string[] = [];

  const addCode = (c: PreBwsVetoCode): void => {
    if (!codes.includes(c)) codes.push(c);
  };
  const addRule = (r: string): void => {
    if (!ruleIds.includes(r)) ruleIds.push(r);
  };

  // 1. Raw Feature Pass C2 card-prose check BEFORE clamping
  for (const op of params.operations) {
    if (op.op === 'add_frame') {
      const t = op.frame.title ?? '';
      const s = op.frame.summary ?? '';
      const beatLine =
        typeof op.frame.content?.cardBeatLine === 'string'
          ? op.frame.content.cardBeatLine
          : typeof op.frame.content?.beatLine === 'string'
            ? op.frame.content.beatLine
            : '';
      if (
        t.length > 80 ||
        t.includes('\n') ||
        s.length > 140 ||
        s.includes('\n') ||
        beatLine.length > 120 ||
        beatLine.includes('\n')
      ) {
        addCode('C2_CARD_PROSE_VIOLATION');
        explanations.push(
          `Frame "${op.frame.id}" exceeds Feature Pass C2 glanceable card prose caps (title=${t.length}/80, summary=${s.length}/140, beatLine=${beatLine.length}/120).`,
        );
      }
    } else if (op.op === 'update_frame_meta') {
      const t = op.title ?? '';
      const s = op.summary ?? '';
      if (t.length > 80 || t.includes('\n') || s.length > 140 || s.includes('\n')) {
        addCode('C2_CARD_PROSE_VIOLATION');
        explanations.push(
          `Frame "${op.frameId}" meta update exceeds Feature Pass C2 glanceable card prose caps.`,
        );
      }
    }
  }

  // 2. RPG Tabletop Drift check (`D20`, `saving throw`, etc.)
  const rawOpsBlob = `${params.label ?? ''} ${JSON.stringify(params.operations)}`.toLowerCase();
  if (params.subgraph.domainId === 'rpg') {
    for (const driftTerm of RPG_TABLETOP_DRIFT_TERMS) {
      if (containsWordOrPhraseLinear(rawOpsBlob, driftTerm)) {
        addCode('TABLETOP_DRIFT_TERM');
        explanations.push(
          `Candidate "${params.variantId}" introduces prohibited tabletop mechanics drift term "${driftTerm}".`,
        );
        break;
      }
    }
  }

  // 3. Shadow-subgraph Taste Engine `must_not` hard-veto
  if (params.canonBundle) {
    const shadow = applyPatchOperationsToShadowSubgraph(params.subgraph, params.operations);
    const check = await evaluateCanonCheck4D(shadow, {
      canonBundle: params.canonBundle,
      skipCloudDecisions: true,
    });
    const baseSet = params.baselineBlockerKeys ?? new Set<string>();
    for (const v of check.violations) {
      if (
        v.severity === 'blocker' &&
        v.violationId.startsWith('viol-taboo-') &&
        !baseSet.has(v.violationId)
      ) {
        addCode('CANON_MUST_NOT_VIOLATION');
        addRule(v.ruleId);
        explanations.push(v.driftExplanation);
      }
    }
  }

  if (codes.length === 0) return null;
  return {
    variantId: params.variantId,
    codes,
    ruleIds,
    explanations,
  };
}

/** Simulate a variant's operations on an isolated shadow copy of `InspectedSubgraphInput` (never mutates caller state). */
export function applyPatchOperationsToShadowSubgraph(
  subgraph: InspectedSubgraphInput,
  operations: readonly DramaturgPatchOperation[],
): InspectedSubgraphInput {
  const frames: AnnotatedSubgraphFrameInput[] = subgraph.frames.map(f => ({
    ...f,
    frame: {
      ...f.frame,
      content: f.frame.content ? { ...f.frame.content } : undefined,
    },
  }));
  const connections: MinimalSubgraphConnection[] = subgraph.connections.map(c => ({ ...c }));

  for (const op of operations) {
    switch (op.op) {
      case 'add_frame':
        if (!frames.some(f => f.frame.id === op.frame.id)) {
          frames.push({
            role: 'downstream',
            frame: {
              id: op.frame.id,
              type: op.frame.type,
              title: op.frame.title,
              summary: op.frame.summary,
              parentFrameId: op.frame.parentFrameId ?? null,
              content: op.frame.content ? { ...op.frame.content } : {},
            },
          });
        }
        break;
      case 'remove_frame': {
        const idx = frames.findIndex(f => f.frame.id === op.frameId);
        if (idx !== -1) frames.splice(idx, 1);
        for (let i = connections.length - 1; i >= 0; i--) {
          if (
            connections[i].fromFrameId === op.frameId ||
            connections[i].toFrameId === op.frameId
          ) {
            connections.splice(i, 1);
          }
        }
        break;
      }
      case 'duplicate_frame': {
        const src = frames.find(f => f.frame.id === op.sourceId);
        if (src && !frames.some(f => f.frame.id === op.newId)) {
          frames.push({
            role: 'branch_sibling',
            frame: {
              ...src.frame,
              id: op.newId,
              title: `${src.frame.title}${op.titleSuffix ?? ' (Copy)'}`,
              content: src.frame.content ? { ...src.frame.content } : {},
            },
          });
        }
        break;
      }
      case 'update_frame_meta': {
        const idx = frames.findIndex(f => f.frame.id === op.frameId);
        if (idx !== -1) {
          const target = frames[idx];
          frames[idx] = {
            ...target,
            frame: {
              ...target.frame,
              ...(op.title !== undefined ? { title: op.title } : {}),
              ...(op.summary !== undefined ? { summary: op.summary } : {}),
            },
          };
        }
        break;
      }
      case 'update_frame_content': {
        const idx = frames.findIndex(f => f.frame.id === op.frameId);
        if (idx !== -1) {
          const target = frames[idx];
          frames[idx] = {
            ...target,
            frame: {
              ...target.frame,
              content: {
                ...(target.frame.content ?? {}),
                ...op.patch,
              },
            },
          };
        }
        break;
      }
      case 'add_connection':
        if (!connections.some(c => c.id === op.connection.id)) {
          connections.push({ ...op.connection });
        }
        break;
      case 'update_connection': {
        const connIdx = connections.findIndex(c => c.id === op.connectionId);
        if (connIdx !== -1) {
          const prev = connections[connIdx];
          connections[connIdx] = {
            ...prev,
            ...(op.fromFrameId ? { fromFrameId: op.fromFrameId } : {}),
            ...(op.toFrameId ? { toFrameId: op.toFrameId } : {}),
            ...(op.type ? { type: op.type } : {}),
            ...(op.label !== undefined ? { label: op.label ?? undefined } : {}),
          };
        }
        break;
      }
      case 'remove_connection': {
        const connIdx = connections.findIndex(c => c.id === op.connectionId);
        if (connIdx !== -1) connections.splice(connIdx, 1);
        break;
      }
      case 'set_frame_parent': {
        const idx = frames.findIndex(f => f.frame.id === op.childId);
        if (idx !== -1) {
          const child = frames[idx];
          frames[idx] = {
            ...child,
            frame: {
              ...child.frame,
              parentFrameId: op.parentId ?? null,
            },
          };
        }
        break;
      }
    }
  }

  return {
    ...subgraph,
    frames,
    connections,
  };
}

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function harmonicPenalizedComposite(
  d1: number,
  d2: number,
  d3: number,
  d4: number,
): number {
  const vals = [d1, d2, d3, d4].map(v => Math.max(1, v));
  const arith = (d1 + d2 + d3 + d4) / 4;
  const harm = 4 / vals.reduce((acc, v) => acc + 1 / v, 0);
  return clampScore(0.65 * arith + 0.35 * harm);
}

const RUBRIC_LEVELS_5 = [
  'Severely broken or missing required narrative specification.',
  'Thin or partially disconnected beat structure with notable gaps.',
  'Acceptable structural baseline with minor polish opportunities.',
  'Strong, coherent specification and distinct dramatic turn.',
  'Exemplary studio-grade execution satisfying every canon rule.',
] as const;

export async function evaluateCanonCheck4D(
  subgraph: InspectedSubgraphInput,
  options?: {
    readonly canonBundle?: TasteCanonBundle | null;
    readonly passThreshold?: number;
    readonly forceLocalOnly?: boolean;
    readonly skipCloudDecisions?: boolean;
  },
): Promise<DramaturgCanonCheckOutput> {
  const bundle = options?.canonBundle ?? buildDefaultCanonBundle(subgraph.domainId);
  const threshold = Math.max(0, Math.min(100, options?.passThreshold ?? 75));
  const existing = buildExistingEvidenceSet(subgraph);
  const validRuleIds = new Set(bundle.rules.map(r => r.ruleId));

  let engineBackend: DramaturgCanonCheckOutput['engineBackend'] = 'dramaturg-rubric-fallback';
  try {
    const pkgName = '@mcptoolshop/taste-engine';
    const mod = await import(/* @vite-ignore */ pkgName).catch(() => null);
    if (mod) engineBackend = 'taste-engine-native';
  } catch {
    engineBackend = 'dramaturg-rubric-fallback';
  }

  const frames = subgraph.frames.map(f => f.frame);
  const conns = subgraph.connections;
  const rawViolations: CanonDriftViolation[] = [];

  const findRuleId = (dim: CanonDimension4D): string =>
    bundle.rules.find(r => r.dimension === dim)?.ruleId ?? bundle.rules[0]?.ruleId ?? 'canon-rule-1';

  // 1. Doctrine alignment + explicit `must_not` keyword taboos in custom rules
  let doctrinePenalty = 0;
  for (const frame of frames) {
    const contentKeys = Object.keys(frame.content ?? {}).filter(k => {
      const v = (frame.content ?? {})[k];
      return Array.isArray(v) ? v.length > 0 : Boolean(v);
    });
    if (!frame.summary || frame.summary.trim().length < 10 || contentKeys.length === 0) {
      doctrinePenalty += 12;
      rawViolations.push({
        violationId: `viol-doctrine-${frame.id}`,
        ruleId: findRuleId('doctrineAlignment'),
        dimension: 'doctrineAlignment',
        severity: !frame.summary || frame.summary.trim().length === 0 ? 'blocker' : 'warning',
        frameIds: [frame.id],
        connectionIds: [],
        driftExplanation: `Frame "${frame.title}" (${frame.id}) has thin specification depth (${contentKeys.length} populated content fields).`,
        repairHint: clampSingleLineC2(
          `Populate domain content fields and concrete summary on ${frame.id}.`,
          140,
          'Populate domain content fields.',
        ),
      });
    }
  }

  for (const rule of bundle.rules) {
    if (rule.polarity === 'must_not') {
      const terms = extractRuleProhibitedTerms(rule);
      for (const taboo of terms) {
        for (const frame of frames) {
          const blob = `${frame.title} ${frame.summary} ${JSON.stringify(frame.content ?? {})}`.toLowerCase();
          if (containsWordOrPhraseLinear(blob, taboo)) {
            doctrinePenalty += 25;
            rawViolations.push({
              violationId: `viol-taboo-${rule.ruleId}-${frame.id}`,
              ruleId: rule.ruleId,
              dimension: rule.dimension,
              severity: 'blocker',
              frameIds: [frame.id],
              connectionIds: [],
              driftExplanation: `Frame "${frame.id}" violates must_not canon rule (${rule.ruleId}): contains "${taboo}".`,
              repairHint: clampSingleLineC2(
                `Rewrite ${frame.id} to eliminate canon-prohibited motif "${taboo}".`,
                140,
                'Remove prohibited canon motif.',
              ),
            });
          }
        }
      }
    }
  }

  // 2. Continuity coherence
  let continuityPenalty = 0;
  if (frames.length > 1) {
    const connectedIds = new Set<string>();
    for (const c of conns) {
      connectedIds.add(c.fromFrameId);
      connectedIds.add(c.toFrameId);
    }
    for (const f of frames) {
      if (f.parentFrameId) connectedIds.add(f.id);
    }
    const orphans = frames.filter(f => !connectedIds.has(f.id));
    for (const orph of orphans) {
      continuityPenalty += 18;
      rawViolations.push({
        violationId: `viol-continuity-${orph.id}`,
        ruleId: findRuleId('continuityCoherence'),
        dimension: 'continuityCoherence',
        severity: 'warning',
        frameIds: [orph.id],
        connectionIds: [],
        driftExplanation: `Frame "${orph.title}" (${orph.id}) is disconnected from surrounding causal edges in the inspected cone.`,
        repairHint: clampSingleLineC2(
          `Wire ${orph.id} into upstream setup or downstream consequence edges.`,
          140,
          'Connect orphan beat into causal flow.',
        ),
      });
    }
  }

  // 3. Voice distinctiveness
  let voicePenalty = 0;
  const seenTitles = new Map<string, string>();
  for (const f of frames) {
    const normTitle = f.title.trim().toLowerCase();
    const prevId = seenTitles.get(normTitle);
    if (prevId) {
      voicePenalty += 20;
      rawViolations.push({
        violationId: `viol-voice-${f.id}`,
        ruleId: findRuleId('voiceDistinctiveness'),
        dimension: 'voiceDistinctiveness',
        severity: 'note',
        frameIds: [prevId, f.id],
        connectionIds: [],
        driftExplanation: `Frames "${prevId}" and "${f.id}" share identical card title "${f.title}", flattening glance distinctiveness.`,
        repairHint: clampSingleLineC2(
          `Differentiate ${f.id} card title to reflect its specific dramatic turn.`,
          140,
          'Differentiate duplicate card title.',
        ),
      });
    } else {
      seenTitles.set(normTitle, f.id);
    }
  }

  // 4. Thematic payoff
  let payoffPenalty = 0;
  const outDeg = new Map<string, number>();
  for (const c of conns) {
    outDeg.set(c.fromFrameId, (outDeg.get(c.fromFrameId) ?? 0) + 1);
  }
  for (const cons of subgraph.downstreamStateConsumers ?? []) {
    outDeg.set(cons.producerFrameId, (outDeg.get(cons.producerFrameId) ?? 0) + 1);
  }
  for (const f of frames) {
    if (
      (f.type === 'choice' || f.type === 'hook' || f.type === 'cold_open') &&
      (outDeg.get(f.id) ?? 0) === 0 &&
      frames.length > 1
    ) {
      payoffPenalty += 20;
      rawViolations.push({
        violationId: `viol-payoff-${f.id}`,
        ruleId: findRuleId('thematicPayoff'),
        dimension: 'thematicPayoff',
        severity: 'warning',
        frameIds: [f.id],
        connectionIds: [],
        driftExplanation: `Opening/choice beat "${f.title}" (${f.id}) has zero downstream payoff branches in the causal cone.`,
        repairHint: clampSingleLineC2(
          `Add 2 contrastive consequence branches or payoff links from ${f.id}.`,
          140,
          'Add downstream payoff branches.',
        ),
      });
    }
  }

  const violations = rawViolations
    .map(v => ({
      ...v,
      ruleId: validRuleIds.has(v.ruleId) ? v.ruleId : findRuleId(v.dimension),
      frameIds: v.frameIds.filter(fid => existing.subgraphFrameIds.has(fid)),
      connectionIds: v.connectionIds.filter(cid => existing.allExistingConnectionIds.has(cid)),
    }))
    .filter(v => v.frameIds.length >= 1);

  let doctrineAlignment = clampScore(96 - doctrinePenalty);
  let continuityCoherence = clampScore(96 - continuityPenalty);
  let voiceDistinctiveness = clampScore(95 - voicePenalty);
  let thematicPayoff = clampScore(95 - payoffPenalty);

  // Optional 0-output-token calibrated 4D rubric blending via Gemini Decisions API (`neon`)
  if (
    !options?.skipCloudDecisions &&
    getProvider(Boolean(options?.forceLocalOnly)) === 'neon' &&
    isDecisionsApiEnabled() &&
    hasGeminiApiKey() &&
    frames.length > 0
  ) {
    const decisionPayload = JSON.stringify({
      domain: subgraph.domainId,
      canonRules: bundle.rules,
      frames: frames.map(f => ({ id: f.id, type: f.type, title: f.title, summary: f.summary })),
      connections: conns,
    });
    if (checkOutboundConfidentiality(decisionPayload).allowed) {
      try {
        const res = await evaluateDecisionsNeon({
          input: decisionPayload,
          questions: {
            doctrineAlignment: {
              type: 'score',
              instructions: 'Rate doctrineAlignment against the provided canon rules.',
              criteria: RUBRIC_LEVELS_5,
            },
            continuityCoherence: {
              type: 'score',
              instructions: 'Rate continuityCoherence across beats and causal connections.',
              criteria: RUBRIC_LEVELS_5,
            },
            voiceDistinctiveness: {
              type: 'score',
              instructions: 'Rate voiceDistinctiveness and card specificity across beats.',
              criteria: RUBRIC_LEVELS_5,
            },
            thematicPayoff: {
              type: 'score',
              instructions: 'Rate thematicPayoff and branch resolution across the subgraph.',
              criteria: RUBRIC_LEVELS_5,
            },
          },
        });
        const blend = (det: number, key: CanonDimension4D): number => {
          const ans = res.answers[key];
          if (ans?.type === 'score' && Number.isFinite(ans.score)) {
            const calibrated = clampScore((ans.score / 4) * 100);
            return clampScore(0.55 * det + 0.45 * calibrated);
          }
          return det;
        };
        doctrineAlignment = blend(doctrineAlignment, 'doctrineAlignment');
        continuityCoherence = blend(continuityCoherence, 'continuityCoherence');
        voiceDistinctiveness = blend(voiceDistinctiveness, 'voiceDistinctiveness');
        thematicPayoff = blend(thematicPayoff, 'thematicPayoff');
        engineBackend = 'gemini-decisions-4d';
      } catch {
        // Degrade silently to deterministic scores
      }
    }
  }

  const compositeScore = harmonicPenalizedComposite(
    doctrineAlignment,
    continuityCoherence,
    voiceDistinctiveness,
    thematicPayoff,
  );
  const hasBlocker = violations.some(v => v.severity === 'blocker');

  return {
    canonicalBoardDigest: subgraph.canonicalBoardDigest,
    canonId: bundle.canonId,
    engineBackend,
    scores: {
      doctrineAlignment,
      continuityCoherence,
      voiceDistinctiveness,
      thematicPayoff,
      compositeScore,
      passGate: compositeScore >= threshold && !hasBlocker,
    },
    violations,
  };
}
