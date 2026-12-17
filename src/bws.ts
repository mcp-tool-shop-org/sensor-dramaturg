// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/bws.ts ──────────────────────────────
//
// Best-Worst Scaling (BWS) contrastive diversity, Pairwise Jaccard Distance,
// Multi-Tuple BWS Net Scoring, and Active Gemini Decisions API tournament
// scorer for Feature Pass C3 variant pitches (2..4 variants):
//   - `computeCanonicalVariantFeatureSet` & `computePairwiseJaccardMatrix`:
//     canonical structural + state-flag Jaccard distance `1 - |A ∩ B| / |A ∪ B|`
//   - `scoreExplicitBwsTuples`: exact `(best - worst) / appearances` BWS scoring
//   - `rankVariantsWithBws` & `rankVariantsWithActiveBws`: 0-output-token
//     calibrated `choice` probabilities via Google Gemini Decisions API
//     (`POST /v1beta/decisions`, `gemini-decision-1`) when `neon` is active.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  DramaturgPatchOperation,
  DramaturgPatchVariant,
  PairwiseJaccardRecord,
} from './contracts/boundary.js';
import { checkOutboundConfidentiality } from './providers/confidentiality.js';
import { getProvider } from './providers/config.js';
import {
  evaluateDecisionsNeon,
  hasGeminiApiKey,
  isDecisionsApiEnabled,
} from './providers/neon.js';

function addStateChangeTokens(
  contentOrPatch: Readonly<Record<string, unknown>> | undefined,
  tokens: Set<string>,
): void {
  if (!contentOrPatch) return;
  const sc = contentOrPatch.stateChanges;
  if (Array.isArray(sc)) {
    for (const item of sc) {
      if (typeof item === 'string' && item.trim()) {
        tokens.add(`state:${item.trim().toLowerCase()}`);
      }
    }
  }
}

