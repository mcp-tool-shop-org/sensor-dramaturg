// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/store.ts ──────────────────────
//
// Cross-Domain Dramaturg Nexus Store (`node:sqlite` + Pure-TS `Float32Array` RRF):
//   - Zero native C++ addons (`node:sqlite` built into Node >= 22.13.0)
//   - Hardened SQLite pragmas (`trusted_schema = OFF`, `foreign_keys = ON`, WAL)
//   - FTS5 `unicode61` lexical index + 768-dim L2-normalized `Float32Array`
//     cosine scan isolated strictly by `embedder_id`
//   - Pre-ranking SQL `WHERE` spoiler seawall over BOTH `source_tag` AND
//     `visibility_tier IN (...)` so rank denominators never leak gaps
//   - Symmetric IEEE-754 Reciprocal Rank Fusion (RRF, k = 60, 12-decimal
//     precision, `1e-12` epsilon) with bytewise UTF-8 `nodeId` tie-breaking
//   - Domain-separated binary Merkle SHA-256 `NexusReceipt` ledger & stateful
//     3-chain cross-domain contradiction detector
//
// ─────────────────────────────────────────────────────────────────────────────

import { createHash } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { InspectedSubgraphInput } from '../contracts/boundary.js';
import type { TasteCanonBundle } from '../integrations/tasteEngine.js';
import {
  CONFIDENTIAL_TAG_KEYS,
  NEXUS_DOMAINS,
  NEXUS_EDGE_PREDICATES,
  NEXUS_VISIBILITY_TIERS,
  type ConfidentialTagKey,
  type NexusArtifactDigest,
  type NexusContradiction,
  type NexusDomain,
  type NexusEdgeInput,
  type NexusEdgePredicate,
  type NexusIngestResult,
  type NexusNodeInput,
  type NexusQueryHit,
  type NexusQueryResult,
  type NexusReceipt,
  type NexusSourceTag,
  type NexusStateFact,
  type NexusVisibilityTier,
} from './contracts.js';
import {
  buildAuthorNoteEdgeId,
  buildAuthorNoteNodeId,
  buildCanonRuleEdgeId,
  buildCanonRuleNodeId,
  buildConnectionEdgeId,
  buildFrameNodeId,
  buildWorldForgeZoneNodeId,
  buildZoneAnchorEdgeId,
  normalizeWorldForgeZoneKey,
} from './ids.js';
import { getPersonaNexusOverlay } from './overlays.js';
import {
  compareRrfCandidates,
  compareUtf8Bytewise,
  computeArtifactMerkleRoot,
  computeSymmetricRrfScore,
  roundRrfScore12,
} from './rrf.js';
import { WorkspaceSandbox } from './sandbox.js';
import { decomposeWorkspaceArtifacts } from './workspaceIngest.js';

export const NEXUS_VECTOR_DIM = 768;
const RRF_K = 60;

export interface NexusVectorEmbedder {
  readonly embedderId: string;
  embedBatch(texts: readonly string[]): Promise<readonly Float32Array[] | null>;
}

/** L2-normalize a vector into a fresh 768-dim `Float32Array` (returns null if invalid/zero norm). */
export function normalizeVector768(values: ArrayLike<number>): Float32Array | null {
  if (values.length !== NEXUS_VECTOR_DIM) return null;
  const out = new Float32Array(NEXUS_VECTOR_DIM);
  let sumSq = 0;
  for (let i = 0; i < NEXUS_VECTOR_DIM; i++) {
    const v = Number(values[i]);
    if (!Number.isFinite(v)) return null;
    out[i] = v;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm < 1e-12) return null;
  for (let i = 0; i < NEXUS_VECTOR_DIM; i++) {
    out[i] /= norm;
  }
  return out;
}

export function cosineDotNormalized768(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < NEXUS_VECTOR_DIM; i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

function vectorToUint8Blob(vec: Float32Array): Uint8Array {
  return new Uint8Array(vec.buffer, vec.byteOffset, vec.byteLength);
}

function blobToVector768(blob: Uint8Array): Float32Array | null {
  if (blob.byteLength !== NEXUS_VECTOR_DIM * 4) return null;
  const aligned = new Uint8Array(blob.byteLength);
  aligned.set(blob);
  return new Float32Array(aligned.buffer);
}

/** Sanitize user query text into a safe FTS5 token disjunction (`"tok1" OR "tok2"`) in O(N) time. */
export function buildSafeFts5MatchQuery(rawQuery: string): string | null {
  const tokens: string[] = [];
  let cur = '';
  const capped = rawQuery.slice(0, 512).toLowerCase();
  for (let i = 0; i < capped.length; i++) {
    const code = capped.charCodeAt(i);
    const isAlnum = (code >= 97 && code <= 122) || (code >= 48 && code <= 57) || code === 95;
    if (isAlnum) {
      cur += capped[i];
    } else if (cur.length > 0) {
      if (cur.length >= 2 && tokens.length < 16 && !tokens.includes(cur)) {
        tokens.push(cur);
      }
      cur = '';
    }
  }
  if (cur.length >= 2 && tokens.length < 16 && !tokens.includes(cur)) {
    tokens.push(cur);
  }
  if (tokens.length === 0) return null;
  return tokens.map(t => `"${t}"`).join(' OR ');
}

const VISIBILITY_TIER_RANK: Readonly<Record<NexusVisibilityTier, number>> = {
  public_safe: 0,
  internal_production: 1,
  spoiler_author_only: 2,
  nda_confidential: 3,
};

const SYNTHETIC_ZONE_STUBS = new WeakSet<NexusNodeInput>();

function getUnprefixedFieldSegments(key: ConfidentialTagKey): readonly string[] {
  const parts = key.split(':');
  return parts.length > 1 ? parts.slice(1).filter(Boolean) : [];
}

const CONFIDENTIAL_FIELD_KEY_SET: ReadonlySet<string> = new Set<string>([
  ...CONFIDENTIAL_TAG_KEYS,
  ...CONFIDENTIAL_TAG_KEYS.flatMap(getUnprefixedFieldSegments),
]);

function hasNonEmptyConfidentialValue(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) {
    return value.some(item => hasNonEmptyConfidentialValue(item));
  }
  if (value !== null && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return Boolean(value);
}

function matchConfidentialKeyInMetadata(
  meta: Readonly<Record<string, unknown>>,
  keys: Iterable<ConfidentialTagKey>,
): ConfidentialTagKey | null {
  const keySpecs: Array<{
    readonly key: ConfidentialTagKey;
    readonly segments: readonly string[];
  }> = [];
  for (const key of keys) {
    keySpecs.push({ key, segments: getUnprefixedFieldSegments(key) });
  }
  if (keySpecs.length === 0) return null;

  const stack: unknown[] = [meta];
  const seen = new Set<object>();

  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;
    if (seen.has(cur)) continue;
    seen.add(cur);

    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i--) {
        stack.push(cur[i]);
      }
      continue;
    }

    const rec = cur as Record<string, unknown>;
    for (const { key, segments } of keySpecs) {
      if (
        hasNonEmptyConfidentialValue(rec[key]) ||
        rec.confidentiality === key ||
        rec.sourceTag === key
      ) {
        return key;
      }
      for (const seg of segments) {
        if (
          hasNonEmptyConfidentialValue(rec[seg]) ||
          rec.confidentiality === seg ||
          rec.sourceTag === seg
        ) {
          return key;
        }
      }
    }

    for (const val of Object.values(rec)) {
      if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }

  return null;
}

function stripConfidentialKeys(value: unknown, seen = new WeakSet<object>()): unknown {
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) return undefined;
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map(item => stripConfidentialKeys(item, seen));
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (CONFIDENTIAL_FIELD_KEY_SET.has(k)) continue;
    out[k] = stripConfidentialKeys(v, seen);
  }
  return out;
}

