# AGENTS.md — `@mcptoolshop/sensor-dramaturg`

Operating contract for coding agents contributing to `mcp-tool-shop-org/sensor-dramaturg`.

## Scope & Authority Boundaries

- **Pure in-memory stdio MCP companion:** `@mcptoolshop/sensor-dramaturg` operates exclusively in memory over `InspectedSubgraph` payloads from `@storyboard-os/mcp` (`storyboard_inspect_subgraph`). Never add tools or code paths that read, write, or mutate `.storyboard.json` Project Packs on disk.
- **Feature Pass C2 & C3 invariants:**
  - **C2 (Glanceable cards):** Frame `title` (`<= 80` chars) and `summary` (`<= 140` chars) must remain single-line and control-character-free (`src/safety.ts`). Rich prose belongs in `content.*` (`update_frame_content`).
  - **C3 (Contrastive human-gated patches):** Structural pitches must return `2..4` genuinely distinct variants (`dramaturg_pitch_variants`) omitting `position` and `size` on `add_frame` so `@storyboard-os/core` `hydratePatchProposalLayout` computes collision-free 8px-snapped coordinates.
- **Zero cloud spend & loopback confinement (`src/ollama.ts`):** `CLOUD_ENDPOINT_FORBIDDEN` blocks `:cloud` / `-cloud` model tags, `ollama.com`, and non-loopback hosts unless `SENSOR_DRAMATURG_ALLOW_LAN=true`. Never weaken this guard.
- **Mandarin tonal protection (`src/integrations/voiceSoundboard.ts`):** Kokoro Mandarin voices (`zf_*`, `zm_*`) must always clamp `pitchShiftSemitones` to `0`.

## Verification Gates (Required Before Any Commit or Tag)

```bash
npm run verify                             # tsc --noEmit + build + check:version-sync + Vitest V8 (>=80% branch, >=90% stmt)
cd site && npm run build                   # Astro landing page + 7-page Starlight handbook + Pagefind index
npx @mcptoolshop/shipcheck@1.0.10 audit    # 30/30 Ship Gate audit
npx @mcptoolshop/site-theme@2.3.0 front-door verify --out .
```

## Version Synchronization

`package.json`, `src/version.ts`, and both version fields in `server.json` must match on every bump (`npm run check:version-sync`).
