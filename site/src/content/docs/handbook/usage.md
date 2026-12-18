---
title: Workflows & Usage
description: Practical patterns for critique, contrastive pitching, C2 inspector punch-ups, motif tracking, canon checks, and Voice Soundboard table reads.
sidebar:
  order: 3
---

## 1. Multi-Persona Subgraph Critique (`dramaturg_critique_subgraph`)

Before generating patch proposals, run `dramaturg_critique_subgraph` on a `1..3`-hop causal cone from `storyboard_inspect_subgraph`.

- Each active persona emits focused diagnostic notes (`severity: "high" | "medium" | "low"`, `citedFrameIds`, `citedConnectionIds`, `diagnosis`, `prescription`).
- **Hallucination immunity:** The server strips any cited ID that does not appear in `subgraph.frames` or `subgraph.connections`. If a local LLM invents an ID such as `frame_999`, it is removed and counted in `sanitizationReport.strippedCitations` before reaching the host agent.
- Upstream entry gates (`upstreamEntryConditions`) and downstream consumers (`downstreamStateConsumers`) from the subgraph window are preserved so local edits never orphan downstream state flags.

## 2. Contrastive Variant Pitching (`dramaturg_pitch_variants`)

Storyboard OS Feature Pass C3 requires **at least 2 genuinely distinct structural variants** per patch proposal (`C3_NON_CONTRASTIVE_PROPOSAL` rejects cosmetic synonyms).

When you call `dramaturg_pitch_variants`:
1. Each variant (`2..4`) is authored by a distinct vertical persona with its own `personaId` and `stanceLabel`.
2. **Sequential Variant-Scoped Sanitization (`introduced_in_variant`):** Inside each variant, operations execute against a variant-local ID ledger:
   - `add_frame` mints a fresh `frameId` into that variant's `introducedFrameIds` set (and rejects duplicate collisions with existing board IDs).
   - Subsequent `add_connection`, `update_frame_meta`, or `update_frame_content` operations *inside the same variant* can legally target that newly minted `frameId`!
   - When sanitization moves to Variant B, Variant A's minted IDs are discarded — guaranteeing zero cross-variant ID leakage.
3. **Pre-BWS Canon Hard-Veto & Active Best-Worst Scaling (BWS):** When a `canon` bundle is supplied, each variant is simulated in memory against a shadow copy of the subgraph (`applyPatchOperationsToShadowSubgraph`) before ranking — any variant triggering `verdict: "block"` is vetoed cleanly into `vetoedVariants[]`. Surviving variants are ranked via `rankVariantsWithActiveBws` (deterministic topological divergence or calibrated 0-output-token Google Gemini `gemini-decision-1` `choice` comparisons when `neon` is active).
4. **Zero-Coordinate Auto-Layout:** `add_frame` operations omit `position` and `size`; `@storyboard-os/core` `hydratePatchProposalLayout` places new frames deterministically via Tarjan SCC condensation, Kahn layering, barycenter crossing reduction, and 8px-snapped AABB collision sweeps.

## 3. Feature Pass C2 Inspector Punch-Up (`dramaturg_punch_up_inspector`)

Storyboard OS Feature Pass C2 keeps canvas cards glanceable (`title <= 80` single-line chars, `summary <= 140` single-line chars) while storing rich prose, dialogue blocks, camera specs, and quest conditions inside deep `content.*` inspector fields.

Use `dramaturg_punch_up_inspector` when topology is already solid and you want deep domain enrichment:
- Emits `2..3` contrastive `update_frame_content` (and optional C2-clamped `update_frame_meta`) variants for specific target `frameIds`.
- Guarantees single-line, control-character-free card headers that never trigger `C2_CARD_PROSE_VIOLATION`.

## 4. Setup-Echo-Payoff Motif Tracking (`dramaturg_motif_track`)