function extractAuthorOnlyNotes(raw: unknown): string[] {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? [trimmed] : [];
  }
  if (Array.isArray(raw)) {
    return raw
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map(x => x.trim());
  }
  return [];
}

function parseMetadataVisibilityTier(
  meta: Readonly<Record<string, unknown>>,
): NexusVisibilityTier | null {
  const raw = meta.visibility_tier ?? meta.visibilityTier;
  if (
    typeof raw === 'string' &&
    (NEXUS_VISIBILITY_TIERS as readonly string[]).includes(raw)
  ) {
    return raw as NexusVisibilityTier;
  }
  return null;
}

function tierForSourceTag(sourceTag: NexusSourceTag): NexusVisibilityTier {
  if (sourceTag === 'rpg:authorOnlyNotes') return 'spoiler_author_only';
  if (
    sourceTag === 'cinematic:unreleasedSpoiler' ||
    sourceTag === 'screenplay:ndaLocked' ||
    sourceTag === 'marketing:embargoed'
  ) {
    return 'nda_confidential';
  }
  return 'public_safe';
}

function moreRestrictiveTier(
  a: NexusVisibilityTier,
  b: NexusVisibilityTier,
): NexusVisibilityTier {
  return VISIBILITY_TIER_RANK[a] >= VISIBILITY_TIER_RANK[b] ? a : b;
}

function detectNodeSourceTag(node: NexusNodeInput): NexusSourceTag {
  // Explicit confidential tags are honored immediately, whereas an explicit
  // `'public'` tag must never skip confidential metadata or visibilityTier checks.
  if (
    node.sourceTag &&
    node.sourceTag !== 'public' &&
    (CONFIDENTIAL_TAG_KEYS as readonly string[]).includes(node.sourceTag)
  ) {
    return node.sourceTag;
  }
  const meta = node.metadata ?? {};
  const metaConfidentialTag = matchConfidentialKeyInMetadata(meta, CONFIDENTIAL_TAG_KEYS);
  if (metaConfidentialTag) {
    return metaConfidentialTag;
  }
  const explicitTier =
    node.visibilityTier &&
    (NEXUS_VISIBILITY_TIERS as readonly string[]).includes(node.visibilityTier)
      ? node.visibilityTier
      : null;
  const metaTier = parseMetadataVisibilityTier(meta);
  const effectiveTier =
    explicitTier && metaTier
      ? moreRestrictiveTier(explicitTier, metaTier)
      : (explicitTier ?? metaTier);
  if (effectiveTier === 'spoiler_author_only') return 'rpg:authorOnlyNotes';
  if (effectiveTier === 'nda_confidential') {
    return node.domain === 'screenplay'
      ? 'screenplay:ndaLocked'
      : 'cinematic:unreleasedSpoiler';
  }
  return 'public';
}

function detectNodeVisibilityTier(
  node: NexusNodeInput,
  sourceTag: NexusSourceTag,
): NexusVisibilityTier {
  let resolved: NexusVisibilityTier = tierForSourceTag(sourceTag);
  if (
    node.visibilityTier &&
    (NEXUS_VISIBILITY_TIERS as readonly string[]).includes(node.visibilityTier)
  ) {
    resolved = moreRestrictiveTier(resolved, node.visibilityTier);
  }
  const meta = node.metadata ?? {};
  const metaTier = parseMetadataVisibilityTier(meta);
  if (metaTier) {
    resolved = moreRestrictiveTier(resolved, metaTier);
  }
  return resolved;
}

function safeParseMetadataJson(metadataJson: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(metadataJson) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to empty metadata object for malformed legacy rows
  }
  return {};
}

