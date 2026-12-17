// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/store.ts ──────────────────────
//
// Cross-Domain Dramaturg Nexus Store (`node:sqlite` + Pure-TS `Float32Array` RRF):
//   - Zero native C++ addons (`node:sqlite` built into Node >= 22.13.0)
//   - Hardened SQLite pragmas (`trusted_schema = OFF`, `foreign_keys = ON`, WAL)
//   - FTS5 `unicode61` lexical index + 768-dim L2-normalized `Float32Array`
//     cosine scan isolated strictly by `embedder_id`
//   - Reciprocal Rank Fusion (RRF, k = 60) weighted by `PersonaNexusOverlay`
//   - SQL `WHERE` + post-parse `forbiddenSources` spoiler seawall
//   - SHA-256 `NexusReceipt` provenance ledger & cross-domain contradiction audit
//
// ─────────────────────────────────────────────────────────────────────────────

import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { InspectedSubgraphInput } from '../contracts/boundary.js';
import type { TasteCanonBundle } from '../integrations/tasteEngine.js';
import {
  CONFIDENTIAL_TAG_KEYS,
  NEXUS_DOMAINS,
  NEXUS_EDGE_PREDICATES,
  type ConfidentialTagKey,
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
} from './contracts.js';
import { getPersonaNexusOverlay } from './overlays.js';
import { WorkspaceSandbox } from './sandbox.js';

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

function detectNodeSourceTag(node: NexusNodeInput): NexusSourceTag {
  if (
    node.sourceTag &&
    (node.sourceTag === 'public' ||
      (CONFIDENTIAL_TAG_KEYS as readonly string[]).includes(node.sourceTag))
  ) {
    return node.sourceTag;
  }
  const meta = node.metadata ?? {};
  for (const key of CONFIDENTIAL_TAG_KEYS) {
    if (Boolean(meta[key])) return key;
    if (meta.confidentiality === key || meta.sourceTag === key) return key;
  }
  return 'public';
}

