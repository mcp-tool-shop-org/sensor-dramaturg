// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/engine.ts ───────────────────────────
//
// Core dramaturgical intelligence engine (v0.2.0) backing:
//   - `dramaturg_critique_subgraph`
//   - `dramaturg_pitch_variants`
//   - `dramaturg_punch_up_inspector`
//   - `dramaturg_motif_track`
//
// Integrates:
//   - 4-Provider Router (`neon` Gemini 4 Interactions, `colab` Compute Units,
//     `ollama` loopback, `deterministic` fallback) + Outbound Confidentiality Gate
//   - Persona `forbiddenSources` scrubbing across all providers
//   - Pre-BWS shadow-subgraph Taste Engine canon hard-veto + deterministic
//     taboo-safe backfill (guaranteeing Feature Pass C3's 2..4 variant floor)
//   - Active Best-Worst Scaling (`rankVariantsWithActiveBws` via Gemini Decisions API)
//
// ─────────────────────────────────────────────────────────────────────────────

import { createHash } from 'node:crypto';
import { rankVariantsWithActiveBws, type BwsTupleVote } from './bws.js';
import type {
  DramaturgCritiqueOutput,
  DramaturgDomain,
  DramaturgFinding,
  DramaturgMotifTrackOutput,
  DramaturgPatchOperation,
  DramaturgPatchVariant,
  DramaturgPitchVariantsOutput,
  DramaturgPunchUpOutput,
  EvidenceCitation,
  InspectedSubgraphInput,
  MinimalSubgraphFrame,
  MotifOccurrence,
  VetoedVariantRecord,
} from './contracts/boundary.js';
import {
  buildExistingEvidenceSet,
  sanitizeExistingCitations,
  sanitizeVariantOperationsAndCitations,
} from './evidence/sanitizePitch.js';
import {
  evaluateCanonCheck4D,
  extractMustNotTaboos,
  validateRawCandidatePreBws,
  type TasteCanonBundle,
} from './integrations/tasteEngine.js';
import type { DramaturgPersonaProfile } from './personas/schema.js';
import { scrubSubgraphForPersonas } from './providers/confidentiality.js';
import { runStructuredDramaturgPrompt } from './providers/router.js';
import { clampSingleLineC2, runSixStageSafetyGate, sanitizeForPromptInput } from './safety.js';
import { getDramaturgSession, resolveActivePersonas } from './session.js';

const STATIC_SYSTEM_PREAMBLE =
  'DRAMATURG_VOICE_CONTRACT: dramaturg-voice/v1.0. Feature Pass C2/C3 rules: never invent frameIds or connectionIds absent from the board (except newly added frames/connections within the same variant); keep card titles single-line <= 80 chars and card summaries single-line <= 140 chars; omit position and size on add_frame operations so Storyboard OS auto-layout places nodes cleanly.';

const CRITIQUE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          personaId: { type: 'string' },
          severity: {
            type: 'string',
            enum: ['structural_risk', 'pacing_drag', 'gate_deadlock', 'craft_note'],
          },
          headline: { type: 'string' },
          critique: { type: 'string' },
          frameIds: { type: 'array', items: { type: 'string' } },
          connectionIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['personaId', 'severity', 'headline', 'critique', 'frameIds'],
      },
    },
  },
  required: ['findings'],
};

const PITCH_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    variants: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          variantId: { type: 'string' },
          label: { type: 'string' },
          rationale: { type: 'string' },
          tradeOffs: { type: 'string' },
          personaId: { type: 'string' },
          stanceLabel: { type: 'string' },
          operations: { type: 'array', items: { type: 'object' } },
          frameCitations: { type: 'array', items: { type: 'string' } },
          connectionCitations: { type: 'array', items: { type: 'string' } },
        },
        required: ['variantId', 'label', 'rationale', 'tradeOffs', 'personaId', 'stanceLabel', 'operations'],
      },
    },
  },
  required: ['variants'],
};

const PUNCHUP_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    suggestedTitle: { type: 'string' },
    suggestedSummary: { type: 'string' },
    contentPatch: { type: 'object' },
    craftNotes: { type: 'array', items: { type: 'string' } },
  },
  required: ['contentPatch'],
};

function computeSubgraphDigest(subgraph: InspectedSubgraphInput): string {
  if (subgraph.subgraphDigest && subgraph.subgraphDigest.trim().length > 0) {
    return subgraph.subgraphDigest;
  }
  return createHash('sha256')
    .update(
      JSON.stringify({
        projectId: subgraph.projectId,
        domainId: subgraph.domainId,
        frames: subgraph.frames.map(f => f.frame.id),
        connections: subgraph.connections.map(c => c.id),
      }),
    )
    .digest('hex')
    .slice(0, 16);
}

function defaultFrameTypeForDomain(domain: DramaturgDomain): string {
  switch (domain) {
    case 'rpg':
      return 'consequence';
    case 'marketing':
      return 'channel';
    case 'cinematic':
      return 'shot';
    case 'screenplay':
      return 'scene';
  }
}

function defaultConnectionTypeForDomain(domain: DramaturgDomain): string {
  switch (domain) {
    case 'rpg':
      return 'consequence';
    case 'marketing':
      return 'handoff';
    case 'cinematic':
      return 'cut';
    case 'screenplay':
      return 'sequence';
  }
}