function metadataHasForbiddenKey(
  metadataJson: string,
  forbiddenSet: ReadonlySet<ConfidentialTagKey>,
  allowedTiers: ReadonlySet<NexusVisibilityTier>,
): boolean {
  try {
    const parsed = JSON.parse(metadataJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return false;
    }
    const tierVal = parseMetadataVisibilityTier(parsed);
    if (tierVal && !allowedTiers.has(tierVal)) {
      return true;
    }
    if (forbiddenSet.size > 0 && matchConfidentialKeyInMetadata(parsed, forbiddenSet) !== null) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS nexus_nodes (
  node_id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  project_id TEXT NOT NULL,
  entity_kind TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body_text TEXT NOT NULL,
  source_tag TEXT NOT NULL DEFAULT 'public',
  visibility_tier TEXT NOT NULL DEFAULT 'public_safe',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  content_sha256 TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS nexus_nodes_fts USING fts5(
  node_id UNINDEXED,
  title,
  summary,
  body_text,
  tokenize = 'unicode61'
);

CREATE TABLE IF NOT EXISTS nexus_vectors (
  node_id TEXT NOT NULL,
  embedder_id TEXT NOT NULL,
  dim INTEGER NOT NULL,
  vector_f32 BLOB NOT NULL,
  PRIMARY KEY (node_id, embedder_id),
  FOREIGN KEY (node_id) REFERENCES nexus_nodes(node_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS nexus_edges (
  edge_id TEXT PRIMARY KEY,
  predicate TEXT NOT NULL,
  from_node_id TEXT NOT NULL,
  to_node_id TEXT NOT NULL,
  weight REAL NOT NULL DEFAULT 1.0,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nexus_edges_from ON nexus_edges(from_node_id);
CREATE INDEX IF NOT EXISTS idx_nexus_edges_to ON nexus_edges(to_node_id);

CREATE TABLE IF NOT EXISTS nexus_state_facts (
  fact_id TEXT PRIMARY KEY,
  node_id TEXT NOT NULL,
  op TEXT NOT NULL,
  state_key TEXT NOT NULL,
  state_value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nexus_state_key ON nexus_state_facts(state_key);

CREATE TABLE IF NOT EXISTS nexus_receipts (
  receipt_id TEXT PRIMARY KEY,
  ingested_at TEXT NOT NULL,
  source_digest TEXT NOT NULL,
  bundle_sha256 TEXT NOT NULL,
  merkle_root_sha256 TEXT NOT NULL DEFAULT '',
  artifact_digests_json TEXT NOT NULL DEFAULT '[]',
  node_count INTEGER NOT NULL,
  edge_count INTEGER NOT NULL,
  embedder_id TEXT NOT NULL
);
`;

function ensureColumnIfMissing(
  db: DatabaseSync,
  table: string,
  column: string,
  ddlSuffix: string,
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some(c => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddlSuffix};`);
  }
}

function openHardenedSqlite(dbPath: string, readOnly: boolean): DatabaseSync {
  const isFreshFile = !readOnly && (!existsSync(dbPath) || statSync(dbPath).size === 0);
  const db = new DatabaseSync(dbPath, { readOnly });
  db.exec('PRAGMA trusted_schema = OFF;');
  db.exec('PRAGMA foreign_keys = ON;');
  if (!readOnly) {
    if (isFreshFile) {
      db.exec('PRAGMA page_size = 1024;');
    }
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
    db.exec(SCHEMA_DDL);
    ensureColumnIfMissing(
      db,
      'nexus_nodes',
      'visibility_tier',
      "TEXT NOT NULL DEFAULT 'public_safe'",
    );
    db.exec('CREATE INDEX IF NOT EXISTS idx_nexus_nodes_visibility ON nexus_nodes(visibility_tier);');
    ensureColumnIfMissing(
      db,
      'nexus_receipts',
      'merkle_root_sha256',
      "TEXT NOT NULL DEFAULT ''",
    );
    ensureColumnIfMissing(
      db,
      'nexus_receipts',
      'artifact_digests_json',
      "TEXT NOT NULL DEFAULT '[]'",
    );
  }
  return db;
}

/** Convert an `InspectedSubgraphInput` and optional `TasteCanonBundle` into Nexus nodes & edges. */
export function extractNexusGraphFromSubgraph(
  subgraph: InspectedSubgraphInput,
  canonBundle?: TasteCanonBundle | null,
): { nodes: NexusNodeInput[]; edges: NexusEdgeInput[] } {
  const nodes: NexusNodeInput[] = [];
  const edges: NexusEdgeInput[] = [];

  for (const entry of subgraph.frames) {
    const f = entry.frame;
    const content = (f.content ?? {}) as Record<string, unknown>;
    const nodeId = buildFrameNodeId(subgraph.domainId, f.id);

    // Isolate unprefixed `content.authorOnlyNotes` (string or string[]) into
    // `spoiler_author_only` child nodes matching `workspaceIngest.ts`.
    const isIsolatableAuthorNotes =
      typeof content.authorOnlyNotes === 'string' || Array.isArray(content.authorOnlyNotes);
    const rawAuthorNotes = isIsolatableAuthorNotes
      ? extractAuthorOnlyNotes(content.authorOnlyNotes)
      : [];

    const parentContentRaw: Record<string, unknown> = { ...content };
    if (isIsolatableAuthorNotes) {
      delete parentContentRaw.authorOnlyNotes;
    }

    const rawFrameTier =
      content.visibility_tier ??
      content.visibilityTier ??
      f.visibility_tier ??
      f.visibilityTier;
    const parsedFrameTier: NexusVisibilityTier | undefined =
      typeof rawFrameTier === 'string' &&
      (NEXUS_VISIBILITY_TIERS as readonly string[]).includes(rawFrameTier)
        ? (rawFrameTier as NexusVisibilityTier)
        : undefined;

    const remainingConfidentialTag = matchConfidentialKeyInMetadata(
      parentContentRaw,
      CONFIDENTIAL_TAG_KEYS,
    );
    const isParentRestricted =
      remainingConfidentialTag !== null ||
      parsedFrameTier === 'spoiler_author_only' ||
      parsedFrameTier === 'nda_confidential';

    // Strip all confidential keys before serializing `bodyText` and `metadata`
    // for non-restricted (`public_safe` / `internal_production`) parent frames.
    const parentContentForSerialization = (
      isParentRestricted
        ? parentContentRaw
        : stripConfidentialKeys(parentContentRaw)
    ) as Record<string, unknown>;

    nodes.push({
      nodeId,
      domain: subgraph.domainId,
      projectId: subgraph.projectId,
      entityKind: f.type,
      title: f.title,
      summary: f.summary,
      bodyText: JSON.stringify(parentContentForSerialization),
      ...(parsedFrameTier ? { visibilityTier: parsedFrameTier } : {}),
      metadata: {
        frameId: f.id,
        ...parentContentForSerialization,
      },
    });

    rawAuthorNotes.forEach((noteText, nIdx) => {
      const noteId = buildAuthorNoteNodeId(subgraph.domainId, f.id, nIdx);
      nodes.push({
        nodeId: noteId,
        domain: subgraph.domainId,
        projectId: subgraph.projectId,
        entityKind: 'author_only_note',
        title: `${f.title} — Author Secret Note`,
        summary: noteText,
        bodyText: noteText,
        visibilityTier: 'spoiler_author_only',
        sourceTag: 'rpg:authorOnlyNotes',
        metadata: {
          parentFrameId: f.id,
          authorOnlyNotes: noteText,
        },
      });
      edges.push({
        edgeId: buildAuthorNoteEdgeId(noteId),
        predicate: 'CONTINUITY_DEPENDS_ON',
        fromNodeId: noteId,
        toNodeId: nodeId,
      });
    });

    if (typeof content.zoneId === 'string' && content.zoneId.trim().length > 0) {
      const zoneKey = normalizeWorldForgeZoneKey(content.zoneId);
      if (zoneKey.length > 0) {
        const zoneNodeId = buildWorldForgeZoneNodeId(zoneKey);
        if (!nodes.some(n => n.nodeId === zoneNodeId)) {
          const zoneNode: NexusNodeInput = {
            nodeId: zoneNodeId,
            domain: 'world-forge',
            projectId: subgraph.projectId,
            entityKind: 'zone',
            title: `Zone ${zoneKey}`,
            summary: `Spatial World Forge zone ${zoneKey}.`,
            visibilityTier: 'public_safe',
            metadata: { zoneId: zoneKey },
          };
          SYNTHETIC_ZONE_STUBS.add(zoneNode);
          nodes.push(zoneNode);
        }
        edges.push({
          edgeId: buildZoneAnchorEdgeId(nodeId, zoneKey),
          predicate: 'ANCHORS_BEAT_IN_ZONE',
          fromNodeId: nodeId,
          toNodeId: zoneNodeId,
        });
      }
    }

    const frameCanonIds = Array.isArray(content.governedByCanon) ? content.governedByCanon : [];
    for (const cid of frameCanonIds) {
      if (typeof cid !== 'string' || !cid.trim()) continue;
      const ruleNodeId = buildCanonRuleNodeId(cid);
      const edgeId = buildCanonRuleEdgeId(nodeId, cid);
      if (!edges.some(e => e.edgeId === edgeId)) {
        edges.push({
          edgeId,
          predicate: 'GOVERNED_BY_CANON_RULE',
          fromNodeId: nodeId,
          toNodeId: ruleNodeId,
        });
      }
    }
  }

  for (const c of subgraph.connections) {
    edges.push({
      edgeId: buildConnectionEdgeId(subgraph.domainId, c.id),
      predicate: 'CONTINUITY_DEPENDS_ON',
      fromNodeId: buildFrameNodeId(subgraph.domainId, c.fromFrameId),
      toNodeId: buildFrameNodeId(subgraph.domainId, c.toFrameId),
      metadata: { connectionType: c.type, label: c.label ?? '' },
    });
  }

  if (canonBundle) {
    for (const rule of canonBundle.rules) {
      const ruleNodeId = buildCanonRuleNodeId(rule.ruleId);
      if (!nodes.some(n => n.nodeId === ruleNodeId)) {
        nodes.push({
          nodeId: ruleNodeId,
          domain: 'canon',
          projectId: subgraph.projectId,
          entityKind: `canon_rule_${rule.polarity}`,
          title: `${rule.ruleId} (${rule.dimension})`,
          summary: rule.statement,
          bodyText: rule.statement,
          visibilityTier: 'public_safe',
          metadata: {
            canonId: canonBundle.canonId,
            ruleId: rule.ruleId,
            dimension: rule.dimension,
            polarity: rule.polarity,
          },
        });
      }
      for (const entry of subgraph.frames) {
        const frameNodeId = buildFrameNodeId(subgraph.domainId, entry.frame.id);
        const edgeId = buildCanonRuleEdgeId(frameNodeId, rule.ruleId);
        if (!edges.some(e => e.edgeId === edgeId)) {
          edges.push({
            edgeId,
            predicate: 'GOVERNED_BY_CANON_RULE',
            fromNodeId: frameNodeId,
            toNodeId: ruleNodeId,
          });
        }
      }
    }
  }

  return { nodes, edges };
}

function extractEntitySlugFromStateKey(key: string): string | null {
  if (key.startsWith('entity:')) return key.slice('entity:'.length);
  if (key.startsWith('flag:') && key.endsWith('_executed')) {
    return key.slice('flag:'.length, -'_executed'.length);
  }
  if (key.startsWith('flag:') && key.endsWith('_dead')) {
    return key.slice('flag:'.length, -'_dead'.length);
  }
  return null;
}

/** Audit cross-domain contradictions over nodes, edges, and optional stateful facts in pure TypeScript. */
export function evaluateGraphContradictions(
  nodes: ReadonlyArray<{
    readonly nodeId: string;
    readonly domain: NexusDomain;
    readonly title: string;
    readonly sourceTag: NexusSourceTag;
    readonly visibilityTier?: NexusVisibilityTier;
    readonly metadata: Readonly<Record<string, unknown>>;
  }>,
  edges: ReadonlyArray<{
    readonly edgeId: string;
    readonly predicate: NexusEdgePredicate;
    readonly fromNodeId: string;
    readonly toNodeId: string;
  }>,
  stateFacts: readonly NexusStateFact[] = [],
): NexusContradiction[] {
  const nodeMap = new Map(nodes.map(n => [n.nodeId, n]));
  const contradictions: NexusContradiction[] = [];

  // 1. Dead or absent speaker / entity bound into a shot or scene
  for (const e of edges) {
    if (
      e.predicate === 'BINDS_SPEAKER_ENTITY' ||
      e.predicate === 'ADAPTS_BEAT_TO_SHOT' ||
      e.predicate === 'depicts_entity'
    ) {
      const target = nodeMap.get(e.toNodeId);
      const source = nodeMap.get(e.fromNodeId);
      if (target && source) {
        const meta = target.metadata;
        const isDeadOrAbsent =
          meta.alive === false ||
          meta.status === 'dead' ||
          meta.presentInZone === false;
        if (isDeadOrAbsent) {
          contradictions.push({
            contradictionId: `contra-speaker-${e.edgeId}`,
            kind: 'dead_or_absent_speaker',
            severity: 'blocker',
            nodeIds: [source.nodeId, target.nodeId],
            edgeIds: [e.edgeId],
            explanation: `Node "${source.title}" (${source.nodeId}) binds entity "${target.title}" (${target.nodeId}), whose canon state is dead or absent from the active zone.`,
          });
        }
      }
    }
  }

  // 2. Marketing touchpoint promoting unreleased spoiler OR lacking required evidence backing
  const evidenceEdgesByFrom = new Map<string, number>();
  for (const e of edges) {
    if (e.predicate === 'BACKS_CLAIM_WITH_EVIDENCE' || e.predicate === 'claims_evidence') {
      evidenceEdgesByFrom.set(e.fromNodeId, (evidenceEdgesByFrom.get(e.fromNodeId) ?? 0) + 1);
    }
  }

  const canonMustNotEdgesByFrom = new Map<string, string[]>();
  for (const e of edges) {
    if (e.predicate === 'governed_by_canon' || e.predicate === 'GOVERNED_BY_CANON_RULE') {
      const ruleNode = nodeMap.get(e.toNodeId);
      if (ruleNode && String(ruleNode.metadata.polarity ?? '').includes('must_not')) {
        const list = canonMustNotEdgesByFrom.get(e.fromNodeId) ?? [];
        list.push(ruleNode.nodeId);
        canonMustNotEdgesByFrom.set(e.fromNodeId, list);
      }
    }
  }

  for (const e of edges) {
    if (e.predicate === 'PROMOTES_BEAT_IN_TOUCHPOINT') {
      const touchpoint = nodeMap.get(e.fromNodeId);
      const promoted = nodeMap.get(e.toNodeId);
      if (touchpoint && promoted) {
        const isRestrictedTarget =
          (promoted.sourceTag !== 'public' && promoted.sourceTag !== 'marketing:embargoed') ||
          promoted.visibilityTier === 'nda_confidential' ||
          promoted.visibilityTier === 'spoiler_author_only';

        if (isRestrictedTarget) {
          contradictions.push({
            contradictionId: `contra-spoiler-${e.edgeId}`,
            kind: 'spoiler_boundary_collision',
            severity: 'blocker',
            nodeIds: [touchpoint.nodeId, promoted.nodeId],
            edgeIds: [e.edgeId],
            explanation: `Marketing touchpoint "${touchpoint.title}" (${touchpoint.nodeId}) promotes spoiler/NDA-protected beat "${promoted.title}" (${promoted.visibilityTier ?? promoted.sourceTag}).`,
          });
        }

        const hasNoEvidence = (evidenceEdgesByFrom.get(touchpoint.nodeId) ?? 0) === 0;
        if (
          touchpoint.domain === 'marketing' &&
          touchpoint.metadata.requiresProof === true &&
          hasNoEvidence
        ) {
          contradictions.push({
            contradictionId: `contra-proof-${touchpoint.nodeId}`,
            kind: 'unbacked_marketing_claim',
            severity: 'warning',
            nodeIds: [touchpoint.nodeId],
            edgeIds: [e.edgeId],
            explanation: `Marketing touchpoint "${touchpoint.title}" (${touchpoint.nodeId}) sets requiresProof=true without any BACKS_CLAIM_WITH_EVIDENCE edge.`,
          });
        }

        // Chain 3: Unbacked Falsifiable Marketing Claim & NDA Collision (`UNBACKED_CLAIM_NDA_COLLISION`)
        const mustNotRules = canonMustNotEdgesByFrom.get(touchpoint.nodeId) ?? [];
        if (touchpoint.domain === 'marketing' && hasNoEvidence && isRestrictedTarget) {
          const involvedNodes = [
            touchpoint.nodeId,
            promoted.nodeId,
            ...mustNotRules,
          ];
          contradictions.push({
            contradictionId: `contra-nda-claim-${touchpoint.nodeId}`,
            kind: 'UNBACKED_CLAIM_NDA_COLLISION',
            severity: 'blocker',
            nodeIds: [...new Set(involvedNodes)],
            edgeIds: [e.edgeId],
            explanation: `Marketing claim "${touchpoint.title}" (${touchpoint.nodeId}) lacks a verified evidence lock${mustNotRules.length > 0 ? ` (violating ${mustNotRules.join(', ')})` : ''} while referencing NDA-sequestered IP in "${promoted.title}" (${promoted.nodeId}).`,
          });
        }
      }
    }
  }

  // 3. Zone continuity mismatch across direct CONTINUITY_DEPENDS_ON beats without transition gate
  const nodeZones = new Map<string, string>();
  for (const e of edges) {
    if (e.predicate === 'ANCHORS_BEAT_IN_ZONE') {
      nodeZones.set(e.fromNodeId, e.toNodeId);
    }
  }
  for (const e of edges) {
    if (e.predicate === 'CONTINUITY_DEPENDS_ON') {
      const zA = nodeZones.get(e.fromNodeId);
      const zB = nodeZones.get(e.toNodeId);
      const fromNode = nodeMap.get(e.fromNodeId);
      const toNode = nodeMap.get(e.toNodeId);
      if (
        zA &&
        zB &&
        zA !== zB &&
        fromNode &&
        toNode &&
        fromNode.domain === toNode.domain &&
        !fromNode.nodeId.includes(':note_') &&
        !toNode.nodeId.includes(':vfx_') &&
        fromNode.metadata.allowZoneJump !== true &&
        toNode.metadata.hasTransitionGate !== true
      ) {
        contradictions.push({
          contradictionId: `contra-zone-${e.edgeId}`,
          kind: 'zone_continuity_mismatch',
          severity: 'warning',
          nodeIds: [e.fromNodeId, e.toNodeId],
          edgeIds: [e.edgeId],
          explanation: `Continuity edge "${e.edgeId}" jumps directly from zone "${zA}" to "${zB}" without a transition gate.`,
        });
      }
    }
  }

  // 4. Stateful Cross-Domain Conflict Chains (`STATE_LIFECYCLE_DEADLOCK` & `PROP_STATE_CONFLICT`)
  if (stateFacts.length > 0) {
    const mutationsByKey = new Map<string, NexusStateFact[]>();
    const requirementsByKey = new Map<string, NexusStateFact[]>();
    for (const f of stateFacts) {
      if (f.op === 'mutates') {
        const list = mutationsByKey.get(f.stateKey) ?? [];
        list.push(f);
        mutationsByKey.set(f.stateKey, list);
      } else {
        const list = requirementsByKey.get(f.stateKey) ?? [];
        list.push(f);
        requirementsByKey.set(f.stateKey, list);
      }
    }

    // Chain 1: Character Lifecycle & Spatial Gate Deadlock
    const deadEntityMutations = new Map<string, NexusStateFact>();
    for (const f of stateFacts) {
      if (f.op !== 'mutates') continue;
      const slug = extractEntitySlugFromStateKey(f.stateKey);
      if (
        slug &&
        (f.stateValue === 'true' || f.stateValue === 'dead' || f.stateValue === 'executed')
      ) {
        deadEntityMutations.set(slug, f);
      }
    }

    for (const [slug, killFact] of deadEntityMutations) {
      // Find any scene/node requiring `entity:<slug> = alive` (or matching suffix e.g. `abbess_morwen` vs `morwen`)
      const aliveReqs: NexusStateFact[] = [];
      for (const [reqKey, reqList] of requirementsByKey) {
        if (!reqKey.startsWith('entity:')) continue;
        const reqSlug = reqKey.slice('entity:'.length);
        if (reqSlug === slug || reqSlug.endsWith(`_${slug}`) || slug.endsWith(`_${reqSlug}`)) {
          for (const r of reqList) {
            if (r.stateValue === 'alive') aliveReqs.push(r);
          }
        }
      }

      if (aliveReqs.length > 0) {
        // Also check if any zone anchored by those scenes requires a flag that is never unlocked!
        const deadlockedZones: string[] = [];
        const missingFlags: string[] = [];
        for (const ar of aliveReqs) {
          const zId = nodeZones.get(ar.nodeId);
          if (zId) {
            for (const [reqKey, reqList] of requirementsByKey) {
              if (!reqKey.startsWith('flag:')) continue;
              if (reqList.some(r => r.nodeId === zId)) {
                const satisfied = (mutationsByKey.get(reqKey) ?? []).some(
                  m => m.stateValue === 'true',
                );
                if (!satisfied) {
                  if (!deadlockedZones.includes(zId)) deadlockedZones.push(zId);
                  if (!missingFlags.includes(reqKey)) missingFlags.push(reqKey);
                }
              }
            }
          }
        }

        const chainNodes = [
          killFact.nodeId,
          ...deadlockedZones,
          ...aliveReqs.map(r => r.nodeId),
        ];
        contradictions.push({
          contradictionId: `contra-lifecycle-${slug}`,
          kind: 'STATE_LIFECYCLE_DEADLOCK',
          severity: 'blocker',
          nodeIds: [...new Set(chainNodes)],
          edgeIds: [],
          explanation: `Node "${killFact.nodeId}" mutates ${killFact.stateKey}=${killFact.stateValue}${missingFlags.length > 0 ? ` while omitting ${missingFlags.join(', ')}=true (deadlocking ${deadlockedZones.join(', ')})` : ''}, contradicting ${aliveReqs.map(r => r.nodeId).join(', ')} where "${slug}" is staged alive.`,
        });
      }
    }

    // Chain 2: Prop Continuity Fracture (`prop:<id>=destroyed` vs `prop:<id>=intact`)
    for (const [key, muts] of mutationsByKey) {
      if (!key.startsWith('prop:')) continue;
      const destroyMut = muts.find(
        m => m.stateValue === 'destroyed' || m.stateValue === 'shattered',
      );
      const restoreMut = muts.find(
        m => m.stateValue === 'intact' || m.stateValue === 'repaired',
      );
      if (destroyMut && !restoreMut) {
        const intactReqs = (requirementsByKey.get(key) ?? []).filter(
          r => r.stateValue === 'intact' && r.nodeId !== destroyMut.nodeId,
        );
        if (intactReqs.length > 0) {
          contradictions.push({
            contradictionId: `contra-prop-${key.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
            kind: 'PROP_STATE_CONFLICT',
            severity: 'blocker',
            nodeIds: [...new Set([destroyMut.nodeId, ...intactReqs.map(r => r.nodeId)])],
            edgeIds: [],
            explanation: `Node "${destroyMut.nodeId}" mutates ${key}=${destroyMut.stateValue} with no restoration beat, contradicting ${intactReqs.map(r => r.nodeId).join(', ')} requiring ${key}=intact.`,
          });
        }
      }
    }
  }

  return contradictions;
}

export async function ingestIntoNexus(params: {
  readonly sandbox: WorkspaceSandbox;
  readonly artifactPaths?: readonly string[];
  readonly nodes?: readonly NexusNodeInput[];
  readonly edges?: readonly NexusEdgeInput[];
  readonly stateFacts?: readonly NexusStateFact[];
  readonly subgraph?: InspectedSubgraphInput;
  readonly canonBundle?: TasteCanonBundle | null;
  readonly sourceDigest?: string;
  readonly dryRun?: boolean;
  readonly embedder?: NexusVectorEmbedder | null;
}): Promise<NexusIngestResult> {
  const wsDecomp =
    params.artifactPaths && params.artifactPaths.length > 0
      ? decomposeWorkspaceArtifacts(params.sandbox, params.artifactPaths)
      : {
          nodes: [],
          edges: [],
          stateFacts: [],
          artifactDigests: [] as NexusArtifactDigest[],
          merkleRootSha256: '',
        };

  const extracted = params.subgraph
    ? extractNexusGraphFromSubgraph(params.subgraph, params.canonBundle)
    : { nodes: [], edges: [] };

  const mergedNodeMap = new Map<string, NexusNodeInput>();
  const addMergedNode = (node: NexusNodeInput): void => {
    const existing = mergedNodeMap.get(node.nodeId);
    if (!existing) {
      mergedNodeMap.set(node.nodeId, node);
      return;
    }
    // Preserve richer World Forge / explicit nodes over synthetic zone stubs.
    if (SYNTHETIC_ZONE_STUBS.has(node) && !SYNTHETIC_ZONE_STUBS.has(existing)) {
      return;
    }
    mergedNodeMap.set(node.nodeId, node);
  };
  for (const n of wsDecomp.nodes) addMergedNode(n);
  for (const n of extracted.nodes) addMergedNode(n);
  for (const n of params.nodes ?? []) addMergedNode(n);

  const allNodes: NexusNodeInput[] = [...mergedNodeMap.values()];
  const allEdges: NexusEdgeInput[] = [
    ...wsDecomp.edges,
    ...extracted.edges,
    ...(params.edges ?? []),
  ];
  const allStateFacts: NexusStateFact[] = [
    ...wsDecomp.stateFacts,
    ...(params.stateFacts ?? []),
  ];

  const normalizedNodes = allNodes.map(n => {
    if (!(NEXUS_DOMAINS as readonly string[]).includes(n.domain)) {
      throw new Error(`Invalid Nexus domain "${String(n.domain)}" on node "${n.nodeId}".`);
    }
    const sourceTag = detectNodeSourceTag(n);
    const visibilityTier = detectNodeVisibilityTier(n, sourceTag);
    const bodyText = n.bodyText ?? '';
    const metadata = n.metadata ?? {};
    const metadataJson = JSON.stringify(metadata);
    const contentSha256 = createHash('sha256')
      .update(
        `${n.nodeId}|${n.domain}|${n.title}|${n.summary}|${bodyText}|${sourceTag}|${visibilityTier}|${metadataJson}`,
      )
      .digest('hex');
    return {
      nodeId: n.nodeId,
      domain: n.domain,
      projectId: n.projectId,
      entityKind: n.entityKind,
      title: n.title,
      summary: n.summary,
      bodyText,
      sourceTag,
      visibilityTier,
      metadata,
      metadataJson,
      contentSha256,
      isSyntheticZoneStub: SYNTHETIC_ZONE_STUBS.has(n),
    };
  });

  const rawNormalizedEdges = allEdges.map((e, idx) => {
    if (!(NEXUS_EDGE_PREDICATES as readonly string[]).includes(e.predicate)) {
      throw new Error(`Invalid Nexus edge predicate "${String(e.predicate)}".`);
    }
    return {
      edgeId: e.edgeId ?? `edge-${e.predicate}-${e.fromNodeId}-${e.toNodeId}-${idx + 1}`,
      predicate: e.predicate,
      fromNodeId: e.fromNodeId,
      toNodeId: e.toNodeId,
      weight: Number.isFinite(e.weight) ? Number(e.weight) : 1.0,
      metadataJson: JSON.stringify(e.metadata ?? {}),
    };
  });
  const dedupedEdgesMap = new Map<string, (typeof rawNormalizedEdges)[number]>();
  for (const e of rawNormalizedEdges) {
    dedupedEdgesMap.set(e.edgeId, e);
  }
  const normalizedEdges = [...dedupedEdgesMap.values()];

  const advisories: string[] = [];
  let embedderId = 'none';
  let vectors: readonly Float32Array[] | null = null;

  if (params.embedder && normalizedNodes.length > 0) {
    const texts = normalizedNodes.map(n =>
      `${n.title}\n${n.summary}\n${n.bodyText}`.slice(0, 2000),
    );
    const rawVecs = await params.embedder.embedBatch(texts).catch(() => null);
    if (rawVecs && rawVecs.length === normalizedNodes.length) {
      const normed: Float32Array[] = [];
      let allValid = true;
      for (const rv of rawVecs) {
        const nv = normalizeVector768(rv);
        if (!nv) {
          allValid = false;
          break;
        }
        normed.push(nv);
      }
      if (allValid) {
        vectors = normed;
        embedderId = params.embedder.embedderId;
      } else {
        advisories.push('EMBEDDER_DIMENSION_MISMATCH_SKIPPED');
      }
    } else {
      advisories.push('EMBEDDER_OFFLINE_LEXICAL_FALLBACK');
    }
  }

  const bundleSha256 = createHash('sha256')
    .update(
      JSON.stringify({
        nodes: normalizedNodes.map(n => [n.nodeId, n.contentSha256]),
        edges: normalizedEdges.map(e => [e.edgeId, e.predicate, e.fromNodeId, e.toNodeId]),
      }),
    )
    .digest('hex');

  const artifactDigests: NexusArtifactDigest[] =
    wsDecomp.artifactDigests.length > 0
      ? wsDecomp.artifactDigests
      : [{ posixPath: 'inline:bundle', contentSha256: bundleSha256 }];
  const merkleRootSha256 =
    wsDecomp.merkleRootSha256 || computeArtifactMerkleRoot(artifactDigests);

  const ingestedAt = new Date().toISOString();
  const sourceDigest =
    params.sourceDigest ??
    params.subgraph?.canonicalBoardDigest ??
    merkleRootSha256.slice(0, 16);

  const receipt: NexusReceipt = {
    receiptId: `rcpt-${merkleRootSha256.slice(0, 16)}`,
    ingestedAt,
    sourceDigest,
    bundleSha256,
    merkleRootSha256,
    artifactDigests,
    nodeCount: normalizedNodes.length,
    edgeCount: normalizedEdges.length,
    embedderId,
  };

  if (params.dryRun === true) {
    const contradictions = evaluateGraphContradictions(
      normalizedNodes.map(n => ({
        nodeId: n.nodeId,
        domain: n.domain,
        title: n.title,
        sourceTag: n.sourceTag,
        visibilityTier: n.visibilityTier,
        metadata: n.metadata,
      })),
      normalizedEdges,
      allStateFacts,
    );
    return {
      dryRun: true,
      receipt,
      ingestedNodes: normalizedNodes.length,
      ingestedEdges: normalizedEdges.length,
      embeddedVectors: vectors ? vectors.length : 0,
      dbSizeBytes: 0,
      contradictions,
      advisories,
    };
  }

  const { dbPath } = params.sandbox.resolveNexusDbPath('write');
  const db = openHardenedSqlite(dbPath, false);
  let contradictions: NexusContradiction[] = [];
  let persistedVectors = 0;
  try {
    db.exec('BEGIN IMMEDIATE;');
    try {
      const existsNodeStmt = db.prepare('SELECT 1 FROM nexus_nodes WHERE node_id = ?');
      const upsertNode = db.prepare(`
        INSERT INTO nexus_nodes (
          node_id, domain, project_id, entity_kind, title, summary, body_text,
          source_tag, visibility_tier, metadata_json, content_sha256, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(node_id) DO UPDATE SET
          domain = excluded.domain,
          project_id = excluded.project_id,
          entity_kind = excluded.entity_kind,
          title = excluded.title,
          summary = excluded.summary,
          body_text = excluded.body_text,
          source_tag = excluded.source_tag,
          visibility_tier = excluded.visibility_tier,
          metadata_json = excluded.metadata_json,
          content_sha256 = excluded.content_sha256,
          updated_at = excluded.updated_at
      `);
      const deleteFts = db.prepare('DELETE FROM nexus_nodes_fts WHERE node_id = ?');
      const insertFts = db.prepare(
        'INSERT INTO nexus_nodes_fts (node_id, title, summary, body_text) VALUES (?, ?, ?, ?)',
      );
      const upsertVec = db.prepare(`
        INSERT INTO nexus_vectors (node_id, embedder_id, dim, vector_f32)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(node_id, embedder_id) DO UPDATE SET
          dim = excluded.dim,
          vector_f32 = excluded.vector_f32
      `);

      normalizedNodes.forEach((n, idx) => {
        if (n.isSyntheticZoneStub && existsNodeStmt.get(n.nodeId)) {
          return;
        }
        upsertNode.run(
          n.nodeId,
          n.domain,
          n.projectId,
          n.entityKind,
          n.title,
          n.summary,
          n.bodyText,
          n.sourceTag,
          n.visibilityTier,
          n.metadataJson,
          n.contentSha256,
          ingestedAt,
        );
        deleteFts.run(n.nodeId);
        insertFts.run(n.nodeId, n.title, n.summary, n.bodyText);
        if (vectors && vectors[idx]) {
          upsertVec.run(
            n.nodeId,
            embedderId,
            NEXUS_VECTOR_DIM,
            vectorToUint8Blob(vectors[idx]),
          );
          persistedVectors += 1;
        }
      });

      const upsertEdge = db.prepare(`
        INSERT INTO nexus_edges (edge_id, predicate, from_node_id, to_node_id, weight, metadata_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(edge_id) DO UPDATE SET
          predicate = excluded.predicate,
          from_node_id = excluded.from_node_id,
          to_node_id = excluded.to_node_id,
          weight = excluded.weight,
          metadata_json = excluded.metadata_json,
          updated_at = excluded.updated_at
      `);
      for (const e of normalizedEdges) {
        upsertEdge.run(
          e.edgeId,
          e.predicate,
          e.fromNodeId,
          e.toNodeId,
          e.weight,
          e.metadataJson,
          ingestedAt,
        );
      }

      const upsertFact = db.prepare(`
        INSERT OR REPLACE INTO nexus_state_facts (fact_id, node_id, op, state_key, state_value)
        VALUES (?, ?, ?, ?, ?)
      `);
      allStateFacts.forEach((f, fIdx) => {
        const fid = `${f.nodeId}|${f.op}|${f.stateKey}|${f.stateValue}|${fIdx}`;
        upsertFact.run(fid, f.nodeId, f.op, f.stateKey, f.stateValue);
      });

      const insertReceipt = db.prepare(`
        INSERT OR REPLACE INTO nexus_receipts (
          receipt_id, ingested_at, source_digest, bundle_sha256,
          merkle_root_sha256, artifact_digests_json,
          node_count, edge_count, embedder_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertReceipt.run(
        receipt.receiptId,
        receipt.ingestedAt,
        receipt.sourceDigest,
        receipt.bundleSha256,
        receipt.merkleRootSha256,
        JSON.stringify(receipt.artifactDigests),
        receipt.nodeCount,
        receipt.edgeCount,
        receipt.embedderId,
      );

      db.exec('COMMIT;');
    } catch (txErr) {
      db.exec('ROLLBACK;');
      throw txErr;
    }

    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    db.exec('VACUUM;');
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');

    const allStoredNodes = (
      db
        .prepare(
          'SELECT node_id, domain, title, source_tag, visibility_tier, metadata_json FROM nexus_nodes',
        )
        .all() as Array<{
        node_id: string;
        domain: NexusDomain;
        title: string;
        source_tag: NexusSourceTag;
        visibility_tier: NexusVisibilityTier;
        metadata_json: string;
      }>
    ).map(r => ({
      nodeId: r.node_id,
      domain: r.domain,
      title: r.title,
      sourceTag: r.source_tag,
      visibilityTier: r.visibility_tier,
      metadata: safeParseMetadataJson(r.metadata_json),
    }));

    const allStoredEdges = (
      db
        .prepare('SELECT edge_id, predicate, from_node_id, to_node_id FROM nexus_edges')
        .all() as Array<{
        edge_id: string;
        predicate: NexusEdgePredicate;
        from_node_id: string;
        to_node_id: string;
      }>
    ).map(e => ({
      edgeId: e.edge_id,
      predicate: e.predicate,
      fromNodeId: e.from_node_id,
      toNodeId: e.to_node_id,
    }));

    const allStoredFacts = (
      db
        .prepare('SELECT node_id, op, state_key, state_value FROM nexus_state_facts')
        .all() as Array<{
        node_id: string;
        op: 'mutates' | 'requires';
        state_key: string;
        state_value: string;
      }>
    ).map(f => ({
      nodeId: f.node_id,
      op: f.op,
      stateKey: f.state_key,
      stateValue: f.state_value,
    }));

    contradictions = evaluateGraphContradictions(
      allStoredNodes,
      allStoredEdges,
      allStoredFacts,
    );
  } finally {
    db.close();
  }

  let dbSizeBytes = 0;
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${dbPath}${suffix}`;
    if (existsSync(p)) {
      dbSizeBytes += statSync(p).size;
    }
  }

  return {
    dryRun: false,
    receipt,
    ingestedNodes: normalizedNodes.length,
    ingestedEdges: normalizedEdges.length,
    embeddedVectors: persistedVectors,
    dbSizeBytes,
    contradictions,
    advisories,
  };
}

export async function queryNexus(params: {
  readonly sandbox: WorkspaceSandbox;
  readonly query: string;
  readonly personaId?: string | null;
  readonly domains?: readonly NexusDomain[];
  readonly excludeTags?: readonly ConfidentialTagKey[];
  readonly topK?: number;
  readonly embedder?: NexusVectorEmbedder | null;
  readonly applyOverlayDomainBoosts?: boolean;
}): Promise<NexusQueryResult> {
  const overlay = getPersonaNexusOverlay(params.personaId);
  const forbiddenSet = new Set<ConfidentialTagKey>([
    ...(overlay?.forbiddenSources ?? []),
    ...(params.excludeTags ?? []),
  ]);
  const appliedForbiddenSources = [...forbiddenSet];
  const allowedVisibilityTiers: readonly NexusVisibilityTier[] =
    overlay?.allowedVisibilityTiers ?? NEXUS_VISIBILITY_TIERS;
  const allowedTierSet = new Set<NexusVisibilityTier>(allowedVisibilityTiers);
  const topK = Math.max(1, Math.min(50, params.topK ?? 10));

  const { dbPath, exists } = params.sandbox.resolveNexusDbPath('read');
  if (!exists) {
    return {
      nexusInitialized: false,
      query: params.query,
      personaId: overlay?.personaId ?? params.personaId ?? null,
      appliedForbiddenSources,
      allowedVisibilityTiers,
      retrievalMode: 'empty',
      embedderId: 'none',
      advisories: ['NEXUS_DB_NOT_INITIALIZED'],
      hits: [],
      contradictions: [],
      latestReceipt: null,
    };
  }

  const db = openHardenedSqlite(dbPath, true);
  try {
    const advisories: string[] = [];
    const tierClause = ` AND n.visibility_tier IN (${allowedVisibilityTiers.map(() => '?').join(', ')})`;
    const forbiddenClause =
      appliedForbiddenSources.length > 0
        ? ` AND n.source_tag NOT IN (${appliedForbiddenSources.map(() => '?').join(', ')})`
        : '';
    const domainFilter =
      params.domains && params.domains.length > 0
        ? ` AND n.domain IN (${params.domains.map(() => '?').join(', ')})`
        : '';
    const filterArgs: string[] = [
      ...allowedVisibilityTiers,
      ...appliedForbiddenSources,
      ...(params.domains ?? []),
    ];

    // 1. Lexical FTS5 BM25 leg (SQL WHERE pre-filtered by visibility_tier & forbiddenSources!)
    const lexicalRankByNode = new Map<string, number>();
    const ftsQuery = buildSafeFts5MatchQuery(params.query);
    if (ftsQuery) {
      const ftsRows = db
        .prepare(
          `
          SELECT n.node_id, n.metadata_json
          FROM nexus_nodes_fts f
          JOIN nexus_nodes n ON n.node_id = f.node_id
          WHERE nexus_nodes_fts MATCH ?${tierClause}${forbiddenClause}${domainFilter}
          ORDER BY bm25(nexus_nodes_fts) ASC, n.node_id ASC
          LIMIT 100
        `,
        )
        .all(ftsQuery, ...filterArgs) as Array<{
        node_id: string;
        metadata_json: string;
      }>;

      let rank = 1;
      for (const row of ftsRows) {
        if (metadataHasForbiddenKey(row.metadata_json, forbiddenSet, allowedTierSet)) {
          continue;
        }
        lexicalRankByNode.set(row.node_id, rank++);
      }
    }

    const permittedNodes = (
      db
        .prepare(
          `
          SELECT n.node_id, n.domain, n.project_id, n.entity_kind, n.title, n.summary,
                 n.body_text, n.source_tag, n.visibility_tier, n.metadata_json
          FROM nexus_nodes n
          WHERE 1 = 1${tierClause}${forbiddenClause}${domainFilter}
          ORDER BY n.node_id ASC
        `,
        )
        .all(...filterArgs) as Array<{
        node_id: string;
        domain: NexusDomain;
        project_id: string;
        entity_kind: string;
        title: string;
        summary: string;
        body_text: string;
        source_tag: NexusSourceTag;
        visibility_tier: NexusVisibilityTier;
        metadata_json: string;
      }>
    ).filter(r => !metadataHasForbiddenKey(r.metadata_json, forbiddenSet, allowedTierSet));

    if (lexicalRankByNode.size === 0 && params.query.trim().length > 0) {
      const needle = params.query.trim().toLowerCase();
      let rank = 1;
      for (const r of permittedNodes) {
        if (
          `${r.title} ${r.summary} ${r.body_text}`.toLowerCase().includes(needle)
        ) {
          lexicalRankByNode.set(r.node_id, rank++);
        }
      }
    } else if (params.query.trim().length === 0) {
      permittedNodes.slice(0, topK).forEach((r, idx) => {
        lexicalRankByNode.set(r.node_id, idx + 1);
      });
    }

    // 2. Semantic 768-dim L2-normalized vector leg (SQL pre-filtered + isolated by embedder_id!)
    let embedderId = 'none';
    const semanticRankByNode = new Map<string, { rank: number; cosine: number }>();

    if (params.embedder && params.query.trim().length > 0) {
      const qVecRaw = await params.embedder
        .embedBatch([params.query.slice(0, 2000)])
        .catch(() => null);
      const qVec = qVecRaw && qVecRaw[0] ? normalizeVector768(qVecRaw[0]) : null;
      if (qVec) {
        embedderId = params.embedder.embedderId;
        const vecRows = db
          .prepare(
            `
            SELECT v.node_id, v.vector_f32, n.metadata_json
            FROM nexus_vectors v
            JOIN nexus_nodes n ON n.node_id = v.node_id
            WHERE v.embedder_id = ? AND v.dim = ?${tierClause}${forbiddenClause}${domainFilter}
          `,
          )
          .all(embedderId, NEXUS_VECTOR_DIM, ...filterArgs) as Array<{
          node_id: string;
          vector_f32: Uint8Array;
          metadata_json: string;
        }>;

        if (vecRows.length === 0) {
          advisories.push('EMBEDDER_ID_NO_MATCHING_VECTORS_LEXICAL_FALLBACK');
        } else {
          const scored: Array<{ nodeId: string; cosine: number }> = [];
          for (const vr of vecRows) {
            if (metadataHasForbiddenKey(vr.metadata_json, forbiddenSet, allowedTierSet)) {
              continue;
            }
            const vec = blobToVector768(vr.vector_f32);
            if (!vec) continue;
            scored.push({
              nodeId: vr.node_id,
              cosine: cosineDotNormalized768(qVec, vec),
            });
          }
          scored.sort((a, b) =>
            Math.abs(b.cosine - a.cosine) > 1e-12
              ? b.cosine - a.cosine
              : compareUtf8Bytewise(a.nodeId, b.nodeId),
          );
          scored.slice(0, 100).forEach((item, idx) => {
            semanticRankByNode.set(item.nodeId, {
              rank: idx + 1,
              cosine: Number(item.cosine.toFixed(6)),
            });
          });
        }
      } else {
        advisories.push('EMBEDDER_OFFLINE_LEXICAL_FALLBACK');
      }
    } else {
      advisories.push('EMBEDDER_OFFLINE_LEXICAL_FALLBACK');
    }

    // 3. Symmetric Reciprocal Rank Fusion (RRF, k = 60, 12-decimal precision, bytewise UTF-8 tie-break)
    const permittedMap = new Map(permittedNodes.map(n => [n.node_id, n]));
    const candidateIds = new Set<string>([
      ...lexicalRankByNode.keys(),
      ...semanticRankByNode.keys(),
    ]);

    const allEdges = (
      db
        .prepare('SELECT edge_id, predicate, from_node_id, to_node_id FROM nexus_edges')
        .all() as Array<{
        edge_id: string;
        predicate: NexusEdgePredicate;
        from_node_id: string;
        to_node_id: string;
      }>
    ).filter(e => permittedMap.has(e.from_node_id) && permittedMap.has(e.to_node_id));

    const hasStateTable = Boolean(
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='nexus_state_facts'",
        )
        .get(),
    );
    const permittedFacts: NexusStateFact[] = hasStateTable
      ? (
          db
            .prepare('SELECT node_id, op, state_key, state_value FROM nexus_state_facts')
            .all() as Array<{
            node_id: string;
            op: 'mutates' | 'requires';
            state_key: string;
            state_value: string;
          }>
        )
          .filter(f => permittedMap.has(f.node_id))
          .map(f => ({
            nodeId: f.node_id,
            op: f.op,
            stateKey: f.state_key,
            stateValue: f.state_value,
          }))
      : [];

    const rankedCandidates: Array<{
      readonly nodeId: string;
      readonly rawRrfScore: number;
      readonly hit: NexusQueryHit;
    }> = [];

    for (const id of candidateIds) {
      const node = permittedMap.get(id);
      if (!node) continue;
      const lexRank = lexicalRankByNode.get(id) ?? null;
      const sem = semanticRankByNode.get(id) ?? null;
      const mult =
        params.applyOverlayDomainBoosts && overlay
          ? (overlay.domainBoosts[node.domain] ?? 1.0)
          : 1.0;
      const rawRrfScore = computeSymmetricRrfScore(lexRank, sem?.rank ?? null, mult, 0, RRF_K);
      const rrfScore = roundRrfScore12(rawRrfScore);

      const connectedEdges = allEdges
        .filter(e => e.from_node_id === id || e.to_node_id === id)
        .map(e => ({
          edgeId: e.edge_id,
          predicate: e.predicate,
          fromNodeId: e.from_node_id,
          toNodeId: e.to_node_id,
        }));

      rankedCandidates.push({
        nodeId: node.node_id,
        rawRrfScore,
        hit: {
          nodeId: node.node_id,
          domain: node.domain,
          projectId: node.project_id,
          entityKind: node.entity_kind,
          title: node.title,
          summary: node.summary,
          sourceTag: node.source_tag,
          visibilityTier: node.visibility_tier,
          rrfScore,
          lexicalRank: lexRank,
          semanticRank: sem?.rank ?? null,
          cosineSimilarity: sem?.cosine ?? null,
          connectedEdges,
        },
      });
    }

    rankedCandidates.sort(compareRrfCandidates);
    const hits = rankedCandidates.slice(0, topK).map(c => c.hit);

    const contradictions = evaluateGraphContradictions(
      permittedNodes.map(n => ({
        nodeId: n.node_id,
        domain: n.domain,
        title: n.title,
        sourceTag: n.source_tag,
        visibilityTier: n.visibility_tier,
        metadata: safeParseMetadataJson(n.metadata_json),
      })),
      allEdges.map(e => ({
        edgeId: e.edge_id,
        predicate: e.predicate,
        fromNodeId: e.from_node_id,
        toNodeId: e.to_node_id,
      })),
      permittedFacts,
    );

    const latestRow = db
      .prepare(
        `
        SELECT receipt_id, ingested_at, source_digest, bundle_sha256,
               merkle_root_sha256, artifact_digests_json,
               node_count, edge_count, embedder_id
        FROM nexus_receipts
        ORDER BY ingested_at DESC
        LIMIT 1
      `,
      )
      .get() as
      | {
          receipt_id: string;
          ingested_at: string;
          source_digest: string;
          bundle_sha256: string;
          merkle_root_sha256: string;
          artifact_digests_json: string;
          node_count: number;
          edge_count: number;
          embedder_id: string;
        }
      | undefined;

    let parsedDigests: NexusArtifactDigest[] = [];
    if (latestRow?.artifact_digests_json) {
      try {
        parsedDigests = JSON.parse(
          latestRow.artifact_digests_json,
        ) as NexusArtifactDigest[];
      } catch {
        parsedDigests = [];
      }
    }

    const latestReceipt: NexusReceipt | null = latestRow
      ? {
          receiptId: latestRow.receipt_id,
          ingestedAt: latestRow.ingested_at,
          sourceDigest: latestRow.source_digest,
          bundleSha256: latestRow.bundle_sha256,
          merkleRootSha256:
            latestRow.merkle_root_sha256 || latestRow.bundle_sha256,
          artifactDigests: parsedDigests,
          nodeCount: latestRow.node_count,
          edgeCount: latestRow.edge_count,
          embedderId: latestRow.embedder_id,
        }
      : null;

    return {
      nexusInitialized: true,
      query: params.query,
      personaId: overlay?.personaId ?? params.personaId ?? null,
      appliedForbiddenSources,
      allowedVisibilityTiers,
      retrievalMode: semanticRankByNode.size > 0 ? 'hybrid-rrf' : 'lexical-fallback',
      embedderId,
      advisories,
      hits,
      contradictions,
      latestReceipt,
    };
  } finally {
    db.close();
  }
}
