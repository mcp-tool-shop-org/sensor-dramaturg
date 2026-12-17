# Changelog

## [0.1.0] - 2026-12-17

### Initial Release — Evidence-Grounded Creative Dramaturg MCP Sidekick for Storyboard OS

- **12 Five-Layer Vertical Personas (`dramaturg-voice/v1.0`):** 3 contrastive roles per vertical (`quest-architect`, `grimdark-lorekeeper`, `reactive-psychologist`, `skeptical-cmo`, `launch-marshal`, `direct-response-chief`, `previs-producer`, `auteur-dp`, `trailer-cutter`, `showrunner-doctor`, `dialogue-punchup`, `table-read-director`).
- **8 C3-Safe MCP Tools with 4-Hint `ToolAnnotations`:** `dramaturg_mode_set`, `dramaturg_mode_get`, `dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_punch_up_inspector`, `dramaturg_motif_track`, `dramaturg_canon_check`, `dramaturg_table_read`.
- **Sequential Variant-Scoped Evidence Sanitizer & BWS Ranking:** Preserves newly added intra-variant frame/connection IDs without cross-variant leakage, strips hallucinated citations, ranks contrastive variants via Best-Worst Scaling (BWS), and omits `position`/`size` on `add_frame` for Storyboard OS `v1.8.0` deterministic DAG auto-layout.
- **Cross-Studio Integrations:** 4D Taste Engine canon drift checks and Voice Soundboard `ComedicVoiceDirectiveV2` (reciprocal Kokoro/VITS tempo, `[0.35, 0.78]` VITS clarity clamps, Mandarin `zf_`/`zm_` zero-pitch-shift tonal protection) + `MusicalVoiceDirective`.
