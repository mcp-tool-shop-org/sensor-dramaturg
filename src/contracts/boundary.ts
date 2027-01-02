// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/contracts/boundary.ts ───────────────
//
// End-to-end boundary contracts linking:
//   `storyboard_inspect_subgraph` → `dramaturg_*` → `storyboard_propose_patch`
//
// Compatible with `@storyboard-os/core` v1.7.0+ and v1.8.0+ without requiring
// filesystem writes or mutating user Project Packs (Feature Pass C3 preserved).
//
// ─────────────────────────────────────────────────────────────────────────────

import { z } from 'zod';

type DeepReadonly<T> = T extends readonly (infer U)[]
  ? readonly DeepReadonly<U>[]
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;

export const DramaturgDomainSchema = z.enum(['rpg', 'marketing', 'cinematic', 'screenplay']);
export type DramaturgDomain = z.infer<typeof DramaturgDomainSchema>;

export type AutonomyLevel = 0 | 1 | 2 | 3;

export const SubgraphFrameAnnotationSchema = z.object({
  id: z.string().optional(),
  type: z.string(),
  text: z.string(),
});

export const SubgraphFrameSchema = z.looseObject({
  id: z.string().min(1),
  type: z.string().min(1),
  title: z.string(),
  summary: z.string(),
  parentFrameId: z.string().nullable().optional(),
  content: z.record(z.string(), z.unknown()).optional(),
  annotations: z.array(SubgraphFrameAnnotationSchema).optional(),
});

export type MinimalSubgraphFrame = DeepReadonly<z.infer<typeof SubgraphFrameSchema>>;

export const SubgraphConnectionSchema = z.looseObject({
  id: z.string().min(1),
  fromFrameId: z.string().min(1),
  toFrameId: z.string().min(1),
  type: z.string().min(1),
  label: z.string().optional(),
});

export type MinimalSubgraphConnection = DeepReadonly<z.infer<typeof SubgraphConnectionSchema>>;

export const SubgraphFrameRoleSchema = z.enum([
  'focus',
  'upstream',
  'downstream',
  'bidirectional_loop',
  'branch_sibling',
  'parent_container',
]);

export const AnnotatedSubgraphFrameSchema = z.object({
  frame: SubgraphFrameSchema,
  role: SubgraphFrameRoleSchema.optional(),
  hopDistance: z.number().optional(),
  upstreamDistance: z.number().nullable().optional(),
  downstreamDistance: z.number().nullable().optional(),
  matchesStatusFilter: z.boolean().optional(),
});

export type AnnotatedSubgraphFrameInput = DeepReadonly<
  z.infer<typeof AnnotatedSubgraphFrameSchema>
>;

export const UpstreamEntryConditionSchema = z.object({
  sourceFrameId: z.string(),
  targetFrameId: z.string(),
  connectionId: z.string().optional(),
  kind: z.enum(['horizon_cut_edge', 'connection_guard', 'frame_gate']),
  stateKey: z.string().optional(),
  conditionSummary: z.string(),
  sourceInsideSubgraph: z.boolean(),
});

export type UpstreamEntryConditionInput = DeepReadonly<
  z.infer<typeof UpstreamEntryConditionSchema>
>;

export const DownstreamStateConsumerSchema = z.object({
  producerFrameId: z.string(),
  consumerFrameId: z.string(),
  connectionId: z.string().optional(),
  stateKey: z.string().optional(),
  consumerInsideSubgraph: z.boolean(),
  impactSummary: z.string(),
});

export type DownstreamStateConsumerInput = DeepReadonly<
  z.infer<typeof DownstreamStateConsumerSchema>
>;

export const InspectedSubgraphSchema = z.object({
  projectId: z.string().min(1),
  domainId: DramaturgDomainSchema,
  canonicalBoardDigest: z.string().min(1),
  baseUpdatedAt: z.string().min(1).optional(),
  subgraphDigest: z.string().optional(),
  focusFrameIds: z.array(z.string()),
  frames: z.array(AnnotatedSubgraphFrameSchema),
  connections: z.array(SubgraphConnectionSchema),
  upstreamEntryConditions: z.array(UpstreamEntryConditionSchema).optional(),
  downstreamStateConsumers: z.array(DownstreamStateConsumerSchema).optional(),
  truncated: z.boolean().optional(),
});

export type InspectedSubgraphInput = DeepReadonly<z.infer<typeof InspectedSubgraphSchema>>;

export type DramaturgPatchOperation =
  | {
      readonly op: 'add_frame';
      readonly frame: {
        readonly id: string;
        readonly type: string;
        readonly title: string;
        readonly summary: string;
        readonly parentFrameId?: string;
        readonly position?: { readonly x: number; readonly y: number };
        readonly size?: { readonly width: number; readonly height: number };
        readonly content?: Readonly<Record<string, unknown>>;
        readonly annotations?: readonly unknown[];
      };
    }
  | { readonly op: 'remove_frame'; readonly frameId: string }
  | {
      readonly op: 'duplicate_frame';
      readonly sourceId: string;
      readonly newId: string;
      readonly dx?: number;
      readonly dy?: number;
      readonly titleSuffix?: string;
    }
  | {
      readonly op: 'update_frame_meta';
      readonly frameId: string;
      readonly title?: string;
      readonly summary?: string;
      readonly position?: { readonly x: number; readonly y: number };
    }
  | {
      readonly op: 'update_frame_content';
      readonly frameId: string;
      readonly patch: Readonly<Record<string, unknown>>;
    }
  | {
      readonly op: 'add_connection';
      readonly connection: {
        readonly id: string;
        readonly fromFrameId: string;
        readonly toFrameId: string;
        readonly type: string;
        readonly label?: string;
      };
    }
  | {
      readonly op: 'update_connection';
      readonly connectionId: string;
      readonly fromFrameId?: string;
      readonly toFrameId?: string;
      readonly type?: string;
      readonly label?: string;
    }
  | { readonly op: 'remove_connection'; readonly connectionId: string }
  | {
      readonly op: 'set_frame_parent';
      readonly childId: string;
      readonly parentId?: string;
    };

