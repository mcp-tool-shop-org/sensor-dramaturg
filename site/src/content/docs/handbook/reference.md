---
title: MCP Tool Reference
description: Complete schema, annotation, and output reference for all 8 Sensor Dramaturg MCP tools.
sidebar:
  order: 5
---

All 8 tools on `@mcptoolshop/sensor-dramaturg` declare complete 4-hint MCP `ToolAnnotations` (`readOnlyHint`, `destructiveHint: false`, `idempotentHint`, `openWorldHint: false`) and return both human-readable JSON text and typed `structuredContent`.

---

## Tool Matrix

| Tool | `readOnlyHint` | `destructiveHint` | `idempotentHint` | `openWorldHint` |
|---|:---:|:---:|:---:|:---:|
| `dramaturg_mode_set` | `false` | `false` | `true` | `false` |
| `dramaturg_mode_get` | `true` | `false` | `true` | `false` |
| `dramaturg_critique_subgraph` | `true` | `false` | `true` | `false` |
| `dramaturg_pitch_variants` | `true` | `false` | `false` | `false` |
| `dramaturg_punch_up_inspector` | `true` | `false` | `false` | `false` |
| `dramaturg_motif_track` | `true` | `false` | `true` | `false` |
| `dramaturg_canon_check` | `true` | `false` | `true` | `false` |
| `dramaturg_table_read` | `true` | `false` | `true` | `false` |

---

## 1. `dramaturg_mode_set`

Configures the in-memory session state for the active vertical, ensemble personas, autonomy tier, and optional canon rules.

- **Inputs:**
  - `domain` (`"rpg" | "marketing" | "cinematic" | "screenplay"`, required)
  - `personaIds` (`string[]`, optional, `1..4` valid persona IDs; defaults to the vertical's 3 specialist personas)
  - `autonomyLevel` (`0 | 1 | 2 | 3`, optional, default `2`)
  - `canon` (`CanonBundle`, optional: `title`, `doctrineKeywords`, `bannedTropes`, `requiredTerminology`, `characterVoices`)
- **Output:** Current `DramaturgSessionState` + resolved `dramaturg-voice/v1.0` persona summaries.

## 2. `dramaturg_mode_get`

Returns the active `DramaturgSessionState`, the full list of available personas for the active vertical, and the validated inference provider configuration (`deterministic` or loopback `ollama`).

## 3. `dramaturg_critique_subgraph`

Runs multi-persona structural diagnostics over a bounded `InspectedSubgraph`.

- **Inputs:**
  - `subgraph` (`InspectedSubgraph` from `storyboard_inspect_subgraph`, required)
  - `personaIds` (`string[]`, optional override)
  - `focusQuestion` (`string`, optional creative question)
- **Output:**
  - `notes[]`: `{ personaId, stanceLabel, severity, diagnosis, prescription, citedFrameIds, citedConnectionIds }`
  - `sanitizationReport`: `{ strippedCitations }` (guaranteed `0` hallucinated IDs in `notes[]`)

## 4. `dramaturg_pitch_variants`

Generates `2..4` contrastive Feature Pass C3 variants and wraps them in a `StoryboardPatchProposal` (`kind: "storyboard-os.patch-proposal"`, `schemaVersion: "1.0.0"`).

- **Inputs:**
  - `projectId` (`string`, required)
  - `subgraph` (`InspectedSubgraph`, required)
  - `variantCount` (`2 | 3 | 4`, default `3`)
  - `creativeGoal` (`string`, optional)
  - `personaIds` (`string[]`, optional)
  - `targetStoryboardId` (`string`, optional — used for multi-reel Cinematic packs)
- **Output:**
  - `patchProposal`: Drop-in input for `storyboard_propose_patch` (`basePackDigest` bound to `subgraph.canonicalBoardDigest`, `position`/`size` omitted on `add_frame` for Storyboard OS DAG auto-layout)
  - `bwsRanking`: `{ contrastScore, bestVariantId, mostOrthodoxVariantId, lowContrastWarning, pairwiseScores }`
  - `variantReports[]`: Per-variant `introducedFrameIds`, `introducedConnectionIds`, and stripped operation counts

## 5. `dramaturg_punch_up_inspector`

Produces `2..3` C2-compliant inspector `content.*` enrichment variants (`update_frame_content` + clamped `update_frame_meta`) for targeted frames.

- **Inputs:** `projectId`, `subgraph`, `targetFrameIds` (`1..10` frame IDs in `subgraph`), `direction` (optional).
- **Output:** Contrastive `patchProposal` + C2 single-line compliance report (`title <= 80`, `summary <= 140`).

## 6. `dramaturg_motif_track`

Audits setup → echo → payoff progression across `subgraph.frames`.

- **Inputs:** `subgraph`, `motifs` (`string[]`, `1..12` motif keywords or symbols).
- **Output:** Per-motif trajectory (`occurrences[]`, `arcStatus: "complete" | "dangling_setup" | "unearned_payoff" | "absent"`, and remediation advice).

## 7. `dramaturg_canon_check`

Scores 4D Taste Engine canon adherence.

- **Inputs:** `subgraph`, `canon` (optional override of session `CanonBundle`).
- **Output:** `dimensions` (`doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness`, `thematicPayoff`), harmonic-penalized `compositeScore` (`0..100`), `verdict` (`"pass" | "warn" | "block"`), and `violations[]` citing exact `frameId`s.

## 8. `dramaturg_table_read`

Compiles spoken performance cues and vocal prosody directives for `@mcptoolshop/voice-soundboard-mcp`.

- **Inputs:** `subgraph`, `voiceOverrides` (`Record<string, string>`, optional speaker-to-voice map), `pacingScale` (`0.75..1.35`, default `1.0`).
- **Output:**
  - `cues[]`: `{ cueIndex, frameId, speaker, text, comedicDirective: ComedicVoiceDirectiveV2, musicalDirective: MusicalVoiceDirective }`
  - `cast`: Speaker-to-Kokoro/Piper voice map
  - `dialogueScript`: Multi-line script formatted directly for `voice-soundboard-mcp` dialogue tools

---

## Structured Error Envelope

Invalid inputs or forbidden cloud configurations never crash the stdio process; they return `isError: true` with:

```json
{
  "code": "DRAMATURG_TOOL_ERROR",
  "message": "Clear human-readable explanation",
  "hint": "Actionable remediation hint",
  "retryable": false
}
```
