// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/contracts.ts ──────────────────
//
// Cross-Domain Dramaturg Nexus contracts (v0.3.0):
//   - 6 studio domains (`rpg`, `marketing`, `cinematic`, `screenplay`,
//     `world-forge`, `canon`)
//   - Cross-domain edge predicates (7 canonical + 7 stateful relational aliases)
//   - 4-tier `visibility_tier` (`public_safe`, `internal_production`,
//     `spoiler_author_only`, `nda_confidential`) + 4 confidential tag keys
//     enforced at SQL pre-filter and Outbound Confidentiality Gate boundaries
//   - Binary Merkle-rooted SHA-256 `NexusReceipt` ledger (`merkleRootSha256`)
//   - Stateful 3-chain cross-domain contradiction contracts
//
// ─────────────────────────────────────────────────────────────────────────────

export const NEXUS_DOMAINS = [
  'rpg',
  'marketing',
  'cinematic',
  'screenplay',
  'world-forge',
  'canon',
] as const;

export type NexusDomain = (typeof NEXUS_DOMAINS)[number];

export const NEXUS_EDGE_PREDICATES = [
  'ANCHORS_BEAT_IN_ZONE',
  'BINDS_SPEAKER_ENTITY',
  'ADAPTS_BEAT_TO_SHOT',
  'CONTINUITY_DEPENDS_ON',
  'PROMOTES_BEAT_IN_TOUCHPOINT',
  'BACKS_CLAIM_WITH_EVIDENCE',
  'GOVERNED_BY_CANON_RULE',
  'mutates_state',
  'requires_state',
  'depicts_entity',
  'adapts_beat',
  'claims_evidence',
  'governed_by_canon',
  'contradicts_domain',
] as const;

export type NexusEdgePredicate = (typeof NEXUS_EDGE_PREDICATES)[number];

export const NEXUS_VISIBILITY_TIERS = [
  'public_safe',
  'internal_production',
  'spoiler_author_only',
  'nda_confidential',
] as const;

export type NexusVisibilityTier = (typeof NEXUS_VISIBILITY_TIERS)[number];

export const CONFIDENTIAL_TAG_KEYS = [
  'rpg:authorOnlyNotes',
  'cinematic:unreleasedSpoiler',
  'marketing:embargoed',
  'screenplay:ndaLocked',
] as const;

export type ConfidentialTagKey = (typeof CONFIDENTIAL_TAG_KEYS)[number];

export type NexusSourceTag = 'public' | ConfidentialTagKey;

export interface NexusStateFact {
  readonly nodeId: string;
  readonly op: 'mutates' | 'requires';
  readonly stateKey: string;
  readonly stateValue: string;
}

export interface NexusNodeInput {
  readonly nodeId: string;
  readonly domain: NexusDomain;
  readonly projectId: string;
  readonly entityKind: string;
  readonly title: string;
  readonly summary: string;
  readonly bodyText?: string;
  readonly sourceTag?: NexusSourceTag;
  readonly visibilityTier?: NexusVisibilityTier;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface NexusEdgeInput {
  readonly edgeId?: string;
  readonly predicate: NexusEdgePredicate;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly weight?: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface NexusArtifactDigest {
  readonly posixPath: string;
  readonly contentSha256: string;
}

export interface NexusReceipt {
  readonly receiptId: string;
  readonly ingestedAt: string;
  readonly sourceDigest: string;
  readonly bundleSha256: string;
  readonly merkleRootSha256: string;
  readonly artifactDigests: readonly NexusArtifactDigest[];
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly embedderId: string;
}

export type NexusContradictionKind =
  | 'dead_or_absent_speaker'
  | 'unbacked_marketing_claim'
  | 'spoiler_boundary_collision'
  | 'zone_continuity_mismatch'
  | 'STATE_LIFECYCLE_DEADLOCK'
  | 'PROP_STATE_CONFLICT'
  | 'UNBACKED_CLAIM_NDA_COLLISION';

export interface NexusContradiction {
  readonly contradictionId: string;
  readonly kind: NexusContradictionKind;
  readonly severity: 'blocker' | 'warning';
  readonly nodeIds: readonly string[];
  readonly edgeIds: readonly string[];
  readonly explanation: string;
}

export interface PersonaNexusOverlay {
  readonly personaId: string;
  readonly primaryDomain: NexusDomain;
  readonly domainBoosts: Readonly<Record<NexusDomain, number>>;
  readonly preferredPredicates: readonly NexusEdgePredicate[];
  readonly forbiddenSources: readonly ConfidentialTagKey[];
  readonly allowedVisibilityTiers: readonly NexusVisibilityTier[];
}

export interface NexusQueryHit {
  readonly nodeId: string;
  readonly domain: NexusDomain;
  readonly projectId: string;
  readonly entityKind: string;
  readonly title: string;
  readonly summary: string;
  readonly sourceTag: NexusSourceTag;
  readonly visibilityTier: NexusVisibilityTier;
  readonly rrfScore: number;
  readonly lexicalRank: number | null;
  readonly semanticRank: number | null;
  readonly cosineSimilarity: number | null;
  readonly connectedEdges: ReadonlyArray<{
    readonly edgeId: string;
    readonly predicate: NexusEdgePredicate;
    readonly fromNodeId: string;
    readonly toNodeId: string;
  }>;
}

export interface NexusQueryResult {
  readonly nexusInitialized: boolean;
  readonly query: string;
  readonly personaId: string | null;
  readonly appliedForbiddenSources: readonly ConfidentialTagKey[];
  readonly allowedVisibilityTiers: readonly NexusVisibilityTier[];
  readonly retrievalMode: 'hybrid-rrf' | 'lexical-fallback' | 'empty';
  readonly embedderId: string;
  readonly advisories: readonly string[];
  readonly hits: readonly NexusQueryHit[];
  readonly contradictions: readonly NexusContradiction[];
  readonly latestReceipt: NexusReceipt | null;
}

export interface NexusIngestResult {
  readonly dryRun: boolean;
  readonly receipt: NexusReceipt;
  readonly ingestedNodes: number;
  readonly ingestedEdges: number;
  readonly embeddedVectors: number;
  readonly dbSizeBytes: number;
  readonly contradictions: readonly NexusContradiction[];
  readonly advisories: readonly string[];
}