function metadataHasForbiddenKey(
  metadataJson: string,
  forbiddenSet: ReadonlySet<ConfidentialTagKey>,
): boolean {
  if (forbiddenSet.size === 0) return false;
  try {
    const parsed = JSON.parse(metadataJson) as Record<string, unknown>;
    for (const key of forbiddenSet) {
      if (Boolean(parsed[key]) || parsed.confidentiality === key || parsed.sourceTag === key) {
        return true;
      }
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

CREATE TABLE IF NOT EXISTS nexus_receipts (
  receipt_id TEXT PRIMARY KEY,
  ingested_at TEXT NOT NULL,
  source_digest TEXT NOT NULL,
  bundle_sha256 TEXT NOT NULL,
  node_count INTEGER NOT NULL,
  edge_count INTEGER NOT NULL,
  embedder_id TEXT NOT NULL
);
`;

function openHardenedSqlite(dbPath: string, readOnly: boolean): DatabaseSync {
  const db = new DatabaseSync(dbPath, { readOnly });
  db.exec('PRAGMA trusted_schema = OFF;');
  db.exec('PRAGMA foreign_keys = ON;');
  if (!readOnly) {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
    db.exec(SCHEMA_DDL);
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
    let sourceTag: NexusSourceTag = 'public';
    for (const k of CONFIDENTIAL_TAG_KEYS) {
      if (Boolean(content[k])) {
        sourceTag = k;
        break;
      }
    }
    const nodeId = `${subgraph.domainId}:${subgraph.projectId}:${f.id}`;
    nodes.push({
      nodeId,
      domain: subgraph.domainId,
      projectId: subgraph.projectId,
      entityKind: f.type,
      title: f.title,
      summary: f.summary,
      bodyText: JSON.stringify(content),
      sourceTag,
      metadata: {
        frameId: f.id,
        ...content,
      },
    });

    if (typeof content.zoneId === 'string' && content.zoneId.trim().length > 0) {
      const zoneNodeId = `world-forge:${subgraph.projectId}:zone:${content.zoneId.trim()}`;
      if (!nodes.some(n => n.nodeId === zoneNodeId)) {
        nodes.push({
          nodeId: zoneNodeId,
          domain: 'world-forge',
          projectId: subgraph.projectId,
          entityKind: 'zone',
          title: `Zone ${content.zoneId.trim()}`,
          summary: `Spatial World Forge zone ${content.zoneId.trim()}.`,
          sourceTag: 'public',
          metadata: { zoneId: content.zoneId.trim() },
        });
      }
      edges.push({
        edgeId: `edge-zone-${f.id}-${content.zoneId.trim()}`,
        predicate: 'ANCHORS_BEAT_IN_ZONE',
        fromNodeId: nodeId,
        toNodeId: zoneNodeId,
      });
    }
  }

  for (const c of subgraph.connections) {
    edges.push({
      edgeId: `${subgraph.domainId}:${subgraph.projectId}:conn:${c.id}`,
      predicate: 'CONTINUITY_DEPENDS_ON',
      fromNodeId: `${subgraph.domainId}:${subgraph.projectId}:${c.fromFrameId}`,
      toNodeId: `${subgraph.domainId}:${subgraph.projectId}:${c.toFrameId}`,
      metadata: { connectionType: c.type, label: c.label ?? '' },
    });
  }

  if (canonBundle) {
    for (const rule of canonBundle.rules) {
      const ruleNodeId = `canon:${canonBundle.canonId}:${rule.ruleId}`;
      nodes.push({
        nodeId: ruleNodeId,
        domain: 'canon',
        projectId: subgraph.projectId,
        entityKind: `canon_rule_${rule.polarity}`,
        title: `${rule.ruleId} (${rule.dimension})`,
        summary: rule.statement,
        bodyText: rule.statement,
        sourceTag: 'public',
        metadata: {
          canonId: canonBundle.canonId,
          dimension: rule.dimension,
          polarity: rule.polarity,
        },
      });
      for (const entry of subgraph.frames) {
        edges.push({
          edgeId: `edge-canon-${rule.ruleId}-${entry.frame.id}`,
          predicate: 'GOVERNED_BY_CANON_RULE',
          fromNodeId: `${subgraph.domainId}:${subgraph.projectId}:${entry.frame.id}`,
          toNodeId: ruleNodeId,
        });
      }
    }
  }

  return { nodes, edges };
}

/** Audit cross-domain contradictions over a set of nodes and edges in pure TypeScript. */
export function evaluateGraphContradictions(
  nodes: ReadonlyArray<{
    readonly nodeId: string;
    readonly domain: NexusDomain;
    readonly title: string;
    readonly sourceTag: NexusSourceTag;
    readonly metadata: Readonly<Record<string, unknown>>;
  }>,
  edges: ReadonlyArray<{
    readonly edgeId: string;
    readonly predicate: NexusEdgePredicate;
    readonly fromNodeId: string;
    readonly toNodeId: string;
  }>,
): NexusContradiction[] {
  const nodeMap = new Map(nodes.map(n => [n.nodeId, n]));
  const contradictions: NexusContradiction[] = [];

  // 1. Dead or absent speaker / entity bound into a shot or scene
  for (const e of edges) {
    if (e.predicate === 'BINDS_SPEAKER_ENTITY' || e.predicate === 'ADAPTS_BEAT_TO_SHOT') {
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
    if (e.predicate === 'BACKS_CLAIM_WITH_EVIDENCE') {
      evidenceEdgesByFrom.set(e.fromNodeId, (evidenceEdgesByFrom.get(e.fromNodeId) ?? 0) + 1);
    }
  }

  for (const e of edges) {
    if (e.predicate === 'PROMOTES_BEAT_IN_TOUCHPOINT') {
      const touchpoint = nodeMap.get(e.fromNodeId);
      const promoted = nodeMap.get(e.toNodeId);
      if (touchpoint && promoted) {
        if (
          promoted.sourceTag !== 'public' &&
          promoted.sourceTag !== 'marketing:embargoed'
        ) {
          contradictions.push({
            contradictionId: `contra-spoiler-${e.edgeId}`,
            kind: 'spoiler_boundary_collision',
            severity: 'blocker',
            nodeIds: [touchpoint.nodeId, promoted.nodeId],
            edgeIds: [e.edgeId],
            explanation: `Marketing touchpoint "${touchpoint.title}" (${touchpoint.nodeId}) promotes spoiler-protected beat "${promoted.title}" (${promoted.sourceTag}).`,
          });
        }
        if (
          touchpoint.domain === 'marketing' &&
          touchpoint.metadata.requiresProof === true &&
          (evidenceEdgesByFrom.get(touchpoint.nodeId) ?? 0) === 0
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

  return contradictions;
}

export async function ingestIntoNexus(params: {
  readonly sandbox: WorkspaceSandbox;
  readonly nodes?: readonly NexusNodeInput[];
  readonly edges?: readonly NexusEdgeInput[];
  readonly subgraph?: InspectedSubgraphInput;
  readonly canonBundle?: TasteCanonBundle | null;
  readonly sourceDigest?: string;
  readonly dryRun?: boolean;
  readonly embedder?: NexusVectorEmbedder | null;
}): Promise<NexusIngestResult> {
  const extracted = params.subgraph
    ? extractNexusGraphFromSubgraph(params.subgraph, params.canonBundle)
    : { nodes: [], edges: [] };

  const allNodes: NexusNodeInput[] = [...extracted.nodes, ...(params.nodes ?? [])];
  const allEdges: NexusEdgeInput[] = [...extracted.edges, ...(params.edges ?? [])];

  // Validate domains and predicates eagerly
  const normalizedNodes = allNodes.map(n => {
    if (!(NEXUS_DOMAINS as readonly string[]).includes(n.domain)) {
      throw new Error(`Invalid Nexus domain "${String(n.domain)}" on node "${n.nodeId}".`);
    }
    const sourceTag = detectNodeSourceTag(n);
    const bodyText = n.bodyText ?? '';
    const metadata = n.metadata ?? {};
    const metadataJson = JSON.stringify(metadata);
    const contentSha256 = createHash('sha256')
      .update(`${n.nodeId}|${n.domain}|${n.title}|${n.summary}|${bodyText}|${sourceTag}|${metadataJson}`)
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
      metadata,
      metadataJson,
      contentSha256,
    };
  });

  const normalizedEdges = allEdges.map((e, idx) => {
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

  const advisories: string[] = [];
  let embedderId = 'none';
  let vectors: readonly Float32Array[] | null = null;

  if (params.embedder && normalizedNodes.length > 0) {
    const texts = normalizedNodes.map(n => `${n.title}\n${n.summary}\n${n.bodyText}`.slice(0, 2000));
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

  const ingestedAt = new Date().toISOString();
  const sourceDigest =
    params.sourceDigest ??
    params.subgraph?.canonicalBoardDigest ??
    bundleSha256.slice(0, 16);

  const receipt: NexusReceipt = {
    receiptId: `rcpt-${bundleSha256.slice(0, 16)}`,
    ingestedAt,
    sourceDigest,
    bundleSha256,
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
        metadata: n.metadata,
      })),
      normalizedEdges,
    );
    return {
      dryRun: true,
      receipt,
      ingestedNodes: normalizedNodes.length,
      ingestedEdges: normalizedEdges.length,
      embeddedVectors: vectors ? vectors.length : 0,
      contradictions,
      advisories,
    };
  }

  const { dbPath } = params.sandbox.resolveNexusDbPath('write');
  const db = openHardenedSqlite(dbPath, false);
  try {
    db.exec('BEGIN IMMEDIATE;');
    try {
      const upsertNode = db.prepare(`
        INSERT INTO nexus_nodes (
          node_id, domain, project_id, entity_kind, title, summary, body_text,
          source_tag, metadata_json, content_sha256, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(node_id) DO UPDATE SET
          domain = excluded.domain,
          project_id = excluded.project_id,
          entity_kind = excluded.entity_kind,
          title = excluded.title,
          summary = excluded.summary,
          body_text = excluded.body_text,
          source_tag = excluded.source_tag,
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
        upsertNode.run(
          n.nodeId,
          n.domain,
          n.projectId,
          n.entityKind,
          n.title,
          n.summary,
          n.bodyText,
          n.sourceTag,
          n.metadataJson,
          n.contentSha256,
          ingestedAt,
        );
        deleteFts.run(n.nodeId);
        insertFts.run(n.nodeId, n.title, n.summary, n.bodyText);
        if (vectors && vectors[idx]) {
          upsertVec.run(n.nodeId, embedderId, NEXUS_VECTOR_DIM, vectorToUint8Blob(vectors[idx]));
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

      const insertReceipt = db.prepare(`
        INSERT OR REPLACE INTO nexus_receipts (
          receipt_id, ingested_at, source_digest, bundle_sha256, node_count, edge_count, embedder_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertReceipt.run(
        receipt.receiptId,
        receipt.ingestedAt,
        receipt.sourceDigest,
        receipt.bundleSha256,
        receipt.nodeCount,
        receipt.edgeCount,
        receipt.embedderId,
      );

      db.exec('COMMIT;');
    } catch (txErr) {
      db.exec('ROLLBACK;');
      throw txErr;
    }

    const allStoredNodes = (
      db
        .prepare(
          'SELECT node_id, domain, title, source_tag, metadata_json FROM nexus_nodes',
        )
        .all() as Array<{
        node_id: string;
        domain: NexusDomain;
        title: string;
        source_tag: NexusSourceTag;
        metadata_json: string;
      }>
    ).map(r => ({
      nodeId: r.node_id,
      domain: r.domain,
      title: r.title,
      sourceTag: r.source_tag,
      metadata: JSON.parse(r.metadata_json) as Record<string, unknown>,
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

    const contradictions = evaluateGraphContradictions(allStoredNodes, allStoredEdges);

    return {
      dryRun: false,
      receipt,
      ingestedNodes: normalizedNodes.length,
      ingestedEdges: normalizedEdges.length,
      embeddedVectors: vectors ? vectors.length : 0,
      contradictions,
      advisories,
    };
  } finally {
    db.close();
  }
}

export async function queryNexus(params: {
  readonly sandbox: WorkspaceSandbox;
  readonly query: string;
  readonly personaId?: string | null;
  readonly domains?: readonly NexusDomain[];
  readonly excludeTags?: readonly ConfidentialTagKey[];
  readonly topK?: number;
  readonly embedder?: NexusVectorEmbedder | null;
}): Promise<NexusQueryResult> {
  const overlay = getPersonaNexusOverlay(params.personaId);
  const forbiddenSet = new Set<ConfidentialTagKey>([
    ...(overlay?.forbiddenSources ?? []),
    ...(params.excludeTags ?? []),
  ]);
  const appliedForbiddenSources = [...forbiddenSet];
  const topK = Math.max(1, Math.min(50, params.topK ?? 10));

  const { dbPath, exists } = params.sandbox.resolveNexusDbPath('read');
  if (!exists) {
    return {
      nexusInitialized: false,
      query: params.query,
      personaId: overlay?.personaId ?? params.personaId ?? null,
      appliedForbiddenSources,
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
    const forbiddenClause =
      appliedForbiddenSources.length > 0
        ? ` AND n.source_tag NOT IN (${appliedForbiddenSources.map(() => '?').join(', ')})`
        : '';
    const domainFilter =
      params.domains && params.domains.length > 0
        ? ` AND n.domain IN (${params.domains.map(() => '?').join(', ')})`
        : '';
    const filterArgs: string[] = [
      ...appliedForbiddenSources,
      ...(params.domains ?? []),
    ];

    // 1. Lexical FTS5 BM25 leg (SQL WHERE pre-filtered by forbiddenSources!)
    const lexicalRankByNode = new Map<string, number>();
    const ftsQuery = buildSafeFts5MatchQuery(params.query);
    if (ftsQuery) {
      const ftsRows = db
        .prepare(
          `
          SELECT n.node_id, n.metadata_json
          FROM nexus_nodes_fts f
          JOIN nexus_nodes n ON n.node_id = f.node_id
          WHERE nexus_nodes_fts MATCH ?${forbiddenClause}${domainFilter}
          ORDER BY bm25(nexus_nodes_fts) ASC
          LIMIT 100
        `,
        )
        .all(ftsQuery, ...filterArgs) as Array<{ node_id: string; metadata_json: string }>;

      let rank = 1;
      for (const row of ftsRows) {
        if (metadataHasForbiddenKey(row.metadata_json, forbiddenSet)) continue;
        lexicalRankByNode.set(row.node_id, rank++);
      }
    }

    // Fallback scan over permitted rows if query is empty or FTS had no token hits
    const permittedNodes = (
      db
        .prepare(
          `
          SELECT n.node_id, n.domain, n.project_id, n.entity_kind, n.title, n.summary,
                 n.body_text, n.source_tag, n.metadata_json
          FROM nexus_nodes n
          WHERE 1 = 1${forbiddenClause}${domainFilter}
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
        metadata_json: string;
      }>
    ).filter(r => !metadataHasForbiddenKey(r.metadata_json, forbiddenSet));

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

    // 2. Semantic 768-dim L2-normalized vector leg (strictly isolated by embedder_id!)
    let embedderId = 'none';
    const semanticRankByNode = new Map<string, { rank: number; cosine: number }>();

    if (params.embedder && params.query.trim().length > 0) {
      const qVecRaw = await params.embedder.embedBatch([params.query.slice(0, 2000)]).catch(() => null);
      const qVec = qVecRaw && qVecRaw[0] ? normalizeVector768(qVecRaw[0]) : null;
      if (qVec) {
        embedderId = params.embedder.embedderId;
        const vecRows = db
          .prepare(
            `
            SELECT v.node_id, v.vector_f32, n.metadata_json
            FROM nexus_vectors v
            JOIN nexus_nodes n ON n.node_id = v.node_id
            WHERE v.embedder_id = ? AND v.dim = ?${forbiddenClause}${domainFilter}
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
            if (metadataHasForbiddenKey(vr.metadata_json, forbiddenSet)) continue;
            const vec = blobToVector768(vr.vector_f32);
            if (!vec) continue;
            scored.push({
              nodeId: vr.node_id,
              cosine: cosineDotNormalized768(qVec, vec),
            });
          }
          scored.sort((a, b) => b.cosine - a.cosine);
          scored.slice(0, 100).forEach((item, idx) => {
            semanticRankByNode.set(item.nodeId, {
              rank: idx + 1,
              cosine: Number(item.cosine.toFixed(4)),
            });
          });
        }
      } else {
        advisories.push('EMBEDDER_OFFLINE_LEXICAL_FALLBACK');
      }
    } else {
      advisories.push('EMBEDDER_OFFLINE_LEXICAL_FALLBACK');
    }

    // 3. Reciprocal Rank Fusion (RRF, k = 60) + PersonaNexusOverlay domain boost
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
    )
      // Never traverse or surface edges touching forbidden nodes!
      .filter(e => permittedMap.has(e.from_node_id) && permittedMap.has(e.to_node_id));

    const hits: NexusQueryHit[] = [];
    for (const id of candidateIds) {
      const node = permittedMap.get(id);
      if (!node) continue;
      const lexRank = lexicalRankByNode.get(id) ?? null;
      const sem = semanticRankByNode.get(id) ?? null;
      const lexTerm = lexRank !== null ? 1 / (RRF_K + lexRank) : 0;
      const semTerm = sem !== null ? 1 / (RRF_K + sem.rank) : 0;
      const boost = overlay ? (overlay.domainBoosts[node.domain] ?? 1.0) : 1.0;
      const rrfScore = Number(((lexTerm + semTerm) * boost).toFixed(6));

      const connectedEdges = allEdges
        .filter(e => e.from_node_id === id || e.to_node_id === id)
        .map(e => ({
          edgeId: e.edge_id,
          predicate: e.predicate,
          fromNodeId: e.from_node_id,
          toNodeId: e.to_node_id,
        }));

      hits.push({
        nodeId: node.node_id,
        domain: node.domain,
        projectId: node.project_id,
        entityKind: node.entity_kind,
        title: node.title,
        summary: node.summary,
        sourceTag: node.source_tag,
        rrfScore,
        lexicalRank: lexRank,
        semanticRank: sem?.rank ?? null,
        cosineSimilarity: sem?.cosine ?? null,
        connectedEdges,
      });
    }

    hits.sort((a, b) => b.rrfScore - a.rrfScore || a.nodeId.localeCompare(b.nodeId));

    const contradictions = evaluateGraphContradictions(
      permittedNodes.map(n => ({
        nodeId: n.node_id,
        domain: n.domain,
        title: n.title,
        sourceTag: n.source_tag,
        metadata: JSON.parse(n.metadata_json) as Record<string, unknown>,
      })),
      allEdges.map(e => ({
        edgeId: e.edge_id,
        predicate: e.predicate,
        fromNodeId: e.from_node_id,
        toNodeId: e.to_node_id,
      })),
    );

    const latestRow = db
      .prepare(
        `
        SELECT receipt_id, ingested_at, source_digest, bundle_sha256, node_count, edge_count, embedder_id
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
          node_count: number;
          edge_count: number;
          embedder_id: string;
        }
      | undefined;

    const latestReceipt: NexusReceipt | null = latestRow
      ? {
          receiptId: latestRow.receipt_id,
          ingestedAt: latestRow.ingested_at,
          sourceDigest: latestRow.source_digest,
          bundleSha256: latestRow.bundle_sha256,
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
      retrievalMode: semanticRankByNode.size > 0 ? 'hybrid-rrf' : 'lexical-fallback',
      embedderId,
      advisories,
      hits: hits.slice(0, topK),
      contradictions,
      latestReceipt,
    };
  } finally {
    db.close();
  }
}
