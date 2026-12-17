# Changelog

All notable changes to `@mcptoolshop/sensor-dramaturg` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
