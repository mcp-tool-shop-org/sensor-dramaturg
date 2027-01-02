// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/evidence/sanitizePitch.ts ───────────
//
// Sequential variant-scoped citation & operation sanitizer:
//   - Preserves new frame/connection IDs introduced earlier inside the SAME
//     variant (`origin: 'introduced_in_variant'`) without leaking across sibling
//     variants.
//   - Strips hallucinated frame/connection IDs not present in the inspected
//     subgraph or its upstream/downstream horizon.
//   - Guarantees `>= 1` `'existing_board'` citation on non-empty boards.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  DramaturgPatchOperation,
  EvidenceCitation,
  InspectedSubgraphInput,
} from '../contracts/boundary.js';
import { clampSingleLineC2 } from '../safety.js';

export interface ExistingEvidenceSet {
  readonly subgraphFrameIds: ReadonlySet<string>;
  readonly allExistingFrameIds: ReadonlySet<string>;
  readonly allExistingConnectionIds: ReadonlySet<string>;
}

export function buildExistingEvidenceSet(subgraph: InspectedSubgraphInput): ExistingEvidenceSet {
  const subgraphFrameIds = new Set(subgraph.frames.map(f => f.frame.id));
  const allExistingFrameIds = new Set(subgraphFrameIds);
  const allExistingConnectionIds = new Set(subgraph.connections.map(c => c.id));

  for (const cond of subgraph.upstreamEntryConditions ?? []) {
    if (cond.sourceFrameId) allExistingFrameIds.add(cond.sourceFrameId);
    if (cond.targetFrameId) allExistingFrameIds.add(cond.targetFrameId);
    if (cond.connectionId) allExistingConnectionIds.add(cond.connectionId);
  }

  for (const cons of subgraph.downstreamStateConsumers ?? []) {
    if (cons.producerFrameId) allExistingFrameIds.add(cons.producerFrameId);
    if (cons.consumerFrameId) allExistingFrameIds.add(cons.consumerFrameId);
    if (cons.connectionId) allExistingConnectionIds.add(cons.connectionId);
  }

  return {
    subgraphFrameIds,
    allExistingFrameIds,
    allExistingConnectionIds,
  };
}

export interface SanitizedVariantResult {
  readonly operations: DramaturgPatchOperation[];
  readonly citations: EvidenceCitation[];
  readonly strippedIds: string[];
}

/**
 * Validate operations sequentially inside ONE variant, enforce Feature Pass C2
 * single-line glance bounds (`title <= 80`, `summary <= 140`), and strip ONLY
 * hallucinated frame/connection citations.
 */