function scrubTaboosFromText(input: string, taboos: readonly string[]): string {
  if (taboos.length === 0) return input;
  let out = input;
  for (const taboo of taboos) {
    if (!taboo) continue;
    const lower = out.toLowerCase();
    let idx = lower.indexOf(taboo);
    while (idx !== -1) {
      out = `${out.slice(0, idx)}[redacted-motif]${out.slice(idx + taboo.length)}`;
      idx = out.toLowerCase().indexOf(taboo, idx + 16);
    }
  }
  return out;
}

// ─── 1. Subgraph Critique ─────────────────────────────────────────────────────

export async function critiqueSubgraph(
  rawSubgraph: InspectedSubgraphInput,
  options?: {
    readonly personaIds?: readonly string[];
    readonly focusQuestion?: string;
  },
): Promise<DramaturgCritiqueOutput> {
  const session = getDramaturgSession();
  const personas = resolveActivePersonas(rawSubgraph.domainId, options?.personaIds);
  const subgraph = scrubSubgraphForPersonas(
    rawSubgraph,
    personas.map(p => p.id),
  );
  const existing = buildExistingEvidenceSet(subgraph);
  const subgraphDigest = computeSubgraphDigest(subgraph);
  const strippedAll: string[] = [];

  const frames = subgraph.frames.map(f => f.frame);
  const conns = subgraph.connections;

  const llmAttempt = await runStructuredDramaturgPrompt<{
    findings: Array<{
      personaId: string;
      severity: DramaturgFinding['severity'];
      headline: string;
      critique: string;
      frameIds: string[];
      connectionIds?: string[];
    }>;
  }>({
    toolKey: 'dramaturg_critique_subgraph',
    system: `${STATIC_SYSTEM_PREAMBLE}\nActive ensemble (${personas.map(p => `${p.id}: ${p.coreAttitude}`).join(' | ')}). Respond strictly in JSON {"findings":[...]} citing ONLY real frameIds/connectionIds from the input.`,
    prompt: JSON.stringify({
      domain: subgraph.domainId,
      question: sanitizeForPromptInput(
        options?.focusQuestion ?? 'Audit structural tension and gate readiness.',
      ),
      frames: frames.map(f => ({
        id: f.id,
        type: f.type,
        title: f.title,
        summary: f.summary,
        content: f.content,
      })),
      connections: conns,
    }),
    jsonSchema: CRITIQUE_JSON_SCHEMA,
    confidentialityPayload: subgraph,
    forceLocalOnly: session.forceLocalOnly,
    parse: raw => {
      if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { findings?: unknown }).findings)) {
        return null;
      }
      return raw as {
        findings: Array<{
          personaId: string;
          severity: DramaturgFinding['severity'];
          headline: string;
          critique: string;
          frameIds: string[];
          connectionIds?: string[];
        }>;
      };
    },
  });

  const findings: DramaturgFinding[] = [];

  if (llmAttempt.ok && llmAttempt.value) {
    llmAttempt.value.findings.forEach((rawF, idx) => {
      const sanitized = sanitizeExistingCitations(
        Array.isArray(rawF.frameIds) ? rawF.frameIds : [],
        Array.isArray(rawF.connectionIds) ? rawF.connectionIds : [],
        existing,
      );
      strippedAll.push(...sanitized.strippedIds);
      if (sanitized.citations.length === 0) return;

      const safeHeadline = clampSingleLineC2(rawF.headline ?? '', 80, 'Structural Craft Note');
      const safeCritiqueVerdict = runSixStageSafetyGate(rawF.critique ?? '', 280);
      if (!safeCritiqueVerdict.safe) return;

      const matchedPersona =
        personas.find(p => p.id === rawF.personaId)?.id ?? personas[idx % personas.length].id;
      const sev: DramaturgFinding['severity'] =
        rawF.severity === 'structural_risk' ||
        rawF.severity === 'pacing_drag' ||
        rawF.severity === 'gate_deadlock' ||
        rawF.severity === 'craft_note'
          ? rawF.severity
          : 'craft_note';

      findings.push({
        findingId: `find-${idx + 1}`,
        personaId: matchedPersona,
        severity: sev,
        headline: safeHeadline,
        critique: safeCritiqueVerdict.cleaned,
        citations: sanitized.citations,
      });
    });
  }

  // Deterministic grounded structural analyzer
  if (findings.length === 0 && frames.length > 0) {
    const outMap = new Map<string, number>();
    const inMap = new Map<string, number>();
    for (const c of conns) {
      outMap.set(c.fromFrameId, (outMap.get(c.fromFrameId) ?? 0) + 1);
      inMap.set(c.toFrameId, (inMap.get(c.toFrameId) ?? 0) + 1);
    }

    const focusPrimary =
      frames.find(f => subgraph.focusFrameIds.includes(f.id)) ?? frames[0];

    personas.forEach((persona, idx) => {
      const targetFrame = frames[idx % frames.length] ?? focusPrimary;
      const outDeg = outMap.get(targetFrame.id) ?? 0;
      const inDeg = inMap.get(targetFrame.id) ?? 0;
      const contentKeys = Object.keys(targetFrame.content ?? {});

      let severity: DramaturgFinding['severity'];
      let headline: string;
      let critique: string;

      if (targetFrame.type === 'choice' && outDeg < 2) {
        severity = 'structural_risk';
        headline = clampSingleLineC2(
          `${persona.label}: Single-path choice on "${targetFrame.title}"`,
          80,
          'Single-path choice risk',
        );
        critique = `Choice node "${targetFrame.id}" currently exposes ${outDeg} outgoing branch(es) inside this cone. Add at least two contrastive consequence paths with distinct state mutations.`;
      } else if (contentKeys.length === 0) {
        severity = 'gate_deadlock';
        headline = clampSingleLineC2(
          `${persona.label}: Empty inspector spec on "${targetFrame.title}"`,
          80,
          'Missing inspector spec',
        );
        critique = `Beat "${targetFrame.id}" carries card text without populated domain inspector fields (${persona.defaultStanceLabel}), risking downstream C4 readiness blocks.`;
      } else if (frames.length >= 3 && outDeg === 0 && inDeg === 0) {
        severity = 'pacing_drag';
        headline = clampSingleLineC2(
          `${persona.label}: Unwired island beat "${targetFrame.title}"`,
          80,
          'Unwired island beat',
        );
        critique = `Frame "${targetFrame.id}" sits detached from the active ${conns.length}-edge causal flow; wire an explicit entry or payoff transition.`;
      } else {
        severity = 'craft_note';
        headline = clampSingleLineC2(
          `${persona.label}: Sharpen ${persona.defaultStanceLabel.toLowerCase()}`,
          80,
          'Sharpen dramatic turn',
        );
        critique = `On "${targetFrame.id}" (${targetFrame.type}), escalate ${persona.layers.theme.targets[0]} by contrasting its outcome against upstream context (${subgraph.upstreamEntryConditions?.length ?? 0} horizon guard(s)).`;
      }

      const relConn = conns.find(
        c => c.fromFrameId === targetFrame.id || c.toFrameId === targetFrame.id,
      );
      const citations: EvidenceCitation[] = [
        { kind: 'frame', id: targetFrame.id, origin: 'existing_board' },
        ...(relConn
          ? [{ kind: 'connection' as const, id: relConn.id, origin: 'existing_board' as const }]
          : []),
      ];

      findings.push({
        findingId: `find-${persona.id}-${idx + 1}`,
        personaId: persona.id,
        severity,
        headline,
        critique: clampSingleLineC2(critique, 280, critique.slice(0, 275)),
        citations,
      });
    });
  }

  return {
    projectId: subgraph.projectId,
    domainId: subgraph.domainId,
    canonicalBoardDigest: subgraph.canonicalBoardDigest,
    subgraphDigest,
    activePersonaIds: personas.map(p => p.id),
    inferenceBackend: llmAttempt.ok && findings.length > 0 ? llmAttempt.backend : 'deterministic-fallback',
    provider: llmAttempt.provider,
    model: llmAttempt.model,
    degraded: llmAttempt.degraded,
    ...(llmAttempt.degradedReason ? { degradedReason: llmAttempt.degradedReason } : {}),
    ...(llmAttempt.confidentialityCode
      ? { confidentialityCode: llmAttempt.confidentialityCode }
      : {}),
    ...(llmAttempt.advisories.length > 0 ? { advisories: llmAttempt.advisories } : {}),
    findings,
    strippedHallucinatedIds: [...new Set(strippedAll)],
  };
}

