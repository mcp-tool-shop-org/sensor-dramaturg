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

`sensor-dramaturg` gives your LLM a disciplined dramaturgical ensemble — **12 five-layer vertical personas**, **Active Best-Worst Scaling (BWS)** contrastive variant pitching with **Pre-BWS Taste Engine canon hard-vetoes**, a **4-provider inference router** (`deterministic`, local loopback `ollama`, Google Gemini 4 `neon` Interactions + Decisions + `gemini-embedding-2`, and Google Colab `colab`), a **`node:sqlite` + 768-dim RRF Cross-Domain Dramaturg Nexus**, and **22/22 zero-collision Voice Soundboard + OpenTimelineIO table reads** — while strictly preserving Storyboard OS Feature Pass C2 (glanceable cards) and Feature Pass C3 (human-gated contrastive patch review).

---

## How It Pairs with Storyboard OS (`v1.8.0+`)

1. **Inspect a bounded causal cone:** Call `storyboard_inspect_subgraph` on `@storyboard-os/mcp` to slice a token-efficient $k$-hop window with its full-board `canonicalBoardDigest`.
2. **Critique, pitch, query Nexus, audit canon, or table-read:** Pass that `subgraph` into `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`, `dramaturg_nexus_ingest`, `dramaturg_nexus_query`).
3. **Review side-by-side in the browser:** Feed the returned `patchProposal` (or table-read `pacingPatchProposal`) 1:1 into `storyboard_propose_patch` (`@storyboard-os/mcp`). Storyboard OS hydrates deterministic 8px-snapped DAG coordinates and surfaces the queued `.storyboard-patch.json` live in `PatchReviewDrawer` via `"Link Folder"` — zero direct pack mutation.

---

## Features

