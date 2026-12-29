# Changelog

All notable changes to `@mcptoolshop/sensor-dramaturg` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.1] - 2026-12-29

### Nexus Canonical IDs & Spoiler Seawall, Stdio Lifecycle & Server Contracts, Deterministic Test & CI Hardening

- **Unified Nexus Canonical IDs & Subgraph Spoiler Seawall (`#26`):**
  - Added shared canonical ID builders in `src/nexus/ids.ts` and routed both `src/nexus/store.ts` and `src/nexus/workspaceIngest.ts` through them so World Forge zones (`wf:zone:<zoneId>`), Taste Engine canon rules (`canon:<ruleId>`), and frame/subnode vertices deduplicate cleanly across mixed ingestion orders without letting synthetic stubs overwrite richer `.wfproject.json` records.
  - Closed the subgraph spoiler bypass by isolating unprefixed `authorOnlyNotes` into `spoiler_author_only` child nodes (`sourceTag: 'rpg:authorOnlyNotes'`), stripping confidential keys from non-restricted parent vertices, enforcing monotonic visibility-tier promotion so explicit `'public'` / `'public_safe'` metadata never downgrades restricted nodes, and blocking forbidden metadata keys at query time (`src/nexus.spoiler-seawall.test.ts`).
- **CLI Write-Permission Fallback, Idempotent Stdio Teardown, Guarded `mode_get` & Shared Zod Contracts (`#21`):**
  - Preserved `SENSOR_DRAMATURG_ALLOW_WRITE=true` when `--allow-write` is omitted (`src/cli.ts`), aligned `dramaturg_status` unconfigured fallback, synced `annotations.openWorldHint` across all 7 cloud tools inside `dramaturg_mode_set` with a single `notifications/tools/list_changed`, and wrapped `dramaturg_mode_get` in `try/catch` (`src/server.ts`).
  - Added idempotent stdio EOF / `transport.onclose` / `SIGINT` / `SIGTERM` lifecycle teardown invoking `shutdownColabIfOwned()` and `server.close()` cleanly without stdout corruption.
  - Derived `InspectedSubgraphInput` and sub-types from shared Zod schemas in `src/contracts/boundary.ts`, eliminating all `as unknown as` double-casts in `src/server.ts` (`src/cli-server-contracts.test.ts`).
- **Deterministic Test Mechanics, VEX Packaging & Site CI Hardening (`#20`):**
  - Removed in-test `tsc` builds, replaced hardcoded loopback ports and flaky wall-clock timing checks with ephemeral `127.0.0.1:0` sockets and deterministic structural assertions across `src/v020.test.ts`, `src/dramaturg.test.ts`, and `dogfood/saltglass/saltglass.dogfood.test.ts`, and passed the full 100k SSML input into `validateSsmlLiteLinear`.
  - Packed `vex/openvex.json` into the published npm tarball (`"files"`), added `/site` to `.github/dependabot.yml`, expanded `.github/workflows/pages.yml` probes and `pa11y` checks to cover all 7 handbook routes, and pinned transitive `domutils`/`postcss-selector-parser`/`css-what` overrides in `site/package.json` (`0` high audit advisories).

## [0.3.0] - 2026-12-17

### Project Saltglass Multi-Vertical Dogfood Hardening — Direct Workspace Ingestion, Binary Merkle Receipts, 6-Stage Homoglyph Normalizer, Pre-BWS Veto Diagnostics & Dual-Engine 18/18 Roster

