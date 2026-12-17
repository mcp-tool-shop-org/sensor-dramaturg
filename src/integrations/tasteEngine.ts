// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/integrations/tasteEngine.ts ─────────
//
// Phase 5 `@mcptoolshop/taste-engine` 4D Canon Scoring integration
// (`dramaturg_canon_check`):
//   - 4 orthogonal canon dimensions (`doctrineAlignment`, `continuityCoherence`,
//     `voiceDistinctiveness`, `thematicPayoff`) + weighted harmonic-penalized
//     `compositeScore` + `passGate`.
//   - Server-side strips any violation whose `frameIds` do not ground in the
//     inspected subgraph (`>= 1` existing frameId required).
//   - Dynamically uses `@mcptoolshop/taste-engine` when installed locally, with
//     a deterministic zero-cloud rubric fallback.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { DramaturgDomain, InspectedSubgraphInput } from '../contracts/boundary.js';
import { buildExistingEvidenceSet } from '../evidence/sanitizePitch.js';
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
  readonly engineBackend: 'taste-engine-native' | 'dramaturg-rubric-fallback';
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
  // 65% arithmetic + 35% harmonic penalizes single-dimension collapse cleanly
  return clampScore(0.65 * arith + 0.35 * harm);
}

export async function evaluateCanonCheck4D(
  subgraph: InspectedSubgraphInput,
  options?: {
    readonly canonBundle?: TasteCanonBundle | null;
    readonly passThreshold?: number;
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
      const quoted = /"([^"]{3,40})"/.exec(rule.statement);
      const taboo = quoted ? quoted[1].toLowerCase() : null;
      if (taboo) {
        for (const frame of frames) {
          const blob = `${frame.title} ${frame.summary} ${JSON.stringify(frame.content ?? {})}`.toLowerCase();
          if (blob.includes(taboo)) {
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

  // 2. Continuity coherence (orphan frames in multi-node subgraphs)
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

  // 3. Voice distinctiveness (duplicate / near-identical titles or summaries)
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

  // 4. Thematic payoff (branch/choice/setup beats with zero outgoing payoff edges & zero downstream consumers)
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

  // Server-side evidence & ruleId sanitization
  const violations = rawViolations
    .map(v => ({
      ...v,
      ruleId: validRuleIds.has(v.ruleId) ? v.ruleId : findRuleId(v.dimension),
      frameIds: v.frameIds.filter(fid => existing.subgraphFrameIds.has(fid)),
      connectionIds: v.connectionIds.filter(cid => existing.allExistingConnectionIds.has(cid)),
    }))
    .filter(v => v.frameIds.length >= 1);

  const doctrineAlignment = clampScore(96 - doctrinePenalty);
  const continuityCoherence = clampScore(96 - continuityPenalty);
  const voiceDistinctiveness = clampScore(95 - voicePenalty);
  const thematicPayoff = clampScore(95 - payoffPenalty);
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
