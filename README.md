# @mcptoolshop/sensor-dramaturg

<p align="center">
  <a href="https://github.com/mcp-tool-shop-org/sensor-dramaturg/actions/workflows/ci.yml"><img src="https://github.com/mcp-tool-shop-org/sensor-dramaturg/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
</p>

Evidence-grounded writers-room companion MCP server (`io.github.mcp-tool-shop-org/sensor-dramaturg`) for **Storyboard OS** across RPG, Marketing, Cinematic, and Screenplay verticals.

Pairs directly with `@storyboard-os/mcp` (`v1.8.0+`):
1. Slice a bounded causal cone via `storyboard_inspect_subgraph`.
2. Critique, pitch contrastive variants, audit 4D canon drift, or generate Voice Soundboard table-reads via `@mcptoolshop/sensor-dramaturg`.
3. Submit `patchProposal` 1:1 into `storyboard_propose_patch` for side-by-side human review in `PatchReviewDrawer` (Feature Pass C3 — zero direct pack mutation).

---

## Features

- **12 Five-Layer Vertical Personas (`dramaturg-voice/v1.0` — Psyche, Theme, Rhetoric, Delivery, Stance):**
  - **RPG:** `quest-architect`, `grimdark-lorekeeper`, `reactive-psychologist`
  - **Marketing:** `skeptical-cmo`, `launch-marshal`, `direct-response-chief`
  - **Cinematic:** `previs-producer`, `auteur-dp`, `trailer-cutter`
  - **Screenplay:** `showrunner-doctor`, `dialogue-punchup`, `table-read-director`
- **8 C3-Safe MCP Tools with 4-Hint `ToolAnnotations` (`openWorldHint: false`, `destructiveHint: false`):**
  - `dramaturg_mode_set` / `dramaturg_mode_get` — Configure active vertical, ensemble personas, `AUTONOMY` (`0..3`), and canon bundle.
  - `dramaturg_critique_subgraph` — Multi-persona causal-cone critique with server-side hallucination stripping.
  - `dramaturg_pitch_variants` — Pitches `2..4` genuinely distinct Feature Pass C3 variants ranked via Best-Worst Scaling (BWS), preserving intra-variant newly added IDs (`introduced_in_variant`) without cross-variant leakage and omitting `position`/`size` so Storyboard OS's deterministic DAG auto-layout places nodes collision-free.
  - `dramaturg_punch_up_inspector` — Enriches deep domain `content.*` inspector fields while keeping card titles (`<=80` chars) and summaries (`<=140` chars) strictly single-line (Feature Pass C2).
  - `dramaturg_motif_track` — Audits setup-echo-payoff arcs to detect dangling setups and unearned payoffs.
  - `dramaturg_canon_check` — 4D Taste Engine canon drift scoring (`doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness`, `thematicPayoff`) with harmonic-penalized composite gates.
  - `dramaturg_table_read` — Emits `ComedicVoiceDirectiveV2` (reciprocal Kokoro `speed` ↔ VITS `length_scale`, `[0.35, 0.78]` VITS clarity clamps, Mandarin `zf_`/`zm_` zero-pitch-shift tonal protection), `MusicalVoiceDirective`, and drop-in `cast` + `dialogueScript` for `@mcptoolshop/voice-soundboard-mcp`.
- **Zero-Cloud-Spend Local Inference:** Runs deterministically out of the box (`$0.00`) or over a local loopback Ollama daemon (`SENSOR_DRAMATURG_PROVIDER=ollama`); metered `:cloud` / `ollama.com` endpoints are rejected in code (`CLOUD_ENDPOINT_FORBIDDEN`).

---

## Quick Start

```bash
# Run over stdio as an MCP server
npx -y @mcptoolshop/sensor-dramaturg

# Optional: enable local loopback Ollama generation
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

### Local Development

```bash
npm install
npm run verify   # typecheck + build + check:version-sync + Vitest V8 coverage
```

Requirements: Node.js >= 22.13.0.

---

## Security & Trust Model

- **Stdio transport only:** No HTTP listeners, no ambient filesystem writes, no telemetry, and zero external cloud calls (`openWorldHint: false`).
- **Feature Pass C3 authority preserved:** `@mcptoolshop/sensor-dramaturg` never reads or mutates `.storyboard.json` Project Packs on disk; it operates purely in memory on `InspectedSubgraph` payloads and returns C3 `StoryboardPatchProposal` envelopes for explicit human review.
- See [`SECURITY.md`](SECURITY.md) for vulnerability reporting and full trust boundaries.

## License

MIT © [MCP Tool Shop](https://mcp-tool-shop.github.io/)
