# AGENTS.md — `@mcptoolshop/sensor-dramaturg`

Operating contract for coding agents contributing to `mcp-tool-shop-org/sensor-dramaturg`.

## Scope & Authority Boundaries

- **Feature Pass C3 non-mutation companion:** `@mcptoolshop/sensor-dramaturg` never reads, writes, or mutates `.storyboard.json` Project Packs on disk. Optional Dramaturg Nexus persistence (`dramaturg_nexus_ingest` / `dramaturg_nexus_query`) writes strictly to `<workspace>/.dramaturg-nexus/nexus.sqlite` inside `WorkspaceSandbox` (`fs.realpathSync` confinement) and only when `--workspace <dir>` and `--allow-write` are explicitly passed.
- **Feature Pass C2 & C3 invariants:**
  - **C2 (Glanceable cards):** Frame `title` (`<= 80` chars) and `summary` (`<= 140` chars) must remain single-line and control-character-free (`src/safety.ts`). Rich prose belongs in `content.*` (`update_frame_content`).
  - **C3 (Contrastive human-gated patches):** Structural pitches must return `2..4` genuinely distinct variants (`dramaturg_pitch_variants`) pre-vetted against Taste Engine `must_not` canon blockers and omitting `position` and `size` on `add_frame` so `@storyboard-os/core` `hydratePatchProposalLayout` computes collision-free 8px-snapped coordinates.
- **4-Provider hygiene & Confidentiality Gate (`src/providers/`, `src/ollama.ts`):**
  - Default provider is `deterministic` (`openWorldHint: false`, `0` sockets); ambient `GEMINI_API_KEY` / `GOOGLE_API_KEY` must never hijack local execution.
  - `CLOUD_ENDPOINT_FORBIDDEN` blocks `:cloud` / `-cloud` Ollama model tags, `ollama.com`, and non-loopback Ollama hosts unless `SENSOR_DRAMATURG_ALLOW_LAN=true`.
  - Every `neon` (Google Gemini 4 Interactions / Decisions / `gemini-embedding-2`) and `colab` (`@mcptoolshop/colab-compute`) outbound call must pass `checkOutboundConfidentiality()` ($O(N)$ linear scan, zero polynomial regexes) before opening a socket.
- **18/18 Zero-Collision Voices & Mandarin Tonal Guard (`src/integrations/voiceSoundboard.ts`):** All 12 persona Kokoro voices must belong to `APPROVED_VOICE_IDS` from `@mcptoolshop/voice-soundboard-core`, remain 100% disjoint from `sensor-humor`'s 6 `MOOD_TO_KOKORO_VOICE` voices, and clamp `pitchSemitones` to `0` for `zf_*` / `zm_*` Mandarin voices.

## Verification Gates (Required Before Any Commit or Tag)

```bash
npm run verify                             # tsc --noEmit + build + check:version-sync + Vitest V8 (>=80% branch, >=90% stmt)
cd site && npm run build                   # Astro landing page + 7-page Starlight handbook + Pagefind index
npx @mcptoolshop/shipcheck@1.0.10 audit    # 30/30 Ship Gate audit
npx @mcptoolshop/site-theme@2.3.0 front-door verify --out .
```

## Version Synchronization

`package.json`, `src/version.ts`, and both version fields in `server.json` must match on every bump (`npm run check:version-sync`).
