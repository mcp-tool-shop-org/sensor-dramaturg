<p align="center">
  <a href="README.md">English</a> | <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/mcp-tool-shop-org/brand/main/logos/sensor-dramaturg/readme.png" width="400" alt="sensor-dramaturg" />
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@mcptoolshop/sensor-dramaturg"><img src="https://img.shields.io/npm/v/@mcptoolshop/sensor-dramaturg?label=npm&color=cb3837" alt="npm version" /></a>
  <a href="https://github.com/mcp-tool-shop-org/sensor-dramaturg/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mcp-tool-shop-org/sensor-dramaturg/ci.yml?branch=main&label=CI" alt="CI" /></a>
  <a href="https://github.com/mcp-tool-shop-org/sensor-dramaturg/actions/workflows/codeql.yml"><img src="https://img.shields.io/github/actions/workflow/status/mcp-tool-shop-org/sensor-dramaturg/codeql.yml?branch=main&label=CodeQL" alt="CodeQL" /></a>
  <a href="https://github.com/mcp-tool-shop-org/sensor-dramaturg/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="https://mcp-tool-shop-org.github.io/sensor-dramaturg/"><img src="https://img.shields.io/badge/landing-page-7c3aed" alt="Landing Page" /></a>
</p>

Evidence-grounded writers-room companion MCP server (`io.github.mcp-tool-shop-org/sensor-dramaturg`) for **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)** across **RPG**, **Marketing**, **Cinematic**, and **Screenplay** verticals.

`sensor-dramaturg` gives your LLM a disciplined dramaturgical ensemble — 12 five-layer vertical personas, Best-Worst Scaling (BWS) contrastive variant pitching, 4D Taste Engine canon drift checks, and Voice Soundboard table-read directives — while strictly preserving Storyboard OS Feature Pass C2 (glanceable cards) and Feature Pass C3 (human-gated contrastive patch review).

---

## How It Pairs with Storyboard OS (`v1.8.0+`)

1. **Inspect a bounded causal cone:** Call `storyboard_inspect_subgraph` on `@storyboard-os/mcp` to slice a token-efficient $k$-hop window with its full-board `canonicalBoardDigest`.
2. **Critique, pitch, audit canon, or table-read:** Pass that `subgraph` into `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`).
3. **Review side-by-side in the browser:** Feed the returned `patchProposal` 1:1 into `storyboard_propose_patch` (`@storyboard-os/mcp`). Storyboard OS hydrates deterministic 8px-snapped DAG coordinates and surfaces the queued `.storyboard-patch.json` live in `PatchReviewDrawer` via `"Link Folder"` — zero direct pack mutation.

---

## Features

