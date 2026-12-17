// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/bws.ts ──────────────────────────────
//
// Best-Worst Scaling (BWS) contrastive diversity & structural ranking scorer
// for Feature Pass C3 variant pitches (2..4 variants).
//
// Measures pairwise Jaccard distance over operation types, touched/added frame
// targets, and persona stances so pitched variants are genuinely distinct
// structural alternatives rather than cosmetic rewordings.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { DramaturgPatchOperation, DramaturgPatchVariant } from './contracts/boundary.js';

function operationSignatureTokens(ops: readonly DramaturgPatchOperation[]): Set<string> {
  const tokens = new Set<string>();
  for (const op of ops) {
    tokens.add(`op:${op.op}`);
    switch (op.op) {
      case 'add_frame':
        tokens.add(`add_type:${op.frame.type}`);
        tokens.add(`id:${op.frame.id}`);
        break;
      case 'remove_frame':
        tokens.add(`rm:${op.frameId}`);
        break;
      case 'duplicate_frame':
        tokens.add(`dup:${op.sourceId}->${op.newId}`);
        break;
      case 'update_frame_meta':
        tokens.add(`meta:${op.frameId}:${op.title ?? ''}`);
        break;
      case 'update_frame_content':
        tokens.add(`content:${op.frameId}:${Object.keys(op.patch).sort().join(',')}`);
        break;
      case 'add_connection':
        tokens.add(`conn:${op.connection.type}:${op.connection.fromFrameId}->${op.connection.toFrameId}`);
        break;
      case 'update_connection':
        tokens.add(`uconn:${op.connectionId}:${op.type ?? ''}`);
        break;
      case 'remove_connection':
        tokens.add(`rconn:${op.connectionId}`);
        break;
      case 'set_frame_parent':
        tokens.add(`parent:${op.childId}->${op.parentId ?? 'root'}`);
        break;
    }
  }
  return tokens;
}

function jaccardDistance(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const tok of a) {
    if (b.has(tok)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : 1 - intersection / union;
}

export interface BwsVariantScore {
  readonly variantId: string;
  readonly bestMinusWorst: number; // [-1, +1]
  readonly structuralBreadth: number;
}

export interface BwsRankingResult {
  readonly orderedVariants: readonly DramaturgPatchVariant[];
  readonly scores: readonly BwsVariantScore[];
  /** Aggregate contrastive diversity score in [0, 100]. */
  readonly contrastScore: number;
}

/**
 * Compute pairwise structural contrast and Best-Worst Scaling (BWS) scores
 * across 2..4 candidate `DramaturgPatchVariant` entries.
 */
export function rankVariantsWithBws(
  variants: readonly DramaturgPatchVariant[],
): BwsRankingResult {
  if (variants.length === 0) {
    return { orderedVariants: [], scores: [], contrastScore: 0 };
  }
  if (variants.length === 1) {
    return {
      orderedVariants: [...variants],
      scores: [{ variantId: variants[0].variantId, bestMinusWorst: 0, structuralBreadth: 1 }],
      contrastScore: 0,
    };
  }

  const sigs = variants.map(v => {
    const s = operationSignatureTokens(v.operations);
    s.add(`persona:${v.personaId}`);
    s.add(`stance:${v.stanceLabel.toLowerCase()}`);
    return s;
  });

  let pairSum = 0;
  let pairCount = 0;
  const meanDistPerVariant = new Array<number>(variants.length).fill(0);

  for (let i = 0; i < variants.length; i++) {
    for (let j = i + 1; j < variants.length; j++) {
      const d = jaccardDistance(sigs[i], sigs[j]);
      pairSum += d;
      pairCount += 1;
      meanDistPerVariant[i] += d;
      meanDistPerVariant[j] += d;
    }
  }

  const denom = variants.length - 1;
  const rawUtilities = variants.map((v, idx) => {
    const distinctiveness = meanDistPerVariant[idx] / denom;
    const opDepth = Math.min(1, v.operations.length / 3);
    const rationaleClarity = Math.min(1, (v.rationale.length + v.tradeOffs.length) / 120);
    return 0.55 * distinctiveness + 0.25 * opDepth + 0.2 * rationaleClarity;
  });

  const minU = Math.min(...rawUtilities);
  const maxU = Math.max(...rawUtilities);
  const span = maxU - minU;

  const indexed = variants.map((variant, idx) => {
    const bws = span < 1e-6 ? 0 : ((rawUtilities[idx] - minU) / span) * 2 - 1;
    return {
      variant,
      score: {
        variantId: variant.variantId,
        bestMinusWorst: Number(bws.toFixed(3)),
        structuralBreadth: sigs[idx].size,
      },
    };
  });

  indexed.sort((a, b) => b.score.bestMinusWorst - a.score.bestMinusWorst);
  const contrastScore = Math.round((pairCount > 0 ? pairSum / pairCount : 0) * 100);

  return {
    orderedVariants: indexed.map(x => x.variant),
    scores: indexed.map(x => x.score),
    contrastScore,
  };
}
