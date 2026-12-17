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

export type DramaturgDomain = 'rpg' | 'marketing' | 'cinematic' | 'screenplay';

export type AutonomyLevel = 0 | 1 | 2 | 3;

export interface MinimalSubgraphFrame {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly summary: string;
  readonly parentFrameId?: string | null;
  readonly content?: Readonly<Record<string, unknown>>;
  readonly annotations?: ReadonlyArray<{ readonly id?: string; readonly type: string; readonly text: string }>;
  readonly [extra: string]: unknown;
}

export interface MinimalSubgraphConnection {
  readonly id: string;
  readonly fromFrameId: string;
  readonly toFrameId: string;
  readonly type: string;
  readonly label?: string;
  readonly [extra: string]: unknown;
}

export interface AnnotatedSubgraphFrameInput {
  readonly frame: MinimalSubgraphFrame;
  readonly role?:
    | 'focus'
    | 'upstream'
    | 'downstream'
    | 'bidirectional_loop'
    | 'branch_sibling'
    | 'parent_container';
  readonly hopDistance?: number;
  readonly upstreamDistance?: number | null;
  readonly downstreamDistance?: number | null;
  readonly matchesStatusFilter?: boolean;
}

export interface UpstreamEntryConditionInput {
  readonly sourceFrameId: string;
  readonly targetFrameId: string;
  readonly connectionId?: string;
  readonly kind: 'horizon_cut_edge' | 'connection_guard' | 'frame_gate';
  readonly stateKey?: string;
  readonly conditionSummary: string;
  readonly sourceInsideSubgraph: boolean;
}

export interface DownstreamStateConsumerInput {
  readonly producerFrameId: string;
  readonly consumerFrameId: string;
  readonly connectionId?: string;
  readonly stateKey?: string;
  readonly consumerInsideSubgraph: boolean;
  readonly impactSummary: string;
}

export interface InspectedSubgraphInput {
  readonly projectId: string;
  readonly domainId: DramaturgDomain;
  readonly canonicalBoardDigest: string;
  readonly subgraphDigest?: string;
  readonly focusFrameIds: readonly string[];
  readonly frames: readonly AnnotatedSubgraphFrameInput[];
  readonly connections: readonly MinimalSubgraphConnection[];
  readonly upstreamEntryConditions?: readonly UpstreamEntryConditionInput[];
  readonly downstreamStateConsumers?: readonly DownstreamStateConsumerInput[];
  readonly truncated?: boolean;
}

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
      readonly label?: string | null;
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
