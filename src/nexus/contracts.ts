// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/contracts.ts ──────────────────
//
// Cross-Domain Dramaturg Nexus contracts (v0.2.0):
//   - 6 studio domains (`rpg`, `marketing`, `cinematic`, `screenplay`,
//     `world-forge`, `canon`)
//   - 7 typed cross-domain edge predicates
//   - 4 confidential spoiler / embargo tag keys enforced at SQL pre-filter and
//     outbound cloud Confidentiality Gate boundaries
//   - `@mcptoolshop/db-cluster`-compatible SHA-256 `NexusReceipt` ledger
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
] as const;

export type NexusEdgePredicate = (typeof NEXUS_EDGE_PREDICATES)[number];

export const CONFIDENTIAL_TAG_KEYS = [
  'rpg:authorOnlyNotes',
  'cinematic:unreleasedSpoiler',
  'marketing:embargoed',
  'screenplay:ndaLocked',
] as const;

export type ConfidentialTagKey = (typeof CONFIDENTIAL_TAG_KEYS)[number];

export type NexusSourceTag = 'public' | ConfidentialTagKey;

export interface NexusNodeInput {
  readonly nodeId: string;
  readonly domain: NexusDomain;
  readonly projectId: string;
  readonly entityKind: string;
  readonly title: string;
  readonly summary: string;
  readonly bodyText?: string;
  readonly sourceTag?: NexusSourceTag;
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

export interface NexusReceipt {
  readonly receiptId: string;
  readonly ingestedAt: string;
  readonly sourceDigest: string;
  readonly bundleSha256: string;
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly embedderId: string;
}

export type NexusContradictionKind =
  | 'dead_or_absent_speaker'
  | 'unbacked_marketing_claim'
  | 'spoiler_boundary_collision'
  | 'zone_continuity_mismatch';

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
}

export interface NexusQueryHit {
  readonly nodeId: string;
  readonly domain: NexusDomain;
  readonly projectId: string;
  readonly entityKind: string;
  readonly title: string;
  readonly summary: string;
  readonly sourceTag: NexusSourceTag;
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
  readonly contradictions: readonly NexusContradiction[];
  readonly advisories: readonly string[];
}
