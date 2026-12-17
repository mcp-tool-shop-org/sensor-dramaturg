---
title: MCP Tool Reference
description: Complete schema, dynamic annotation, and output reference for all 11 Sensor Dramaturg v0.2.0 MCP tools.
sidebar:
  order: 5
---

All 11 tools on `@mcptoolshop/sensor-dramaturg` declare complete 4-hint MCP `ToolAnnotations` (`readOnlyHint`, `destructiveHint: false`, `idempotentHint: true`, and dynamic `openWorldHint` reflecting whether a cloud provider/embedder is active) and return typed `structuredContent`.

---

## Tool Matrix (11 Tools)

| Tool | `readOnlyHint` | `destructiveHint` | `idempotentHint` | `openWorldHint` (`deterministic`/`ollama` → `neon`/`colab`) |
|---|:---:|:---:|:---:|:---:|
| `dramaturg_mode_set` | `false` | `false` | `true` | `false` |
| `dramaturg_mode_get` | `true` | `false` | `true` | `false` |
| `dramaturg_status` | `true` | `false` | `true` | `false` → `true` |
| `dramaturg_critique_subgraph` | `true` | `false` | `true` | `false` → `true` |
| `dramaturg_pitch_variants` | `true` | `false` | `true` | `false` → `true` |
| `dramaturg_punch_up_inspector` | `true` | `false` | `true` | `false` → `true` |
| `dramaturg_motif_track` | `true` | `false` | `true` | `false` |
| `dramaturg_canon_check` | `true` | `false` | `true` | `false` → `true` |
| `dramaturg_table_read` | `true` | `false` | `true` | `false` |
| `dramaturg_nexus_ingest` | `false` | `false` | `true` | `false` → `true` (cloud embedder) |
| `dramaturg_nexus_query` | `true` | `false` | `true` | `false` → `true` (cloud embedder) |

---

## Session & Diagnostics

- **`dramaturg_mode_set`**: Configure `domainId`, `personaIds` (`1..4`), `autonomy` (`0..3`), `forceLocalOnly` (triggers `notifications/tools/list_changed`), and `canonBundle`.
- **`dramaturg_mode_get`**: Inspect current `DramaturgSessionState`, active provider/model/embedder, and all 12 personas with their disjoint Kokoro & Piper voice IDs.
- **`dramaturg_status`**: Report 4-provider posture, circuit-breaker states (`neonOpen`, `colabOpen`, `ollamaOpen`), Gemini Decisions/Embedding configuration, Colab CU usage snapshot, Nexus workspace status, and optional `probeLive: true` reachability check.

## Dramaturgical Critique, Pitching & Canon

- **`dramaturg_critique_subgraph`**: Multi-persona diagnostic findings (`structural_risk`, `pacing_drag`, `gate_deadlock`, `craft_note`) over an `InspectedSubgraph` with server-side hallucinated-citation stripping and persona `forbiddenSources` scrubbing.
- **`dramaturg_pitch_variants`**: Pre-tests candidate variants on a shadow subgraph against Taste Engine `must_not` canon blockers (`vetoedCanonVariantIds`), backfills taboo-clean repair variants if needed, ranks `2..4` distinct alternatives via Active Best-Worst Scaling (`bwsMethod: "deterministic-jaccard" | "gemini-decisions-active"`), and emits a C3 `patchProposal` (`kind: "storyboard-patch-proposal"`, `schemaVersion: 1`).
- **`dramaturg_punch_up_inspector`**: Rewrites deep `content.*` fields and C2-safe single-line `suggestedTitle` (`<= 80`) / `suggestedSummary` (`<= 140`) for a specific `frameId`.
- **`dramaturg_motif_track`**: Audits setup → echo → payoff progression across frames (`resolved`, `dangling_setup`, `unearned_payoff`, `closureRatio`).
- **`dramaturg_canon_check`**: Evaluates `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness`, and `thematicPayoff` with harmonic weakest-dimension penalties and optional 0-output-token Gemini Decisions API rubric calibration (`gemini-decisions-4d`).

## Voice Soundboard & OTIO Table Reads

- **`dramaturg_table_read`**: Emits `cues[]` (`ComedicVoiceDirectiveV2` + `MusicalVoiceDirective`, `ssmlValid`, `estimatedDurationSeconds`), `SHIP_LIMITS`-safe `batches[]` (`<= 11,500` chars / `<= 50` cues), an OpenTimelineIO (`Timeline.1`) dual-dialogue reference timeline (`A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`), `pacingOverruns[]`, and a 2-variant C3 `pacingPatchProposal` (`var-expand-shot-timing` vs `var-trim-dialogue-economy`).

## Cross-Domain Dramaturg Nexus

- **`dramaturg_nexus_ingest`**: Indexes `subgraph`, `canonBundle`, or explicit cross-domain `nodes[]` (`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`) and `edges[]` (7 typed predicates) into `<workspace>/.dramaturg-nexus/nexus.sqlite`, returning a SHA-256 `NexusReceipt` and `contradictions[]` (`dryRun: true` supported in read-only mode).
- **`dramaturg_nexus_query`**: Runs hybrid SQLite FTS5 BM25 + 768-dim `Float32Array` cosine Reciprocal Rank Fusion (`k=60`) weighted by `PersonaNexusOverlay` and pre-filtered in SQL `WHERE` against `forbiddenSources` spoiler seawalls.

---

## Structured Category B Error Envelope

Errors never crash the stdio process; tools return `isError: true` with actionable hints:

```json
{
  "ok": false,
  "error": {
    "code": "WORKSPACE_NOT_CONFIGURED",
    "message": "No workspace directory configured for Dramaturg Nexus.",
    "hint": "Pass --workspace <dir> on the CLI or set SENSOR_DRAMATURG_WORKSPACE to an existing project directory.",
    "retryable": false
  }
}
```