Pass `motifs` (e.g., `["rusted signet", "ash-tithe", "broken lens"]`) and an `InspectedSubgraph` to `dramaturg_motif_track`:
- Traces each motif across topological frame order (`setup` → `echo` → `payoff`).
- Flags **dangling setups** (planted once, never echoed or paid off) and **unearned payoffs** (climax resolution with no upstream setup in the causal cone).

## 5. 4D Taste Engine Canon Check (`dramaturg_canon_check`)

Audits a subgraph against a structured `CanonBundle` (`doctrineKeywords`, `bannedTropes`, `requiredTerminology`, `characterVoices`):
- **`doctrineAlignment` (`0..100`):** Coverage of core thematic/product pillars.
- **`continuityCoherence` (`0..100`):** Absence of banned tropes and unbroken causal gate flow.
- **`voiceDistinctiveness` (`0..100`):** Lexical variety and persona differentiation across frames.
- **`thematicPayoff` (`0..100`):** Presence of structural payoff frames rather than open-ended drift.
- Returns `verdict: "pass" | "warn" | "block"` using a harmonic weakest-dimension penalty so a `0` in continuity cannot hide behind a `95` in style. When `SENSOR_DRAMATURG_PROVIDER=neon`, blends deterministic heuristic scoring with calibrated `POST /v1beta/decisions` (`type: "score"`, `scoringMode: "expected_value"`, `0` output tokens).

## 6. Voice Soundboard Table Read (`dramaturg_table_read`)

Turns any Screenplay, RPG, Cinematic, or Marketing subgraph into an executable vocal table read powered by `@mcptoolshop/voice-soundboard-core@1.3.0`:
- Assigns distinct approved Kokoro / Piper voices per speaker (22/22 zero-collision across `sensor-dramaturg`'s 12 personas, 4 table-read spares, and `sensor-humor`'s 6 mood voices, plus Mandarin `zf_*` / `zm_*` voice support with **hard `0` semitone pitch-shift clamping** so lexical tones are never distorted).
- Emits validated `ComedicVoiceDirectiveV2` cues (`speed` ↔ reciprocal `1 / speed` VITS `length_scale`, `noise_scale` clamped to `[0.35, 0.78]`, `noise_w` clamped to `[0.45, 0.88]`), validates every `ssmlLite` string in linear $O(n)$ time via `parseSsmlLite`, partitions scripts into `SHIP_LIMITS`-compliant `batches[]` (`<= 11,500` chars / `<= 50` cues), builds dual-dialogue OpenTimelineIO (`Timeline.1`) tracks, and proposes a 2-variant Feature Pass C3 `pacingPatchProposal` (`Trim Dialogue` vs. `Extend Shot Duration`) whenever spoken runtime overruns `targetDurationSec`.

## 7. Cross-Domain Dramaturg Nexus (`dramaturg_nexus_ingest` & `dramaturg_nexus_query`)

Unifies lore, character motivations, marketing claims, cinematic visual grammar, and screenplay arcs inside an in-memory or `WorkspaceSandbox`-confined (`fs.realpathSync`) `node:sqlite` WAL store:
- **Ingest (`dramaturg_nexus_ingest`):** Indexes artifacts across 6 domains (`lore`, `character`, `plot_thread`, `visual_motif`, `marketing_claim`, `production_constraint`) and 7 cross-domain edge predicates (`foreshadows`, `contradicts`, `pays_off`, `substantiates_claim`, `violates_canon`, `requires_prop`, `echoes_motif`) with 768-dim normalized vectors (`gemini-embedding-2`, local Intel NPU `:11435` `bge-base-en-v1.5`, local Ollama, or deterministic fallback).
- **Query (`dramaturg_nexus_query`):** Combines FTS5 BM25 keyword ranks and cosine vector ranks via Reciprocal Rank Fusion (`k=60`), enforces pre-ranking SQL `WHERE` spoiler seawalls per `PersonaNexusOverlay` (guaranteeing `0.0%` `act_gated` / `twist_sealed` leakage into `public` Marketing/Trailer prompts), detects active `contradicts` / `violates_canon` tensions, and mints a SHA-256 `NexusReceipt`.