// ─── 2. Contrastive Variant Pitching (Pre-BWS Canon Veto + Active BWS) ────────

function buildDeterministicPersonaVariant(
  subgraph: InspectedSubgraphInput,
  persona: DramaturgPersonaProfile,
  variantIndex: number,
  goal: string,
  autonomy: number,
  taboos: readonly string[],
): {
  variant: DramaturgPatchVariant;
  rawFrameCitations: string[];
  rawConnCitations: string[];
} {
  const frames = subgraph.frames.map(f => f.frame);
  const anchor =
    frames.find(f => subgraph.focusFrameIds.includes(f.id)) ??
    frames[variantIndex % Math.max(1, frames.length)];

  const cleanGoal = scrubTaboosFromText(
    clampSingleLineC2(goal, 48, persona.defaultStanceLabel),
    taboos,
  );
  const shortDigest = subgraph.canonicalBoardDigest.slice(0, 6) || 'board0';
  const variantId = `var-${persona.id}-${variantIndex + 1}`;

  if (!anchor) {
    const bootstrapId = `beat-${persona.id}-${shortDigest}`;
    return {
      variant: {
        variantId,
        label: clampSingleLineC2(`${persona.label}: Seed ${cleanGoal}`, 80, 'Seed Opening Beat'),
        rationale: `${persona.coreAttitude} Establishes initial ${subgraph.domainId} anchor beat.`,
        tradeOffs: 'Adds 1 opening beat requiring downstream wiring.',
        personaId: persona.id,
        stanceLabel: persona.defaultStanceLabel,
        operations: [
          {
            op: 'add_frame',
            frame: {
              id: bootstrapId,
              type: defaultFrameTypeForDomain(subgraph.domainId),
              title: clampSingleLineC2(`${persona.defaultStanceLabel} Anchor`, 80, 'Opening Anchor'),
              summary: clampSingleLineC2(`Addresses goal: ${cleanGoal}.`, 140, 'Opening structural beat.'),
              content: buildDomainStarterContent(subgraph.domainId, persona, cleanGoal),
            },
          },
        ],
      },
      rawFrameCitations: [bootstrapId],
      rawConnCitations: [],
    };
  }

  const safeAnchorTitle = scrubTaboosFromText(anchor.title, taboos);
  const safeAnchorSummary = scrubTaboosFromText(anchor.summary, taboos);
  const newFrameId = `${anchor.id}-${persona.id}-${variantIndex + 1}-${shortDigest}`;
  const newConnId = `conn-${anchor.id}-to-${persona.id}-${variantIndex + 1}-${shortDigest}`;
  const frameType = defaultFrameTypeForDomain(subgraph.domainId);
  const connType = defaultConnectionTypeForDomain(subgraph.domainId);

  let operations: DramaturgPatchOperation[];
  let tradeOffs: string;

  if (variantIndex % 4 === 0 || (autonomy >= 2 && variantIndex === 2)) {
    const isBranch = variantIndex === 2;
    operations = [
      {
        op: 'add_frame',
        frame: {
          id: newFrameId,
          type: frameType,
          title: clampSingleLineC2(
            `${persona.defaultStanceLabel}: ${safeAnchorTitle}`,
            80,
            `${persona.label} Beat`,
          ),
          summary: clampSingleLineC2(
            `${isBranch ? 'Contrastive branch' : 'Escalation beat'} for "${cleanGoal}" anchored to ${anchor.id}.`,
            140,
            'Contrastive escalation beat.',
          ),
          content: buildDomainStarterContent(subgraph.domainId, persona, cleanGoal),
        },
      },
      {
        op: 'add_connection',
        connection: {
          id: newConnId,
          fromFrameId: anchor.id,
          toFrameId: newFrameId,
          type: connType,
          label: clampSingleLineC2(persona.defaultStanceLabel, 40, 'escalates'),
        },
      },
    ];
    tradeOffs = isBranch
      ? 'Increases branching width (+1 frame, +1 edge) in exchange for higher player/audience agency.'
      : 'Adds 1 downstream beat (+1 frame, +1 edge) to pay off tension explicitly.';
  } else if (variantIndex % 4 === 1) {
    operations = [
      {
        op: 'update_frame_meta',
        frameId: anchor.id,
        title: clampSingleLineC2(
          `${safeAnchorTitle} — ${persona.defaultStanceLabel}`,
          80,
          safeAnchorTitle,
        ),
        summary: clampSingleLineC2(
          `${safeAnchorSummary} (${persona.label}: ${cleanGoal})`,
          140,
          safeAnchorSummary || 'Tightened beat summary.',
        ),
      },
      {
        op: 'update_frame_content',
        frameId: anchor.id,
        patch: buildDomainStarterContent(subgraph.domainId, persona, cleanGoal),
      },
    ];
    tradeOffs = 'Zero net frame-count increase (+0 frames); concentrates dramatic weight inside existing beat.';
  } else {
    operations = [
      {
        op: 'duplicate_frame',
        sourceId: anchor.id,
        newId: newFrameId,
        titleSuffix: ` (${persona.defaultStanceLabel})`,
      },
      {
        op: 'add_connection',
        connection: {
          id: newConnId,
          fromFrameId: anchor.id,
          toFrameId: newFrameId,
          type: connType,
          label: 'foil mirror',
        },
      },
    ];
    tradeOffs = 'Clones existing beat spec into a foil mirror (+1 frame, +1 edge); requires pruning redundant checklist items.';
  }

  return {
    variant: {
      variantId,
      label: clampSingleLineC2(`${persona.label}: ${persona.defaultStanceLabel}`, 80, persona.label),
      rationale: clampSingleLineC2(
        `${persona.coreAttitude} Targets "${cleanGoal}" on ${anchor.id}.`,
        240,
        persona.coreAttitude,
      ),
      tradeOffs,
      personaId: persona.id,
      stanceLabel: persona.defaultStanceLabel,
      operations,
    },
    rawFrameCitations: [
      anchor.id,
      ...(operations[0].op === 'add_frame' || operations[0].op === 'duplicate_frame'
        ? [newFrameId]
        : []),
    ],
    rawConnCitations:
      operations.length > 1 && operations[1].op === 'add_connection' ? [newConnId] : [],
  };
}