- **12 Five-Layer Vertical Personas (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
  - **RPG:** `quest-architect` (`bm_lewis`), `grimdark-lorekeeper` (`bm_fable`), `reactive-psychologist` (`af_sarah`)
  - **Marketing:** `skeptical-cmo` (`bf_alice`), `launch-marshal` (`am_eric`), `direct-response-chief` (`am_puck`)
  - **Cinematic:** `previs-producer` (`af_jessica`), `auteur-dp` (`af_aoede`), `trailer-cutter` (`am_onyx`)
  - **Screenplay:** `showrunner-doctor` (`bf_isabella`), `dialogue-punchup` (`af_sky`), `table-read-director` (`am_liam`)
- **4-Provider Architecture (`deterministic` | `ollama` | `neon` Google Gemini 4 | `colab` Compute Units):**
  - **Zero-hijack defaults:** Runs deterministically out of the box (`openWorldHint: false`, `0` sockets). Ambient `GEMINI_API_KEY` / `GOOGLE_API_KEY` variables never hijack local execution unless `SENSOR_DRAMATURG_PROVIDER=neon` (or `SENSOR_DRAMATURG_MODEL=gemini-*`) is explicitly set.
  - **Google Gemini 4 (`neon`):** Uses the GA Interactions API (`POST /v1beta/interactions`, `store: false` default, adaptive per-tool `thinking_level` up to `16,384` tokens with 1-shot step-down retry on `incomplete`), 0-output-token calibrated **Decisions API** (`POST /v1beta/decisions`, `gemini-decision-1`) for Active BWS and 4D canon scoring, and **`gemini-embedding-2`** (768-dim L2-normalized) for Nexus RRF.
  - **Google Colab (`colab`):** Zero-tunnel `colab exec` execution via `@mcptoolshop/colab-compute@^0.2.0` (`L4,T4` chain, 3-stop-reason `capCu`/`wallMs`/orphan-VM teardown).
  - **Outbound Confidentiality Gate:** Linear $O(N)$ scanner blocks `rpg:authorOnlyNotes`, `cinematic:unreleasedSpoiler`, `marketing:embargoed`, `screenplay:ndaLocked`, `EMBARGO UNTIL`, API secret prefixes, and PII before any cloud socket opens (`degradedReason: "confidentiality-blocked"`).
- **Cross-Domain Dramaturg Nexus (`node:sqlite` FTS5 + 768-dim `Float32Array` RRF):**
  - Connects 6 domains (`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`) and 7 edge predicates inside `<workspace>/.dramaturg-nexus/nexus.sqlite` (`WorkspaceSandbox` `fs.realpathSync` confinement).
  - Pre-filters `PersonaNexusOverlay.forbiddenSources` in SQL `WHERE` (`0.0%` Marketing spoiler leakage verified under `fast-check`), records SHA-256 `NexusReceipt` provenance, and detects cross-domain contradictions (dead/absent speakers, spoiler collisions, unbacked marketing claims, zone jumps).
- **22/22 Zero-Collision Voice Soundboard & OpenTimelineIO Pacing Loop:**
  - Powered by `@mcptoolshop/voice-soundboard-core@^1.3.0` (`APPROVED_VOICE_IDS`, `SHIP_LIMITS` `<= 11,500`-char / `<= 50`-cue `batches[]`, linear $O(n)$ `parseSsmlLite`, Mandarin `zf_`/`zm_` zero-pitch-shift guard, and `0` voice collisions across 12 Dramaturg personas, 4 table-read spares, and `sensor-humor`'s 6 mood voices).
  - Emits an OpenTimelineIO (`Timeline.1`) dual-dialogue reference timeline (`A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`) and a 2-variant Feature Pass C3 `pacingPatchProposal` whenever spoken dialogue overruns authored shot duration.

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
      "args": ["-y", "@mcptoolshop/sensor-dramaturg", "--workspace", "/path/to/packs", "--allow-write"],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

### Enable Google Gemini 4 (`neon`), Local Loopback Ollama (`ollama`), or Google Colab (`colab`)

```bash
# Google Gemini 4 Neon + Decisions API + Gemini Embedding 2 (stateless store: false by default)
GEMINI_API_KEY=... SENSOR_DRAMATURG_PROVIDER=neon SENSOR_DRAMATURG_MODEL=gemini-4-neon \
  npx -y @mcptoolshop/sensor-dramaturg --workspace ./packs

# Local Loopback Ollama ($0.00 GPU/CPU inference; :cloud tags forbidden)
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b \
  npx -y @mcptoolshop/sensor-dramaturg --workspace ./packs

# Progressive Tool Compass (v2.6.4+) gateway across writers-room or creative-worlds presets
npx -y @mcptoolshop/sensor-dramaturg compass --mode writers-room --embedder npu --workspace ./packs
```

---

## MCP Tools Reference (11 Tools)

| Tool | Read-Only | Idempotent | Purpose |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Configure active vertical, `1..4` personas, `autonomy` (`0..3`), `forceLocalOnly`, and canon bundle |
| `dramaturg_mode_get` | `true` | `true` | Inspect active session configuration, 4-provider posture, and all 12 vertical personas |
| `dramaturg_status` | `true` | `true` | Report 4-provider health, circuit breakers, Gemini Decisions/Embedding posture, Colab CU snapshot, and Nexus workspace status |
| `dramaturg_critique_subgraph` | `true` | `true` | Run multi-persona diagnostic notes over an `InspectedSubgraph` with server-side citation verification |
| `dramaturg_pitch_variants` | `true` | `true` | Pitch `2..4` Active-BWS-ranked contrastive C3 `PatchVariant` alternatives pre-vetted against Taste Engine canon blockers |
| `dramaturg_punch_up_inspector` | `true` | `true` | Enrich deep `content.*` inspector fields while keeping C2 card `title` (`<=80`) and `summary` (`<=140`) single-line |
| `dramaturg_motif_track` | `true` | `true` | Audit setup → echo → payoff trajectories across frames to surface dangling setups and unearned payoffs |
| `dramaturg_canon_check` | `true` | `true` | Score 4D Taste Engine canon coherence with optional 0-output-token Gemini Decisions API calibration |
| `dramaturg_table_read` | `true` | `true` | Generate 22/22 zero-collision Voice Soundboard directives, `SHIP_LIMITS` `batches[]`, OTIO `Timeline.1`, and C3 `pacingPatchProposal` |
| `dramaturg_nexus_ingest` | `false` | `true` | Index subgraphs and cross-domain entities into `<workspace>/.dramaturg-nexus/nexus.sqlite` (`--allow-write` or `dryRun: true`) |
| `dramaturg_nexus_query` | `true` | `true` | Hybrid FTS5 + 768-dim RRF search across 6 studio domains pre-filtered by `PersonaNexusOverlay` spoiler seawalls |

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon` (aliases `gemini`, `google`) \| `colab` |
| `SENSOR_DRAMATURG_MODEL` | provider-specific | `qwen2.5:7b` (`ollama`), `gemini-4-neon` (`neon`), or `qwen2.5:14b` (`colab`); `:cloud` tags forbidden on `ollama` |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | unset | Google Gemini API key used only when `neon` provider or embedder is explicitly selected |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | Opt-in `true` to store Gemini Interactions server-side (defaults to stateless `false`) |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | Set `off` to disable 0-output-token Gemini Decisions API (`gemini-decision-1`) BWS & 4D canon calibration |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | Google Colab GPU fallback chain (`capCu` `3.0` via `SENSOR_DRAMATURG_COLAB_CAP_CU`, `wallMs` `30m`) |
| `SENSOR_DRAMATURG_WORKSPACE` | unset | Default confined workspace directory for `.dramaturg-nexus/nexus.sqlite` (overridden by `--workspace`) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Local loopback Ollama endpoint (`ollama.com` always forbidden) |

---

## Security & Threat Model

- **Zero-hijack local defaults:** Defaults to `deterministic` (`openWorldHint: false`, `0` sockets). Cloud providers (`neon`, `colab`) never activate without explicit opt-in and pass through the linear $O(N)$ Outbound Confidentiality Gate before any socket opens.
- **Workspace confinement & C3 non-mutation:** Never mutates `.storyboard.json` Project Packs; confines `.dramaturg-nexus/nexus.sqlite` (`PRAGMA trusted_schema = OFF`) strictly inside `--workspace` via `fs.realpathSync` (`--allow-write` required for writes).
- **Supply chain & VEX:** Published via GitHub Actions OIDC Trusted Publishing with Sigstore SLSA v1 provenance, CycloneDX SBOM (`sensor-dramaturg.cdx.json`), `SHA256SUMS.txt`, and OpenVEX (`vex/openvex.json`). See [`SECURITY.md`](SECURITY.md) and [`SUPPORT.md`](SUPPORT.md).

---

## Development

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage (>=80% branch, >=90% stmt)
npm run sbom          # generate CycloneDX SBOM (sensor-dramaturg.cdx.json)
npm pack --dry-run    # inspect published tarball surface
```

## License

MIT — Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
