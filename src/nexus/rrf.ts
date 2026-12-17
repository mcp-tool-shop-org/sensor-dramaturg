// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/rrf.ts ────────────────────────
//
// Exact IEEE-754 Symmetric Reciprocal Rank Fusion (RRF, k = 60), Bytewise
// UTF-8 Tie-Breaking, Canonical Sorted-Key JSON Hashing, and Domain-Separated
// Binary Merkle Receipts (`merkleRootSha256`).
//
// ─────────────────────────────────────────────────────────────────────────────

import { createHash } from 'node:crypto';

export const RRF_DEFAULT_K = 60;
export const RRF_EPSILON = 1e-12;

/** Deterministic locale-independent UTF-8 bytewise comparison. */
export function compareUtf8Bytewise(a: string, b: string): number {
  if (a === b) return 0;
  return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

/**
 * Compute symmetric Reciprocal Rank Fusion score (`k = 60`) with ascending
 * summand ordering so `(1/64 + 1/65)` and `(1/65 + 1/64)` execute identical
 * IEEE-754 FPU additions (`0.031009615385`).
 */
export function computeSymmetricRrfScore(
  ftsRank: number | null,
  vecRank: number | null,
  domainMultiplier = 1.0,
  graphBoost = 0,
  k = RRF_DEFAULT_K,
): number {
  const t1 = ftsRank !== null && ftsRank > 0 ? 1 / (k + ftsRank) : 0;
  const t2 = vecRank !== null && vecRank > 0 ? 1 / (k + vecRank) : 0;
  const lo = Math.min(t1, t2);
  const hi = Math.max(t1, t2);
  return (lo + hi) * domainMultiplier + graphBoost;
}

/** Round an RRF score to 12 decimal places without collapsing nearby ranks. */
export function roundRrfScore12(rawScore: number): number {
  return Number.isFinite(rawScore) ? Number(rawScore.toFixed(12)) : 0;
}

/**
 * Compare two RRF candidates in descending score order, breaking ties within
 * `1e-12` deterministically by ascending UTF-8 `nodeId` bytes.
 */
export function compareRrfCandidates<
  T extends { readonly nodeId: string; readonly rawRrfScore: number },
>(a: T, b: T): number {
  const diff = b.rawRrfScore - a.rawRrfScore;
  if (Math.abs(diff) > RRF_EPSILON) {
    return diff > 0 ? 1 : -1;
  }
  return compareUtf8Bytewise(a.nodeId, b.nodeId);
}

/** Recursively sort object keys by UTF-8 byte order for canonical JSON hashing. */
export function sortJsonKeysRecursive(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(item => sortJsonKeysRecursive(item));
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record)
    .filter(k => record[k] !== undefined)
    .sort(compareUtf8Bytewise);
  const out: Record<string, unknown> = {};
  for (const key of sortedKeys) {
    out[key] = sortJsonKeysRecursive(record[key]);
  }
  return out;
}

/** Serialize any JSON value deterministically with UTF-8 byte-sorted object keys. */
export function canonicalizeSortedJson(value: unknown): string {
  return JSON.stringify(sortJsonKeysRecursive(value));
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

export interface ArtifactDigestEntry {
  readonly posixPath: string;
  readonly contentSha256: string;
}

/**
 * Compute a domain-separated binary Merkle root over workspace artifacts sorted
 * by UTF-8 POSIX relative path (`dramaturg-nexus:leaf:v1\0` / `node:v1\0`).
 */
export function computeArtifactMerkleRoot(
  entries: readonly ArtifactDigestEntry[],
): string {
  if (entries.length === 0) {
    return sha256Hex('dramaturg-nexus:empty:v1\0');
  }
  const sorted = [...entries].sort((a, b) => compareUtf8Bytewise(a.posixPath, b.posixPath));
  let level = sorted.map(e =>
    sha256Hex(`dramaturg-nexus:leaf:v1\0${e.posixPath}\0${e.contentSha256}`),
  );

  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(sha256Hex(`dramaturg-nexus:node:v1\0${left}\0${right}`));
    }
    level = next;
  }
  return level[0];
}
