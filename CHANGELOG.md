# Changelog

All notable changes to `@mcptoolshop/sensor-dramaturg` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-12-17

### Cross-Domain Dramaturg Nexus, 4-Provider Architecture (Google Gemini 4 + Colab + Ollama), 18/18 Voice Soundboard & Tool Compass

- **4-Provider Inference & Embedding Architecture (`src/providers/`):**
  - Added Google Gemini 4 Interactions API (`SENSOR_DRAMATURG_PROVIDER=neon`, aliases `gemini` / `google`, default `gemini-4-neon`, supporting `gemini-4-carbon`, `gemini-4-hydrogen`, and `gemini-3.5-flash-lite` with automatic legacy model upgrades, `store: false` privacy default, TLS guard, per-tool `16_384` `NEON_TOOL_BUDGETS`, model-aware `thinking_level` clamping, and 1-shot step-down retry to `32_768` on `status: "incomplete"`).
  - Added 0-output-token calibrated Google Gemini Decisions API (`POST /v1beta/decisions`, `gemini-decision-1`) for Active Best-Worst Scaling (`rankVariantsWithActiveBws`) and 4D Taste Engine canon evaluation, plus `gemini-embedding-2` (768-dim L2-normalized) and NPU (`127.0.0.1:11491`) / Ollama (`:11434`) vector embedders.
  - Added Google Colab Compute Units provider (`SENSOR_DRAMATURG_PROVIDER=colab` via `@mcptoolshop/colab-compute@^0.2.0`, default `L4,T4` fallback chain, 3-stop-reason `capCu` / `wallMs` / orphan-VM teardown compensator `shutdownColabIfOwned`).
  - Added linear-time $O(N)$ Outbound Confidentiality Gate (`src/providers/confidentiality.ts`) blocking `CONFIDENTIAL_TAG_KEYS`, `EMBARGO UNTIL` markers, API secret prefixes, and PII before any cloud socket opens (`degradedReason: "confidentiality-blocked"`), plus zero-hijack default `deterministic` mode and 3-failure host circuit breakers.
- **Cross-Domain Dramaturg Nexus (`src/nexus/`):**
  - Added `WorkspaceSandbox` (`fs.realpathSync` confinement to `--workspace` + `--allow-write` opt-in) and `node:sqlite` (`DatabaseSync` WAL + FTS5 + `PRAGMA trusted_schema = OFF`) + pure-TS 768-dim `Float32Array` Reciprocal Rank Fusion (`k=60`) across 6 studio domains (`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`) and 7 typed edge predicates.
  - Added 12 `PersonaNexusOverlay` configurations pre-filtering `forbiddenSources` in SQL `WHERE` (`0.0%` Marketing spoiler leakage verified under `fast-check`), SHA-256 `NexusReceipt` provenance ledger, and cross-domain contradiction detection (`dead_or_absent_speaker`, `spoiler_boundary_collision`, `unbacked_marketing_claim`, `zone_continuity_mismatch`).
- **Voice Soundboard Core `v1.3.0`, 18/18 Zero-Collision Voices & OTIO Pacing Loop (`src/integrations/voiceSoundboard.ts`):**
  - Adopted `@mcptoolshop/voice-soundboard-core@^1.3.0` (`APPROVED_VOICE_IDS`, `SHIP_LIMITS`, linear-time `parseSsmlLite`, `isMandarinTonalVoice`) and locked a 12-persona Kokoro + Piper voice table 100% disjoint from `sensor-humor`'s 6 voices (`18/18` unique approved voices).
  - Added `SHIP_LIMITS` `batches[]` scene partitioner (`<= 11,500` chars / `<= 50` cues), OpenTimelineIO (`Timeline.1`) dual-dialogue audio tracks (`A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`), shot-duration pacing overrun detection emitting a 2-variant Feature Pass C3 `pacingPatchProposal`, and loopback `:11435` SSRF guard.
- **11 MCP Tools, Pre-BWS Canon Hard-Veto, Tool Compass CLI & OSPS Baseline Level 3:**
  - Expanded MCP surface from 8 to 11 tools (`+ dramaturg_status`, `dramaturg_nexus_ingest`, `dramaturg_nexus_query`) with dynamic `openWorldHint` and `sendToolListChanged()`, added shadow-subgraph Taste Engine canon hard-veto before BWS ranking, added `sensor-dramaturg compass` (`writers-room`, `creative-worlds`, `solo`, `full-studio`), and added OSPS L3 `SUPPORT.md`, `vex/openvex.json`, `.github/security-insights.yml`, CycloneDX SBOM, and `SHA256SUMS.txt`.

## [0.1.1] - 2026-12-17

### Full Treatment — Brand Identity, 8-Language READMEs, Landing Page & 7-Page Starlight Handbook

- **Brand Identity (`mcp-tool-shop-org/brand#144`):** Added official `SENSOR — DRAMATURG —` brand mark (`logos/sensor-dramaturg/readme.png`) and transparent Starlight navbar emblem.
- **Landing Page & 7-Page Starlight Handbook (`@mcptoolshop/site-theme@2.3.0`):** Added Astro 7 landing page, 7-page searchable Starlight Handbook (`Welcome`, `Getting Started`, `Vertical Personas`, `Workflows & Usage`, `Configuration & Local Inference`, `MCP Tool Reference`, `Architecture & Security`) with Pagefind search index, and SHA-pinned GitHub Pages workflow with `pa11y@9.1.1 --standard WCAG2AA` accessibility verification.
- **8-Language Documentation (`polyglot-mcp`):** Added localized `README.{ja,zh,es,fr,hi,it,pt-BR}.md` alongside finalized English `README.md`.
- **Governance, Coverage & Catalog:** Expanded `SHIP_GATE.md` (`30/30` `shipcheck@1.0.10` `100%`) and `SCORECARD.md` (`50/50`), wired Codecov OIDC coverage uploads + `codecov.yml` and PR `site/` build verification in `ci.yml`, set GitHub repository metadata/topics, and registered `mcp-tool-shop-org/sensor-dramaturg` in `repo-knowledge`.

## [0.1.0] - 2026-12-17

### Initial Release — Evidence-Grounded Creative Dramaturg MCP Sidekick for Storyboard OS

- **12 Five-Layer Vertical Personas (`dramaturg-voice/v1.0`):** 3 contrastive roles per vertical (`quest-architect`, `grimdark-lorekeeper`, `reactive-psychologist`, `skeptical-cmo`, `launch-marshal`, `direct-response-chief`, `previs-producer`, `auteur-dp`, `trailer-cutter`, `showrunner-doctor`, `dialogue-punchup`, `table-read-director`).
- **8 C3-Safe MCP Tools with 4-Hint `ToolAnnotations`:** `dramaturg_mode_set`, `dramaturg_mode_get`, `dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_punch_up_inspector`, `dramaturg_motif_track`, `dramaturg_canon_check`, `dramaturg_table_read`.
- **Sequential Variant-Scoped Evidence Sanitizer & BWS Ranking:** Preserves newly added intra-variant frame/connection IDs without cross-variant leakage, strips hallucinated citations, ranks contrastive variants via Best-Worst Scaling (BWS), and omits `position`/`size` on `add_frame` for Storyboard OS `v1.8.0` deterministic DAG auto-layout.
- **Cross-Studio Integrations:** 4D Taste Engine canon drift checks and Voice Soundboard `ComedicVoiceDirectiveV2` (reciprocal Kokoro/VITS tempo, `[0.35, 0.78]` VITS clarity clamps, Mandarin `zf_`/`zm_` zero-pitch-shift tonal protection) + `MusicalVoiceDirective`.
