// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/bws.ts ──────────────────────────────
//
// Best-Worst Scaling (BWS) contrastive diversity & Active Gemini Decisions API
// tournament scorer for Feature Pass C3 variant pitches (2..4 variants):
//   - `rankVariantsWithBws`: pure deterministic Jaccard structural contrast
//   - `rankVariantsWithActiveBws`: blends structural Jaccard contrast with
//     0-output-token calibrated `choice` probabilities from Google Gemini's
//     Decisions API (`POST /v1beta/decisions`, `gemini-decision-1`) when the
//     `neon` provider is active and Confidentiality Gate passes, degrading
//     seamlessly to `rankVariantsWithBws` offline.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { DramaturgPatchOperation, DramaturgPatchVariant } from './contracts/boundary.js';
import { checkOutboundConfidentiality } from './providers/confidentiality.js';
import { getProvider } from './providers/config.js';
import {
  evaluateDecisionsNeon,
  hasGeminiApiKey,
  isDecisionsApiEnabled,
} from './providers/neon.js';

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
  readonly method?: 'deterministic-jaccard' | 'gemini-decisions-active';
}

export function rankVariantsWithBws(
  variants: readonly DramaturgPatchVariant[],
): BwsRankingResult {
  if (variants.length === 0) {
    return { orderedVariants: [], scores: [], contrastScore: 0, method: 'deterministic-jaccard' };
  }
  if (variants.length === 1) {
    return {
      orderedVariants: [...variants],
      scores: [{ variantId: variants[0].variantId, bestMinusWorst: 0, structuralBreadth: 1 }],
      contrastScore: 0,
      method: 'deterministic-jaccard',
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
    const raw = 0.55 * distinctiveness + 0.25 * opDepth + 0.2 * rationaleClarity;
    return Number.isFinite(raw) ? raw : 0;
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
        bestMinusWorst: Number((Number.isFinite(bws) ? bws : 0).toFixed(3)),
        structuralBreadth: sigs[idx].size,
      },
    };
  });

  indexed.sort((a, b) => b.score.bestMinusWorst - a.score.bestMinusWorst);
  const contrastScore = Math.round((pairCount > 0 ? pairSum / pairCount : 0) * 100);

  return {
    orderedVariants: indexed.map(x => x.variant),
    scores: indexed.map(x => x.score),
    contrastScore: Number.isFinite(contrastScore) ? contrastScore : 0,
    method: 'deterministic-jaccard',
  };
}

export async function rankVariantsWithActiveBws(
  variants: readonly DramaturgPatchVariant[],
  options?: {
    readonly goal?: string;
    readonly forceLocalOnly?: boolean;
  },
): Promise<BwsRankingResult> {
  const base = rankVariantsWithBws(variants);
  if (
    variants.length < 2 ||
    getProvider(Boolean(options?.forceLocalOnly)) !== 'neon' ||
    !isDecisionsApiEnabled() ||
    !hasGeminiApiKey()
  ) {
    return base;
  }

  const criteria: Record<string, string> = {};
  for (const v of variants) {
    criteria[v.variantId] =
      `${v.label} (${v.personaId}, ${v.stanceLabel}): ${v.rationale} | Trade-off: ${v.tradeOffs} | Ops: ${v.operations.length}`;
  }

  const inputText = `Authoring goal: ${options?.goal ?? 'Select the strongest structural storyboard variant.'}\nCandidates:\n${Object.entries(criteria)
    .map(([k, desc]) => `- ${k}: ${desc}`)
    .join('\n')}`;

  if (!checkOutboundConfidentiality(inputText).allowed) {
    return base;
  }

  try {
    const decision = await evaluateDecisionsNeon({
      input: inputText,
      questions: {
        best_variant: {
          type: 'choice',
          instructions:
            'Which candidate variant delivers the strongest, most actionable dramaturgical turn for the authoring goal?',
          criteria,
        },
        worst_variant: {
          type: 'choice',
          instructions:
            'Which candidate variant is the weakest, most redundant, or least impactful structural proposal?',
          criteria,
        },
      },
    });

    const bestAns = decision.answers.best_variant;
    const worstAns = decision.answers.worst_variant;
    if (bestAns?.type !== 'choice' || worstAns?.type !== 'choice') {
      return base;
    }

    const baseScoreMap = new Map(base.scores.map(s => [s.variantId, s]));
    const blended = variants.map(v => {
      const pBest = Number(bestAns.probabilities?.[v.variantId] ?? 0);
      const pWorst = Number(worstAns.probabilities?.[v.variantId] ?? 0);
      const decisionBws = Number.isFinite(pBest - pWorst) ? pBest - pWorst : 0;
      const detScore = baseScoreMap.get(v.variantId);
      const detBws = detScore?.bestMinusWorst ?? 0;
      const combined = Math.max(-1, Math.min(1, 0.55 * detBws + 0.45 * decisionBws));
      return {
        variant: v,
        score: {
          variantId: v.variantId,
          bestMinusWorst: Number(combined.toFixed(3)),
          structuralBreadth: detScore?.structuralBreadth ?? v.operations.length,
        },
      };
    });

    blended.sort((a, b) => b.score.bestMinusWorst - a.score.bestMinusWorst);
    return {
      orderedVariants: blended.map(x => x.variant),
      scores: blended.map(x => x.score),
      contrastScore: base.contrastScore,
      method: 'gemini-decisions-active',
    };
  } catch {
    return base;
  }
}