export function computeCanonicalVariantFeatureSet(
  variant: Pick<DramaturgPatchVariant, 'personaId' | 'stanceLabel' | 'operations'>,
): Set<string> {
  const tokens = new Set<string>();
  tokens.add(`persona:${variant.personaId}`);
  tokens.add(`stance:${variant.stanceLabel.toLowerCase()}`);

  for (const op of variant.operations) {
    tokens.add(`op:${op.op}`);
    switch (op.op) {
      case 'add_frame':
        tokens.add(`add_type:${op.frame.type}`);
        tokens.add(`id:${op.frame.id}`);
        addStateChangeTokens(op.frame.content, tokens);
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
        addStateChangeTokens(op.patch, tokens);
        break;
      case 'add_connection':
        tokens.add(
          `conn:${op.connection.type}:${op.connection.fromFrameId}->${op.connection.toFrameId}`,
        );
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

export function jaccardSimilarityAndDistance(
  a: ReadonlySet<string>,
  b: ReadonlySet<string>,
): { similarity: number; distance: number } {
  if (a.size === 0 && b.size === 0) return { similarity: 1, distance: 0 };
  let intersection = 0;
  for (const tok of a) {
    if (b.has(tok)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  if (union === 0) return { similarity: 1, distance: 0 };
  const similarity = Number((intersection / union).toFixed(6));
  const distance = Number((1 - intersection / union).toFixed(6));
  return { similarity, distance };
}

export function computePairwiseJaccardMatrix(
  variants: readonly DramaturgPatchVariant[],
): readonly PairwiseJaccardRecord[] {
  const sigs = variants.map(v => computeCanonicalVariantFeatureSet(v));
  const out: PairwiseJaccardRecord[] = [];
  for (let i = 0; i < variants.length; i++) {
    for (let j = i + 1; j < variants.length; j++) {
      const { similarity, distance } = jaccardSimilarityAndDistance(sigs[i], sigs[j]);
      out.push({
        variantA: variants[i].variantId,
        variantB: variants[j].variantId,
        similarity,
        distance,
      });
    }
  }
  return out;
}

export interface BwsTupleVote {
  readonly candidates: readonly string[];
  readonly bestId: string;
  readonly worstId: string;
}

export interface BwsVariantScore {
  readonly variantId: string;
  readonly bestMinusWorst: number; // [-1, +1]
  readonly bwsNetScore: number; // [-1, +1]
  readonly bwsScore0To100: number; // [0, 100]
  readonly structuralBreadth: number;
}

export interface BwsRankingResult {
  readonly orderedVariants: readonly DramaturgPatchVariant[];
  readonly scores: readonly BwsVariantScore[];
  readonly pairwiseJaccardDistances: readonly PairwiseJaccardRecord[];
  /** Aggregate contrastive diversity score in [0, 100]. */
  readonly contrastScore: number;
  readonly method?: 'deterministic-jaccard' | 'gemini-decisions-active';
}

function toScore0To100(net: number): number {
  if (!Number.isFinite(net)) return 50;
  return Math.max(0, Math.min(100, Math.round(((net + 1) / 2) * 100)));
}

/** Score explicit BWS comparison tuples using exact `(best - worst) / appearances`. */
export function scoreExplicitBwsTuples(
  variants: readonly DramaturgPatchVariant[],
  tuples: readonly BwsTupleVote[],
): BwsRankingResult {
  const sigs = variants.map(v => computeCanonicalVariantFeatureSet(v));
  const pairwise = computePairwiseJaccardMatrix(variants);
  const meanDist =
    pairwise.length > 0
      ? pairwise.reduce((acc, p) => acc + p.distance, 0) / pairwise.length
      : 0;

  const appearances = new Map<string, number>();
  const bestCounts = new Map<string, number>();
  const worstCounts = new Map<string, number>();

  let totalSlots = 0;
  for (const t of tuples) {
    for (const cid of t.candidates) {
      appearances.set(cid, (appearances.get(cid) ?? 0) + 1);
      totalSlots += 1;
    }
    bestCounts.set(t.bestId, (bestCounts.get(t.bestId) ?? 0) + 1);
    worstCounts.set(t.worstId, (worstCounts.get(t.worstId) ?? 0) + 1);
  }

  const meanApp =
    variants.length > 0 && totalSlots > 0
      ? totalSlots / variants.length
      : Math.max(1, tuples.length);

  const indexed = variants.map((variant, idx) => {
    const app = Math.max(1, meanApp);
    const best = bestCounts.get(variant.variantId) ?? 0;
    const worst = worstCounts.get(variant.variantId) ?? 0;
    const rawNet = (best - worst) / app;
    const clampedNet = Number.isFinite(rawNet) ? Math.max(-1, Math.min(1, rawNet)) : 0;
    const net3 = Number(clampedNet.toFixed(3));
    return {
      variant,
      score: {
        variantId: variant.variantId,
        bestMinusWorst: net3,
        bwsNetScore: Number(clampedNet.toFixed(4)),
        bwsScore0To100: toScore0To100(clampedNet),
        structuralBreadth: sigs[idx].size,
      },
    };
  });

  indexed.sort((a, b) => b.score.bwsNetScore - a.score.bwsNetScore);
  return {
    orderedVariants: indexed.map(x => x.variant),
    scores: indexed.map(x => x.score),
    pairwiseJaccardDistances: pairwise,
    contrastScore: Math.round(meanDist * 100),
    method: 'deterministic-jaccard',
  };
}

export function rankVariantsWithBws(
  variants: readonly DramaturgPatchVariant[],
): BwsRankingResult {
  if (variants.length === 0) {
    return {
      orderedVariants: [],
      scores: [],
      pairwiseJaccardDistances: [],
      contrastScore: 0,
      method: 'deterministic-jaccard',
    };
  }
  if (variants.length === 1) {
    return {
      orderedVariants: [...variants],
      scores: [
        {
          variantId: variants[0].variantId,
          bestMinusWorst: 0,
          bwsNetScore: 0,
          bwsScore0To100: 50,
          structuralBreadth: 1,
        },
      ],
      pairwiseJaccardDistances: [],
      contrastScore: 0,
      method: 'deterministic-jaccard',
    };
  }

  const sigs = variants.map(v => computeCanonicalVariantFeatureSet(v));
  const pairwise = computePairwiseJaccardMatrix(variants);

  let pairSum = 0;
  let pairCount = 0;
  const meanDistPerVariant = new Array<number>(variants.length).fill(0);

  for (let i = 0; i < variants.length; i++) {
    for (let j = i + 1; j < variants.length; j++) {
      const { distance: d } = jaccardSimilarityAndDistance(sigs[i], sigs[j]);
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
    const safeBws = Number.isFinite(bws) ? bws : 0;
    return {
      variant,
      score: {
        variantId: variant.variantId,
        bestMinusWorst: Number(safeBws.toFixed(3)),
        bwsNetScore: Number(safeBws.toFixed(4)),
        bwsScore0To100: toScore0To100(safeBws),
        structuralBreadth: sigs[idx].size,
      },
    };
  });

  indexed.sort((a, b) => b.score.bwsNetScore - a.score.bwsNetScore);
  const contrastScore = Math.round((pairCount > 0 ? pairSum / pairCount : 0) * 100);

  return {
    orderedVariants: indexed.map(x => x.variant),
    scores: indexed.map(x => x.score),
    pairwiseJaccardDistances: pairwise,
    contrastScore: Number.isFinite(contrastScore) ? contrastScore : 0,
    method: 'deterministic-jaccard',
  };
}

export async function rankVariantsWithActiveBws(
  variants: readonly DramaturgPatchVariant[],
  options?: {
    readonly goal?: string;
    readonly forceLocalOnly?: boolean;
    readonly bwsTupleVotes?: readonly BwsTupleVote[];
  },
): Promise<BwsRankingResult> {
  if (options?.bwsTupleVotes && options.bwsTupleVotes.length > 0) {
    return scoreExplicitBwsTuples(variants, options.bwsTupleVotes);
  }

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
          bwsNetScore: Number(combined.toFixed(4)),
          bwsScore0To100: toScore0To100(combined),
          structuralBreadth: detScore?.structuralBreadth ?? v.operations.length,
        },
      };
    });

    blended.sort((a, b) => b.score.bwsNetScore - a.score.bwsNetScore);
    return {
      orderedVariants: blended.map(x => x.variant),
      scores: blended.map(x => x.score),
      pairwiseJaccardDistances: base.pairwiseJaccardDistances,
      contrastScore: base.contrastScore,
      method: 'gemini-decisions-active',
    };
  } catch {
    return base;
  }
}