function buildDomainStarterContent(
  domain: DramaturgDomain,
  persona: DramaturgPersonaProfile,
  goal: string,
): Record<string, unknown> {
  switch (domain) {
    case 'rpg':
      return {
        stakes: `${persona.defaultStanceLabel}: ${goal}`,
        stateChanges: [`${persona.id.replace(/-/g, '_')}_triggered = true`],
        designerNotes: `Pitched by ${persona.label}: ${persona.coreAttitude}`,
      };
    case 'marketing':
      return {
        coreMessage: `${persona.defaultStanceLabel} — ${goal}`,
        successMetric: 'cohort_conversion_lift >= 15%',
        notes: `Pitched by ${persona.label}: ${persona.coreAttitude}`,
      };
    case 'cinematic':
      return {
        visualDescription: `${persona.defaultStanceLabel}: visual turn addressing ${goal}.`,
        cameraNotes: 'Motivated push-in locking eyeline continuity.',
        audioNotes: 'Pre-turn transient silence drop.',
      };
    case 'screenplay':
      return {
        slugline: 'INT. THRESHOLD CHAMBER - NIGHT',
        action: `${persona.label} turn (${goal}): enter late on active conflict.`,
        dramaticTurn: `${persona.defaultStanceLabel}`,
      };
  }
}