export function sanitizeVariantOperationsAndCitations(
  rawOps: readonly DramaturgPatchOperation[],
  rawFrameCitations: readonly string[],
  rawConnCitations: readonly string[],
  existing: ExistingEvidenceSet,
): SanitizedVariantResult {
  const liveFrames = new Set(existing.allExistingFrameIds);
  const liveConns = new Set(existing.allExistingConnectionIds);
  const introducedFrames = new Set<string>();
  const introducedConns = new Set<string>();
  const touchedExistingFrames: string[] = [];
  const touchedExistingConns: string[] = [];
  const strippedIds: string[] = [];
  const validOps: DramaturgPatchOperation[] = [];

  for (const op of rawOps) {
    switch (op.op) {
      case 'add_frame': {
        const newId = op.frame?.id?.trim();
        if (!newId || liveFrames.has(newId)) {
          strippedIds.push(newId || '<empty-frame-id>');
          continue;
        }
        if (op.frame.parentFrameId && !liveFrames.has(op.frame.parentFrameId)) {
          strippedIds.push(op.frame.parentFrameId);
          continue;
        }
        if (op.frame.parentFrameId && existing.allExistingFrameIds.has(op.frame.parentFrameId)) {
          touchedExistingFrames.push(op.frame.parentFrameId);
        }
        liveFrames.add(newId);
        introducedFrames.add(newId);
        validOps.push({
          op: 'add_frame',
          frame: {
            ...op.frame,
            id: newId,
            title: clampSingleLineC2(op.frame.title, 80, `Beat ${newId}`),
            summary: clampSingleLineC2(op.frame.summary, 140, 'Dramaturg structural beat.'),
          },
        });
        break;
      }
      case 'duplicate_frame': {
        const newId = op.newId?.trim();
        if (!existing.allExistingFrameIds.has(op.sourceId) || !newId || liveFrames.has(newId)) {
          strippedIds.push(!existing.allExistingFrameIds.has(op.sourceId) ? op.sourceId : newId || '<empty-dup-id>');
          continue;
        }
        touchedExistingFrames.push(op.sourceId);
        liveFrames.add(newId);
        introducedFrames.add(newId);
        validOps.push({ ...op, newId });
        break;
      }
      case 'update_frame_meta': {
        if (!liveFrames.has(op.frameId)) {
          strippedIds.push(op.frameId);
          continue;
        }
        if (existing.allExistingFrameIds.has(op.frameId)) {
          touchedExistingFrames.push(op.frameId);
        }
        validOps.push({
          ...op,
          ...(op.title !== undefined ? { title: clampSingleLineC2(op.title, 80, 'Updated Beat') } : {}),
          ...(op.summary !== undefined ? { summary: clampSingleLineC2(op.summary, 140, 'Updated beat summary.') } : {}),
        });
        break;
      }
      case 'update_frame_content': {
        if (!liveFrames.has(op.frameId)) {
          strippedIds.push(op.frameId);
          continue;
        }
        if (existing.allExistingFrameIds.has(op.frameId)) {
          touchedExistingFrames.push(op.frameId);
        }
        validOps.push(op);
        break;
      }
      case 'set_frame_parent': {
        if (!liveFrames.has(op.childId)) {
          strippedIds.push(op.childId);
          continue;
        }
        if (op.parentId && !liveFrames.has(op.parentId)) {
          strippedIds.push(op.parentId);
          continue;
        }
        if (existing.allExistingFrameIds.has(op.childId)) {
          touchedExistingFrames.push(op.childId);
        }
        validOps.push(op);
        break;
      }
      case 'remove_frame': {
        // Guardrail: may only delete frames actually present in the inspected subgraph
        // and never delete the very last surviving frame on the subgraph.
        if (!existing.subgraphFrameIds.has(op.frameId) || !liveFrames.has(op.frameId) || liveFrames.size <= 1) {
          strippedIds.push(op.frameId);
          continue;
        }
        touchedExistingFrames.push(op.frameId);
        liveFrames.delete(op.frameId);
        validOps.push(op);
        break;
      }
      case 'add_connection': {
        const { id, fromFrameId, toFrameId } = op.connection;
        if (
          !id ||
          liveConns.has(id) ||
          fromFrameId === toFrameId ||
          !liveFrames.has(fromFrameId) ||
          !liveFrames.has(toFrameId)
        ) {
          strippedIds.push(id || `${fromFrameId}->${toFrameId}`);
          continue;
        }
        if (existing.allExistingFrameIds.has(fromFrameId)) touchedExistingFrames.push(fromFrameId);
        if (existing.allExistingFrameIds.has(toFrameId)) touchedExistingFrames.push(toFrameId);
        liveConns.add(id);
        introducedConns.add(id);
        validOps.push(op);
        break;
      }
      case 'update_connection': {
        if (!liveConns.has(op.connectionId)) {
          strippedIds.push(op.connectionId);
          continue;
        }
        if (existing.allExistingConnectionIds.has(op.connectionId)) {
          touchedExistingConns.push(op.connectionId);
        }
        validOps.push({
          op: 'update_connection',
          connectionId: op.connectionId,
          ...(op.fromFrameId !== undefined ? { fromFrameId: op.fromFrameId } : {}),
          ...(op.toFrameId !== undefined ? { toFrameId: op.toFrameId } : {}),
          ...(op.type !== undefined ? { type: op.type } : {}),
          ...(typeof op.label === 'string' ? { label: op.label } : {}),
        });
        break;
      }
      case 'remove_connection': {
        if (!liveConns.has(op.connectionId)) {
          strippedIds.push(op.connectionId);
          continue;
        }
        if (existing.allExistingConnectionIds.has(op.connectionId)) {
          touchedExistingConns.push(op.connectionId);
        }
        liveConns.delete(op.connectionId);
        validOps.push(op);
        break;
      }
    }
  }

  const citations: EvidenceCitation[] = [];
  const seenKey = new Set<string>();

  for (const fid of rawFrameCitations) {
    if (seenKey.has(`f:${fid}`)) continue;
    if (existing.allExistingFrameIds.has(fid)) {
      seenKey.add(`f:${fid}`);
      citations.push({ kind: 'frame', id: fid, origin: 'existing_board' });
    } else if (introducedFrames.has(fid)) {
      seenKey.add(`f:${fid}`);
      citations.push({ kind: 'frame', id: fid, origin: 'introduced_in_variant' });
    } else {
      strippedIds.push(fid);
    }
  }

  for (const cid of rawConnCitations) {
    if (seenKey.has(`c:${cid}`)) continue;
    if (existing.allExistingConnectionIds.has(cid)) {
      seenKey.add(`c:${cid}`);
      citations.push({ kind: 'connection', id: cid, origin: 'existing_board' });
    } else if (introducedConns.has(cid)) {
      seenKey.add(`c:${cid}`);
      citations.push({ kind: 'connection', id: cid, origin: 'introduced_in_variant' });
    } else {
      strippedIds.push(cid);
    }
  }

  // Grounding invariant: auto-augment from touched existing board entities (or first subgraph frame)
  // so every surviving variant on a non-empty board cites >= 1 'existing_board' anchor.
  const hasExistingCitation = citations.some(c => c.origin === 'existing_board');
  if (!hasExistingCitation) {
    const anchorFrame = touchedExistingFrames[0] ?? [...existing.subgraphFrameIds][0];
    if (anchorFrame && !seenKey.has(`f:${anchorFrame}`)) {
      seenKey.add(`f:${anchorFrame}`);
      citations.unshift({ kind: 'frame', id: anchorFrame, origin: 'existing_board' });
    } else if (touchedExistingConns[0] && !seenKey.has(`c:${touchedExistingConns[0]}`)) {
      seenKey.add(`c:${touchedExistingConns[0]}`);
      citations.unshift({ kind: 'connection', id: touchedExistingConns[0], origin: 'existing_board' });
    }
  }

  return { operations: validOps, citations, strippedIds };
}

/** Filter general finding citations strictly against existing subgraph entities. */
export function sanitizeExistingCitations(
  frameIds: readonly string[],
  connIds: readonly string[],
  existing: ExistingEvidenceSet,
): { readonly citations: EvidenceCitation[]; readonly strippedIds: string[] } {
  const citations: EvidenceCitation[] = [];
  const strippedIds: string[] = [];
  const seen = new Set<string>();

  for (const fid of frameIds) {
    if (seen.has(`f:${fid}`)) continue;
    if (existing.allExistingFrameIds.has(fid)) {
      seen.add(`f:${fid}`);
      citations.push({ kind: 'frame', id: fid, origin: 'existing_board' });
    } else {
      strippedIds.push(fid);
    }
  }

  for (const cid of connIds) {
    if (seen.has(`c:${cid}`)) continue;
    if (existing.allExistingConnectionIds.has(cid)) {
      seen.add(`c:${cid}`);
      citations.push({ kind: 'connection', id: cid, origin: 'existing_board' });
    } else {
      strippedIds.push(cid);
    }
  }

  return { citations, strippedIds };
}