- **12 Five-Layer Vertical Personas (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
  - **RPG:** `quest-architect` (branching agency & fail-forward locks), `grimdark-lorekeeper` (faction scarcity & world cost), `reactive-psychologist` (companion memory & moral friction)
  - **Marketing:** `skeptical-cmo` (proof before hype & claim hygiene), `launch-marshal` (forward-DAG critical path & gate ownership), `direct-response-chief` (hook-to-CTA friction removal)
  - **Cinematic:** `previs-producer` (coverage economy & production risk), `auteur-dp` (eyeline geometry, lens grammar & visual transitions), `trailer-cutter` (cold-open escalation & button cuts)
  - **Screenplay:** `showrunner-doctor` (act turns, B-story collisions & structural propulsion), `dialogue-punchup` (subtext sharpening & tactic shifts), `table-read-director` (breath pacing, dual dialogue & vocal contrast)
- **8 C3-Safe MCP Tools with 4-Hint `ToolAnnotations` (`openWorldHint: false`, `destructiveHint: false`):**
  - Every citation is stripped against `subgraph.frames` / `subgraph.connections` on the server; `dramaturg_pitch_variants` tracks newly minted frame and connection IDs sequentially per variant (`introduced_in_variant`) with zero cross-variant ID leakage.
- **Best-Worst Scaling (BWS) Contrastive Ranking:** Scores `2..4` structural alternatives across operation-kind Jaccard divergence, target-frame divergence, topology delta, and persona stance orthogonality.
- **4D Taste Engine Canon Drift Scoring:** Evaluates `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness`, and `thematicPayoff` with a harmonic weakest-dimension penalty (`pass | warn | block`).
- **Voice Soundboard Table-Read Directives:** Emits `ComedicVoiceDirectiveV2` (reciprocal Kokoro `speed` ↔ Piper VITS `length_scale`, `[0.35, 0.78]` VITS clarity clamps, Mandarin `zf_`/`zm_` zero-pitch-shift tonal protection), `MusicalVoiceDirective`, and drop-in `cast` + `dialogueScript` for `@mcptoolshop/voice-soundboard-mcp`.
- **Zero-Cloud-Spend Local Inference:** Runs deterministically out of the box (`$0.00`, zero network calls) or against a local loopback Ollama daemon (`SENSOR_DRAMATURG_PROVIDER=ollama`); metered `:cloud` tags and `ollama.com` hosts are hard-blocked (`CLOUD_ENDPOINT_FORBIDDEN`).

---

## Quick Start

### Run via `npx` (MCP Client Configuration)

```json
{
  "mcpServers": {
    "storyboard": {
      "command": "npx",
      "args": ["-y", "@storyboard-os/mcp", "--workspace", "/path/to/packs", "--allow-write"]
    },
    "dramaturg": {
      "command": "npx",
      "args": ["-y", "@mcptoolshop/sensor-dramaturg"],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

Or generate a progressive **Tool Compass (`v2.6.0+`)** gateway config bundling `storyboard`, `dramaturg`, `world`, `voice`, and `humor`:

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

### Enable Local Loopback Ollama (`$0.00` GPU/CPU Inference)

```bash
ollama pull qwen2.5:7b
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

---

## MCP Tools Reference (8 Tools)

| Tool | Read-Only | Idempotent | Purpose |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Set active vertical (`rpg`, `marketing`, `cinematic`, `screenplay`), ensemble personas (`1..4`), `autonomyLevel` (`0..3`), and canon bundle |
| `dramaturg_mode_get` | `true` | `true` | Inspect active session configuration, selected personas, and local inference provider status |
| `dramaturg_critique_subgraph` | `true` | `true` | Run multi-persona diagnostic notes over an `InspectedSubgraph` with server-side citation verification |
| `dramaturg_pitch_variants` | `true` | `false` | Pitch `2..4` BWS-ranked contrastive `StoryboardPatchProposal` variants (omitting `position`/`size` for Storyboard OS DAG auto-layout) |
| `dramaturg_punch_up_inspector` | `true` | `false` | Enrich deep `content.*` inspector fields (`update_frame_content`) while keeping C2 card `title` (`<=80`) and `summary` (`<=140`) glanceable |
| `dramaturg_motif_track` | `true` | `true` | Audit setup → echo → payoff trajectories across frames to surface dangling setups and unearned payoffs |
| `dramaturg_canon_check` | `true` | `true` | Score 4D Taste Engine canon coherence against doctrine keywords, banned tropes, and required terminology |
| `dramaturg_table_read` | `true` | `true` | Generate Voice Soundboard `ComedicVoiceDirectiveV2`, `MusicalVoiceDirective`, `cast`, and `dialogueScript` cues |

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` (zero-IO rule synthesizer) or `ollama` (local loopback daemon with automatic deterministic fallback) |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | Local Ollama model tag (tags containing `:cloud` or `-cloud` are rejected) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Local Ollama endpoint (restricted to `127.0.0.1`, `localhost`, `[::1]` unless `SENSOR_DRAMATURG_ALLOW_LAN=true`) |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | Set `true` to permit private LAN Ollama hosts (`ollama.com` remains forbidden) |

---

## Security & Threat Model

- **Data touched:** Only in-memory JSON tool arguments (`InspectedSubgraph`, canon strings, and session persona settings) received over `stdio` JSON-RPC (`>= Node.js 22.13.0`).
- **Data NOT touched:** Zero `.storyboard.json` Project Pack reads or writes on disk, zero environment secret harvesting, zero browser/cookie access, and zero external cloud API calls.
- **No telemetry:** `@mcptoolshop/sensor-dramaturg` emits zero telemetry, analytics, or crash-reporting beacons.
- **Safety & Confinement:** 6-stage NFKC/homoglyph/control-char text safety floor, server-side hallucinated-ID stripping, C2 single-line length clamping, and C3 human-gated patch proposals. See [`SECURITY.md`](SECURITY.md) for full assurance boundaries and vulnerability reporting.

---

## Development

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage
npm pack --dry-run    # inspect published tarball surface
```

## License

MIT — Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