export async function pitchContrastiveVariants(
  rawSubgraph: InspectedSubgraphInput,
  options: {
    readonly goal: string;
    readonly variantCount?: number;
    readonly personaIds?: readonly string[];
    readonly canonBundle?: TasteCanonBundle | null;
    readonly baseUpdatedAt?: string;
    readonly bwsTupleVotes?: readonly BwsTupleVote[];
    readonly extraCandidateVariants?: ReadonlyArray<{
      readonly variantId: string;
      readonly label: string;
      readonly rationale: string;
      readonly tradeOffs: string;
      readonly personaId: string;
      readonly stanceLabel: string;
      readonly operations: readonly DramaturgPatchOperation[];
      readonly frameCitations?: readonly string[];
      readonly connectionCitations?: readonly string[];
    }>;
  },
): Promise<DramaturgPitchVariantsOutput> {
  const session = getDramaturgSession();
  const desiredCount = Math.max(2, Math.min(4, options.variantCount ?? 3));
  const basePersonas = resolveActivePersonas(rawSubgraph.domainId, options.personaIds);
  const subgraph = scrubSubgraphForPersonas(
    rawSubgraph,
    basePersonas.map(p => p.id),
  );
  const existing = buildExistingEvidenceSet(subgraph);
  const activeCanon =
    options.canonBundle !== undefined ? options.canonBundle : session.canonBundle;
  const taboos = extractMustNotTaboos(activeCanon);

  // Baseline blockers already present on the board before any patch
  const baselineBlockerKeys = new Set<string>();
  if (activeCanon) {
    const baseCanon = await evaluateCanonCheck4D(subgraph, {
      canonBundle: activeCanon,
      skipCloudDecisions: true,
    });
    for (const v of baseCanon.violations) {
      if (v.severity === 'blocker') baselineBlockerKeys.add(v.violationId);
    }
  }

  const selectedPersonas: DramaturgPersonaProfile[] = [];
  for (let i = 0; i < desiredCount; i++) {
    selectedPersonas.push(basePersonas[i % basePersonas.length]);
  }

  const strippedAll: string[] = [];
  const vetoedCanonVariantIds: string[] = [];
  const vetoedVariants: VetoedVariantRecord[] = [];
  const variantEvidence: Record<string, readonly EvidenceCitation[]> = {};
  const survivingVariants: DramaturgPatchVariant[] = [];

  let activeBackend: DramaturgPitchVariantsOutput['inferenceBackend'] = 'deterministic-fallback';
  let providerName: string | undefined;
  let modelName: string | undefined;
  let degradedFlag: boolean | undefined;
  let degradedReason: string | undefined;
  let confidentialityCode: string | undefined;
  const advisories: string[] = [];

  const candidateInputs = options.extraCandidateVariants
    ? [...options.extraCandidateVariants]
    : null;

  if (!candidateInputs) {
    const llmAttempt = await runStructuredDramaturgPrompt<{
      variants: Array<{
        variantId: string;
        label: string;
        rationale: string;
        tradeOffs: string;
        personaId: string;
        stanceLabel: string;
        operations: DramaturgPatchOperation[];
        frameCitations?: string[];
        connectionCitations?: string[];
      }>;
    }>({
      toolKey: 'dramaturg_pitch_variants',
      system: `${STATIC_SYSTEM_PREAMBLE}\nPitch ${desiredCount} contrastive Storyboard OS C3 PatchVariants in JSON {"variants":[...]}.`,
      prompt: JSON.stringify({
        goal: sanitizeForPromptInput(options.goal),
        domain: subgraph.domainId,
        personas: selectedPersonas.map(p => ({ id: p.id, stance: p.defaultStanceLabel })),
        canonTaboos: taboos,
        frames: subgraph.frames.map(f => ({
          id: f.frame.id,
          type: f.frame.type,
          title: f.frame.title,
          summary: f.frame.summary,
        })),
        connections: subgraph.connections,
      }),
      jsonSchema: PITCH_JSON_SCHEMA,
      confidentialityPayload: subgraph,
      forceLocalOnly: session.forceLocalOnly,
      parse: raw => {
        if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { variants?: unknown }).variants)) {
          return null;
        }
        return raw as {
          variants: Array<{
            variantId: string;
            label: string;
            rationale: string;
            tradeOffs: string;
            personaId: string;
            stanceLabel: string;
            operations: DramaturgPatchOperation[];
            frameCitations?: string[];
            connectionCitations?: string[];
          }>;
        };
      },
    });

    providerName = llmAttempt.provider;
    modelName = llmAttempt.model;
    degradedFlag = llmAttempt.degraded;
    degradedReason = llmAttempt.degradedReason;
    confidentialityCode = llmAttempt.confidentialityCode;
    advisories.push(...llmAttempt.advisories);

    if (llmAttempt.ok && llmAttempt.value) {
      activeBackend = llmAttempt.backend;
      for (const rawVar of llmAttempt.value.variants.slice(0, 12)) {
        const vid = clampSingleLineC2(
          rawVar.variantId || `var-${survivingVariants.length + 1}`,
          48,
          `var-${survivingVariants.length + 1}`,
        );
        const rawOps = Array.isArray(rawVar.operations) ? rawVar.operations : [];
        const preVeto = await validateRawCandidatePreBws({
          subgraph,
          variantId: vid,
          label: rawVar.label,
          operations: rawOps,
          canonBundle: activeCanon,
          baselineBlockerKeys,
        });
        if (preVeto) {
          vetoedCanonVariantIds.push(vid);
          vetoedVariants.push(preVeto);
          continue;
        }
        if (survivingVariants.length >= desiredCount) continue;

        const san = sanitizeVariantOperationsAndCitations(
          rawOps,
          Array.isArray(rawVar.frameCitations) ? rawVar.frameCitations : [],
          Array.isArray(rawVar.connectionCitations) ? rawVar.connectionCitations : [],
          existing,
        );
        strippedAll.push(...san.strippedIds);
        if (san.operations.length === 0) continue;
        if (
          existing.subgraphFrameIds.size > 0 &&
          !san.citations.some(c => c.origin === 'existing_board')
        ) {
          continue;
        }
        const matchedPersona =
          selectedPersonas.find(p => p.id === rawVar.personaId) ??
          selectedPersonas[survivingVariants.length % selectedPersonas.length];
        const candidate: DramaturgPatchVariant = {
          variantId: vid,
          label: clampSingleLineC2(rawVar.label, 80, matchedPersona.label),
          rationale: clampSingleLineC2(rawVar.rationale, 240, matchedPersona.coreAttitude),
          tradeOffs: clampSingleLineC2(rawVar.tradeOffs, 240, 'Structural trade-off.'),
          personaId: matchedPersona.id,
          stanceLabel: clampSingleLineC2(rawVar.stanceLabel, 40, matchedPersona.defaultStanceLabel),
          operations: san.operations,
        };
        survivingVariants.push(candidate);
        variantEvidence[vid] = san.citations;
      }
    }
  } else {
    for (const rawVar of candidateInputs.slice(0, 12)) {
      const preVeto = await validateRawCandidatePreBws({
        subgraph,
        variantId: rawVar.variantId,
        label: rawVar.label,
        operations: rawVar.operations,
        canonBundle: activeCanon,
        baselineBlockerKeys,
      });
      if (preVeto) {
        vetoedCanonVariantIds.push(rawVar.variantId);
        vetoedVariants.push(preVeto);
        continue;
      }
      if (survivingVariants.length >= desiredCount) continue;

      const san = sanitizeVariantOperationsAndCitations(
        rawVar.operations,
        rawVar.frameCitations ?? [],
        rawVar.connectionCitations ?? [],
        existing,
      );
      strippedAll.push(...san.strippedIds);
      if (san.operations.length === 0) continue;
      const candidate: DramaturgPatchVariant = {
        variantId: rawVar.variantId,
        label: clampSingleLineC2(rawVar.label, 80, 'Contrastive Variant'),
        rationale: clampSingleLineC2(rawVar.rationale, 240, 'Grounded rationale.'),
        tradeOffs: clampSingleLineC2(rawVar.tradeOffs, 240, 'Grounded trade-offs.'),
        personaId:
          basePersonas.find(p => p.id === rawVar.personaId)?.id ??
          selectedPersonas.find(p => p.id === rawVar.personaId)?.id ??
          selectedPersonas[0].id,
        stanceLabel: clampSingleLineC2(rawVar.stanceLabel, 40, 'Structural Pitch'),
        operations: san.operations,
      };
      survivingVariants.push(candidate);
      variantEvidence[rawVar.variantId] = san.citations;
    }
  }

  // Guarantee C3 contrastive multiplicity (2..4 distinct canon-clean variants)
  let fillIdx = 0;
  while (survivingVariants.length < desiredCount && fillIdx < 8) {
    const persona = selectedPersonas[survivingVariants.length % selectedPersonas.length];
    const det = buildDeterministicPersonaVariant(
      subgraph,
      persona,
      fillIdx,
      options.goal,
      session.autonomy,
      taboos,
    );
    fillIdx += 1;
    if (survivingVariants.some(v => v.variantId === det.variant.variantId)) continue;

    const preVeto = await validateRawCandidatePreBws({
      subgraph,
      variantId: det.variant.variantId,
      label: det.variant.label,
      operations: det.variant.operations,
      canonBundle: activeCanon,
      baselineBlockerKeys,
    });
    if (preVeto) {
      vetoedCanonVariantIds.push(det.variant.variantId);
      vetoedVariants.push(preVeto);
      continue;
    }

    const san = sanitizeVariantOperationsAndCitations(
      det.variant.operations,
      det.rawFrameCitations,
      det.rawConnCitations,
      existing,
    );
    strippedAll.push(...san.strippedIds);
    if (san.operations.length === 0) continue;

    const candidate: DramaturgPatchVariant = {
      ...det.variant,
      operations: san.operations,
    };
    survivingVariants.push(candidate);
    variantEvidence[det.variant.variantId] = san.citations;
  }

  const bws = await rankVariantsWithActiveBws(survivingVariants, {
    goal: options.goal,
    forceLocalOnly: session.forceLocalOnly,
    bwsTupleVotes: options.bwsTupleVotes,
  });
  const proposalId = `prop-dramaturg-${subgraph.canonicalBoardDigest.slice(0, 8) || '0000'}-${bws.orderedVariants.length}v`;
  const createdAt = new Date().toISOString();
  const baseUpdatedAt =
    options.baseUpdatedAt?.trim() || subgraph.baseUpdatedAt?.trim() || createdAt;

  return {
    canonicalBoardDigest: subgraph.canonicalBoardDigest,
    inferenceBackend: activeBackend,
    ...(providerName ? { provider: providerName } : {}),
    ...(modelName ? { model: modelName } : {}),
    ...(degradedFlag !== undefined ? { degraded: degradedFlag } : {}),
    ...(degradedReason ? { degradedReason } : {}),
    ...(confidentialityCode ? { confidentialityCode } : {}),
    ...(advisories.length > 0 ? { advisories } : {}),
    patchProposal: {
      kind: 'storyboard-patch-proposal',
      schemaVersion: 1,
      proposalId,
      domain: subgraph.domainId,
      projectId: subgraph.projectId,
      basePackDigest: subgraph.canonicalBoardDigest,
      baseUpdatedAt,
      createdAt,
      authorNote: clampSingleLineC2(
        `Sensor Dramaturg contrastive pitch (${bws.orderedVariants.map(v => v.personaId).join(', ')}): ${options.goal}`,
        200,
        'Sensor Dramaturg contrastive pitch.',
      ),
      variants: bws.orderedVariants,
    },
    variantEvidence,
    bwsContrastScore: bws.contrastScore,
    bwsMethod: bws.method,
    bwsScores: bws.scores,
    pairwiseJaccardDistances: bws.pairwiseJaccardDistances,
    ...(vetoedCanonVariantIds.length > 0 ? { vetoedCanonVariantIds } : {}),
    ...(vetoedVariants.length > 0 ? { vetoedVariants } : {}),
    strippedHallucinatedIds: [...new Set(strippedAll)],
  };
}