- **Direct Workspace Artifact Decomposition & 4-Tier SQL Visibility Seawalls (`src/nexus/`):**
  - Extended `dramaturg_nexus_ingest` (`artifactPaths`) with schema-driven `decomposeWorkspaceArtifacts` (`src/nexus/workspaceIngest.ts`) over `.storyboard.json` Project Packs (RPG, Screenplay, Cinematic, Marketing — isolating confidential `authorOnlyNotes` into `:note_<i>` and NDA `vfxRequirements` into `:vfx_<i>` child vertices), World Forge `v1.1.0` `.wfproject.json` spatial worlds, and frozen Taste Engine canon bundles, plus deduplicated canonical `state:*` / `claim:*` anchor vertices and `nexus_state_facts` tuples.
  - Added indexed 4-tier `visibility_tier` (`public_safe`, `internal_production`, `spoiler_author_only`, `nda_confidential`) pre-filtered inside SQLite `WHERE` predicates prior to FTS5 BM25 and 768-dim `Float32Array` cosine ranking so Marketing personas (`skeptical-cmo`, `launch-marshal`, `direct-response-chief`) receive contiguous rank denominators with zero spoiler/NDA side-channel gaps.
  - Added symmetric 12-decimal IEEE-754 Reciprocal Rank Fusion (`src/nexus/rrf.ts`, `1e-12` epsilon) with deterministic bytewise UTF-8 `nodeId` tie-breaking, domain-separated binary Merkle SHA-256 receipts (`merkleRootSha256`), and 3-chain stateful cross-domain contradiction detection (`STATE_LIFECYCLE_DEADLOCK`, `PROP_STATE_CONFLICT`, `UNBACKED_CLAIM_NDA_COLLISION`).
- **6-Stage $O(N)$ Homoglyph & Provenance Outbound Confidentiality Normalizer (`src/providers/confidentialityNormalizer.ts`):**
  - Added module-static `Uint16Array(65536)` zero-width/bidi/combining-mark stripper and Cyrillic/Greek confusable folder (`< 2.0 ms` on 100 KB inputs via SIMD `TextDecoder('utf-16le')` and lazy context-bounded leetspeak folding), iterative structured provenance scanning, and typed `confidentialityCode` (`CONFIDENTIAL_SPOILER_FIELD`, `HOMOGLYPH_CONFIDENTIAL_MATCH`, `CONFIDENTIAL_VISIBILITY_TIER`, `CRM_SEGMENT_LEAK`, `EMBARGO_MARKER`, `PII_DETECTED`, `SECRET_DETECTED`).
- **Pre-BWS Raw Candidate Hard-Veto, Pairwise Jaccard Matrix & Balanced BWS (`src/integrations/tasteEngine.ts`, `src/bws.ts`, `src/engine.ts`):**
  - Added `validateRawCandidatePreBws` running strictly before C2 truncation and before BWS ranking (`0` Gemini Decisions API calls burned on vetoed decoys), reporting `vetoedVariants[]` across `CANON_MUST_NOT_VIOLATION`, `TABLETOP_DRIFT_TERM`, and `C2_CARD_PROSE_VIOLATION`, alongside `computePairwiseJaccardMatrix` and zero-sum `scoreExplicitBwsTuples`.
- **Dual-Engine 18/18 Zero-Collision Voices, 6-Ceiling `SHIP_LIMITS` Partitioner & Zero-Instancing OTIO (`src/integrations/voiceSoundboard.ts`):**
  - Verified zero collisions across both Kokoro AND Piper VITS catalogs (`12` dramaturg personas + `4` spares strictly disjoint from `sensor-humor`'s `6` Kokoro and `6` Piper voices), added reciprocal `lengthScale -> kokoroSpeed` conversion, upgraded `partitionCuesIntoShipBatches` to slice strictly along scene boundaries across all 6 `SHIP_LIMITS` ceilings, guaranteed zero object instancing across OTIO `Timeline.1` (`Clip.1` + `Filler.1` dual-dialogue offsets/holds at 24 fps), and added cross-domain `shotBudgets` J-cut `pacingPatchProposal` generation.
- **84-Entity Project Saltglass Dogfood Suite (`dogfood/saltglass/`):**
  - Added the 6-file *Project Saltglass (The Saltglass Bell)* multi-vertical seed corpus (`84` entities, `manifest.json`) and end-to-end Phase 1–4 verification suite (`npm run dogfood:saltglass`, excluded from npm tarball `"files"`).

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