export interface DramaturgPatchVariant {
  readonly variantId: string;
  readonly label: string; // C2: single-line <= 80 chars
  readonly rationale: string;
  readonly tradeOffs: string;
  readonly personaId: string; // ^[a-z0-9]+(?:-[a-z0-9]+)*$
  readonly stanceLabel: string; // single-line <= 40 chars
  readonly operations: readonly DramaturgPatchOperation[];
}

export interface DramaturgPatchProposalEnvelope {
  readonly kind: 'storyboard-patch-proposal';
  readonly schemaVersion: 1;
  readonly proposalId: string;
  readonly domain: DramaturgDomain;
  readonly projectId: string;
  readonly basePackDigest: string;
  readonly baseUpdatedAt: string;
  readonly createdAt: string;
  readonly authorNote: string;
  readonly variants: readonly DramaturgPatchVariant[];
}

export interface EvidenceCitation {
  readonly kind: 'frame' | 'connection';
  readonly id: string;
  readonly origin: 'existing_board' | 'introduced_in_variant';
}

export interface DramaturgFinding {
  readonly findingId: string;
  readonly personaId: string;
  readonly severity: 'structural_risk' | 'pacing_drag' | 'gate_deadlock' | 'craft_note';
  readonly headline: string;
  readonly critique: string;
  readonly citations: readonly EvidenceCitation[];
}

export type DramaturgInferenceBackend =
  | 'neon-gemini'
  | 'colab-ollama'
  | 'ollama-local'
  | 'deterministic-fallback';

export interface DramaturgCritiqueOutput {
  readonly projectId: string;
  readonly domainId: DramaturgDomain;
  readonly canonicalBoardDigest: string;
  readonly subgraphDigest: string;
  readonly activePersonaIds: readonly string[];
  readonly inferenceBackend: DramaturgInferenceBackend;
  readonly provider?: string;
  readonly model?: string;
  readonly degraded?: boolean;
  readonly degradedReason?: string;
  readonly confidentialityCode?: string;
  readonly advisories?: readonly string[];
  readonly findings: readonly DramaturgFinding[];
  readonly strippedHallucinatedIds: readonly string[];
}

export type PreBwsVetoCode =
  | 'CANON_MUST_NOT_VIOLATION'
  | 'TABLETOP_DRIFT_TERM'
  | 'C2_CARD_PROSE_VIOLATION';

export interface VetoedVariantRecord {
  readonly variantId: string;
  readonly codes: readonly PreBwsVetoCode[];
  readonly ruleIds: readonly string[];
  readonly explanations: readonly string[];
}

export interface PairwiseJaccardRecord {
  readonly variantA: string;
  readonly variantB: string;
  readonly similarity: number;
  readonly distance: number;
}

export interface DramaturgPitchVariantsOutput {
  readonly canonicalBoardDigest: string;
  readonly inferenceBackend: DramaturgInferenceBackend;
  readonly provider?: string;
  readonly model?: string;
  readonly degraded?: boolean;
  readonly degradedReason?: string;
  readonly confidentialityCode?: string;
  readonly advisories?: readonly string[];
  /** Ready to pass 1:1 into `storyboard_propose_patch` (2..4 contrastive variants, C2 compliant). */
  readonly patchProposal: DramaturgPatchProposalEnvelope;
  /** Per-variant verified evidence ledger (preserving newly added frame/connection IDs). */
  readonly variantEvidence: Readonly<Record<string, readonly EvidenceCitation[]>>;
  /** Best-Worst Scaling (BWS) contrastive diversity score in [0, 100]. */
  readonly bwsContrastScore: number;
  readonly bwsMethod?: 'deterministic-jaccard' | 'gemini-decisions-active';
  readonly bwsScores?: ReadonlyArray<{
    readonly variantId: string;
    readonly bestMinusWorst: number;
    readonly bwsNetScore: number;
    readonly bwsScore0To100: number;
    readonly structuralBreadth: number;
  }>;
  readonly pairwiseJaccardDistances?: readonly PairwiseJaccardRecord[];
  readonly vetoedCanonVariantIds?: readonly string[];
  readonly vetoedVariants?: readonly VetoedVariantRecord[];
  readonly strippedHallucinatedIds: readonly string[];
}

export interface DramaturgPunchUpOutput {
  readonly canonicalBoardDigest: string;
  readonly frameId: string;
  readonly personaId: string;
  readonly inferenceBackend: DramaturgInferenceBackend;
  readonly provider?: string;
  readonly model?: string;
  readonly degraded?: boolean;
  readonly degradedReason?: string;
  /** C2-safe inspector `content.*` field rewrites (never bloated onto card glance titles). */
  readonly contentPatch: Readonly<Record<string, unknown>>;
  readonly suggestedTitle?: string;
  readonly suggestedSummary?: string;
  readonly craftNotes: readonly string[];
}

export interface MotifOccurrence {
  readonly motifId: string;
  readonly label: string;
  readonly setupFrameIds: readonly string[];
  readonly echoFrameIds: readonly string[];
  readonly payoffFrameIds: readonly string[];
  readonly status: 'resolved' | 'dangling_setup' | 'unearned_payoff';
  readonly recommendation: string;
}

export interface DramaturgMotifTrackOutput {
  readonly canonicalBoardDigest: string;
  readonly domainId: DramaturgDomain;
  readonly motifs: readonly MotifOccurrence[];
  readonly closureRatio: number;
}