// ─── 3. Inspector Field Punch-Up (C2-Compliant + 4-Provider Support) ──────────

export async function punchUpFrameInspector(
  rawSubgraph: InspectedSubgraphInput,
  options: {
    readonly frameId: string;
    readonly personaId?: string;
    readonly fields?: readonly string[];
  },
): Promise<DramaturgPunchUpOutput> {
  const session = getDramaturgSession();
  const persona = resolveActivePersonas(
    rawSubgraph.domainId,
    options.personaId ? [options.personaId] : undefined,
  )[0];
  const subgraph = scrubSubgraphForPersonas(rawSubgraph, [persona.id]);
  const targetAnnotated = subgraph.frames.find(f => f.frame.id === options.frameId);
  if (!targetAnnotated) {
    throw new Error(
      `Frame "${options.frameId}" is not present in the inspected subgraph (${subgraph.frames.length} frames).`,
    );
  }
  const frame: MinimalSubgraphFrame = targetAnnotated.frame;

  const llmAttempt = await runStructuredDramaturgPrompt<{
    suggestedTitle?: string;
    suggestedSummary?: string;
    contentPatch: Record<string, unknown>;
    craftNotes?: string[];
  }>({
    toolKey: 'dramaturg_punch_up_inspector',
    system: `${STATIC_SYSTEM_PREAMBLE}\nPersona: ${persona.id} (${persona.coreAttitude}). Sharpen inspector content fields for frame "${frame.id}".`,
    prompt: JSON.stringify({
      domain: subgraph.domainId,
      frame: {
        id: frame.id,
        type: frame.type,
        title: frame.title,
        summary: frame.summary,
        content: frame.content ?? {},
      },
      fields: options.fields ?? [],
    }),
    jsonSchema: PUNCHUP_JSON_SCHEMA,
    confidentialityPayload: frame,
    forceLocalOnly: session.forceLocalOnly,
    parse: raw => {
      if (!raw || typeof raw !== 'object') return null;
      const rec = raw as Record<string, unknown>;
      if (!rec.contentPatch || typeof rec.contentPatch !== 'object' || Array.isArray(rec.contentPatch)) {
        return null;
      }
      return rec as {
        suggestedTitle?: string;
        suggestedSummary?: string;
        contentPatch: Record<string, unknown>;
        craftNotes?: string[];
      };
    },
  });

  if (llmAttempt.ok && llmAttempt.value) {
    const rawPatch = llmAttempt.value.contentPatch;
    const filteredLlmPatch =
      options.fields && options.fields.length > 0
        ? Object.fromEntries(
            options.fields.map(f => [
              f,
              rawPatch[f] ?? `${persona.defaultStanceLabel}: sharpened ${f} for "${frame.title}".`,
            ]),
          )
        : rawPatch;
    return {
      canonicalBoardDigest: subgraph.canonicalBoardDigest,
      frameId: frame.id,
      personaId: persona.id,
      inferenceBackend: llmAttempt.backend,
      provider: llmAttempt.provider,
      model: llmAttempt.model,
      degraded: llmAttempt.degraded,
      contentPatch: filteredLlmPatch,
      suggestedTitle: clampSingleLineC2(
        llmAttempt.value.suggestedTitle ?? frame.title,
        80,
        frame.title,
      ),
      suggestedSummary: clampSingleLineC2(
        llmAttempt.value.suggestedSummary ?? `${frame.summary} [${persona.defaultStanceLabel}]`,
        140,
        frame.summary,
      ),
      craftNotes:
        Array.isArray(llmAttempt.value.craftNotes) && llmAttempt.value.craftNotes.length > 0
          ? llmAttempt.value.craftNotes.map(n => clampSingleLineC2(String(n), 220, 'Craft note.'))
          : [
              `${persona.label}: Kept card title <=80 chars and summary <=140 chars single-line (Feature Pass C2).`,
            ],
    };
  }

  const baseContent = buildDomainStarterContent(
    subgraph.domainId,
    persona,
    frame.summary || frame.title,
  );
  const filteredPatch =
    options.fields && options.fields.length > 0
      ? Object.fromEntries(
          options.fields.map(field => [
            field,
            baseContent[field] ?? `${persona.defaultStanceLabel}: sharpened ${field} for "${frame.title}".`,
          ]),
        )
      : baseContent;

  return {
    canonicalBoardDigest: subgraph.canonicalBoardDigest,
    frameId: frame.id,
    personaId: persona.id,
    inferenceBackend: 'deterministic-fallback',
    provider: llmAttempt.provider,
    model: llmAttempt.model,
    degraded: llmAttempt.degraded,
    ...(llmAttempt.degradedReason ? { degradedReason: llmAttempt.degradedReason } : {}),
    contentPatch: filteredPatch,
    suggestedTitle: clampSingleLineC2(frame.title, 80, frame.title),
    suggestedSummary: clampSingleLineC2(
      `${frame.summary} [${persona.defaultStanceLabel}]`,
      140,
      frame.summary,
    ),
    craftNotes: [
      `${persona.label}: Kept card title <=80 chars and summary <=140 chars single-line (Feature Pass C2), placing deep prose strictly inside inspector content fields.`,
      `Primary device applied: ${persona.layers.rhetoric.devices[0].name} (weight ${persona.layers.rhetoric.devices[0].weight}).`,
    ],
  };
}

