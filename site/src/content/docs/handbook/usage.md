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
3. **Best-Worst Scaling (BWS) Contrast Gate:** `scoreVariantsBws` computes pairwise divergence across operation types, targeted frames, net topology delta, and persona stances, flagging low-contrast sets when `contrastScore < 35`.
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
- Returns `verdict: "pass" | "warn" | "block"` using a harmonic weakest-dimension penalty so a `0` in continuity cannot hide behind a `95` in style.

## 6. Voice Soundboard Table Read (`dramaturg_table_read`)

Turns any Screenplay, RPG, Cinematic, or Marketing subgraph into an executable vocal table read for `@mcptoolshop/voice-soundboard-mcp`:
- Assigns distinct Kokoro / Piper voices per speaker (including Mandarin `zf_*` / `zm_*` voice support with **hard `0` semitone pitch-shift clamping** so lexical tones are never distorted).
- Emits validated `ComedicVoiceDirectiveV2` cues (`speed` ↔ reciprocal `1 / speed` VITS `length_scale`, `noise_scale` clamped to `[0.35, 0.78]`, `noise_w` clamped to `[0.45, 0.88]`, and SSML-escaped micro-pauses), optional `MusicalVoiceDirective` phrasing arcs, and a drop-in `cast` + `dialogueScript` payload for `voice_dialogue`.