// ─── 4. Motif & Setup-Payoff Tracker ─────────────────────────────────────────

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'under',
  'when', 'where', 'before', 'after', 'beat', 'scene', 'shot', 'frame', 'title',
  'summary', 'hero', 'player', 'user', 'their', 'have', 'will', 'must', 'only',
]);

export function trackSubgraphMotifs(
  subgraph: InspectedSubgraphInput,
  explicitMotifs?: readonly string[],
): DramaturgMotifTrackOutput {
  const frames = subgraph.frames.map(f => f.frame);
  if (frames.length === 0) {
    return {
      canonicalBoardDigest: subgraph.canonicalBoardDigest,
      domainId: subgraph.domainId,
      motifs: [],
      closureRatio: 1,
    };
  }

  let candidateTerms: string[];
  if (explicitMotifs && explicitMotifs.length > 0) {
    candidateTerms = explicitMotifs.map(m => m.trim()).filter(Boolean).slice(0, 12);
  } else {
    const freq = new Map<string, number>();
    for (const f of frames) {
      const words = new Set(
        `${f.title} ${f.summary} ${JSON.stringify(f.content ?? {})}`
          .toLowerCase()
          .split(/[^a-z0-9_]+/)
          .filter(w => w.length >= 4 && !STOPWORDS.has(w)),
      );
      for (const w of words) {
        freq.set(w, (freq.get(w) ?? 0) + 1);
      }
    }
    candidateTerms = [...freq.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, 5)
      .map(([term]) => term);
  }

  const motifs: MotifOccurrence[] = candidateTerms.map((term, idx) => {
    const needle = term.toLowerCase();
    const hits = frames.filter(f =>
      `${f.title} ${f.summary} ${JSON.stringify(f.content ?? {})}`.toLowerCase().includes(needle),
    );

    if (hits.length === 0) {
      return {
        motifId: `motif-${idx + 1}`,
        label: term,
        setupFrameIds: [],
        echoFrameIds: [],
        payoffFrameIds: [],
        status: 'unearned_payoff',
        recommendation: `Motif "${term}" has zero grounded appearances in the inspected subgraph; plant an upstream setup beat first.`,
      };
    }

    if (hits.length === 1) {
      const only = hits[0];
      const isLatePayoff =
        only.type === 'consequence' || only.type === 'reveal' || only.type === 'set_piece';
      return {
        motifId: `motif-${idx + 1}`,
        label: term,
        setupFrameIds: isLatePayoff ? [] : [only.id],
        echoFrameIds: [],
        payoffFrameIds: isLatePayoff ? [only.id] : [],
        status: isLatePayoff ? 'unearned_payoff' : 'dangling_setup',
        recommendation: isLatePayoff
          ? `Motif "${term}" pays off in "${only.id}" without an earlier setup in the causal cone.`
          : `Motif "${term}" is planted in "${only.id}" without a downstream callback or payoff beat.`,
      };
    }

    return {
      motifId: `motif-${idx + 1}`,
      label: term,
      setupFrameIds: [hits[0].id],
      echoFrameIds: hits.slice(1, -1).map(h => h.id),
      payoffFrameIds: [hits[hits.length - 1].id],
      status: 'resolved',
      recommendation: `Motif "${term}" arcs cleanly from setup (${hits[0].id}) to payoff (${hits[hits.length - 1].id}).`,
    };
  });

  const resolvedCount = motifs.filter(m => m.status === 'resolved').length;
  const closureRatio =
    motifs.length === 0 ? 1 : Number((resolvedCount / motifs.length).toFixed(3));

  return {
    canonicalBoardDigest: subgraph.canonicalBoardDigest,
    domainId: subgraph.domainId,
    motifs,
    closureRatio,
  };
}
