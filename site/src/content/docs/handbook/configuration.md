---
title: Configuration & 4-Provider Inference
description: Zero-hijack provider routing across deterministic, local Ollama, Google Gemini 4 (Neon + Decisions + Embedding 2), and Google Colab GPUs.
sidebar:
  order: 4
---

## 4-Provider Architecture

Sensor Dramaturg `v0.3.0` supports four inference providers with automatic circuit-breaker degradation to deterministic local synthesis:

| Mode | `SENSOR_DRAMATURG_PROVIDER` | Default Model | Network Activity | Behavior |
|---|---|---|---|---|
| **Deterministic** *(default)* | `deterministic` | built-in rule engine | **Zero** (`0` sockets, `openWorldHint: false`) | Instant, reproducible dramaturgical engine requiring zero external daemon, GPU, or API key |
| **Local Loopback Ollama** | `ollama` | `qwen2.5:7b` | Loopback HTTP (`127.0.0.1:11434`, `openWorldHint: false`) | Calls local Ollama (`!*:cloud` enforced) and degrades deterministically if offline |
| **Google Gemini 4 ("Neon")** | `neon` *(aliases: `gemini`, `google`)* | `gemini-4-neon` | HTTPS `generativelanguage.googleapis.com` (`openWorldHint: true`) | GA Interactions API (`store: false` default) + 0-output-token Decisions API (`gemini-decision-1`) + `gemini-embedding-2` (768-d) |
| **Google Colab GPUs** | `colab` | `qwen2.5:14b` | Zero-tunnel `colab exec` stdin (`@mcptoolshop/colab-compute`) | Runs Ollama on Colab `L4,T4` GPUs under studio 3-stop-reason `capCu`/`wallMs` guards |

### Zero-Hijack Guarantee & Outbound Confidentiality Gate

- **No ambient key hijack:** Having `GEMINI_API_KEY` or `GOOGLE_API_KEY` set in your shell **never** switches Sensor Dramaturg away from `deterministic` unless `SENSOR_DRAMATURG_PROVIDER=neon` (or `SENSOR_DRAMATURG_MODEL=gemini-*`) is explicitly set.
- **Outbound Confidentiality Gate (`src/providers/confidentiality.ts`):** Before opening any `neon` or `colab` request, an $O(N)$ linear scanner checks for `rpg:authorOnlyNotes`, `cinematic:unreleasedSpoiler`, `marketing:embargoed`, `screenplay:ndaLocked`, `EMBARGO UNTIL`, API key prefixes (`AIza`, `sk-`, `ghp_`), and email PII. Matches block cloud egress immediately (`degradedReason: "confidentiality-blocked"`) without tripping the host circuit breaker and fall back locally unless `SENSOR_DRAMATURG_ALLOW_CONFIDENTIAL_CLOUD=true`.
- **Loopback Ollama Guard (`CLOUD_ENDPOINT_FORBIDDEN`):** `:cloud` / `-cloud` model tags and `ollama.com` hosts are hard-blocked unconditionally.

---

## Environment Variable Reference

| Variable | Default | Purpose |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon` (`gemini`/`google`) \| `colab` |
| `SENSOR_DRAMATURG_MODEL` | provider default | `qwen2.5:7b`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-4-hydrogen`, `gemini-3.5-flash-lite`, or `qwen2.5:14b` (legacy `gemini-2.5-*` auto-upgrades to `gemini-4-hydrogen`) |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2:768`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | unset | Google Gemini API key (`x-goog-api-key`, never logged; refused over non-loopback `http://`) |
| `SENSOR_DRAMATURG_THINKING_LEVEL` | per-tool adaptive | `minimal` \| `low` \| `medium` \| `high` \| `xhigh` (clamped automatically per Gemini 4 model family) |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | Opt-in `true` to store Gemini Interactions server-side |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | Set `off` to disable Gemini Decisions API (`gemini-decision-1`) BWS & 4D canon calibration |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | Colab GPU fallback chain (`SENSOR_DRAMATURG_COLAB_CAP_CU=3.0`, `SENSOR_DRAMATURG_COLAB_WALL_MS=1800000`) |
| `SENSOR_DRAMATURG_WORKSPACE` | unset | Confined workspace root for `.dramaturg-nexus/nexus.sqlite` |
| `SENSOR_DRAMATURG_ALLOW_WRITE` | `false` | Permits `dramaturg_nexus_ingest` writes inside `SENSOR_DRAMATURG_WORKSPACE` |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Local loopback Ollama URL (`SENSOR_DRAMATURG_ALLOW_LAN=true` for private LAN rigs) |

---

## Autonomy Levels (`autonomy: 0..3`)

Set per session via `dramaturg_mode_set` (alongside optional `forceLocalOnly: true` to lock out cloud calls mid-session):

| Level | Name | Structural Pitch Scope |
|:---:|---|---|
| `0` | **Diagnostic Only** | Critiques, Nexus queries, motif tracking, canon checks, and table reads |
| `1` | **Conservative Polish** | `update_frame_meta` and `update_frame_content` on existing beats |
| `2` | **Balanced Writers-Room** *(default)* | Adds downstream/branching beats (`add_frame`) and edges (`add_connection`) |
| `3` | **Bold Structural Rewrite** | Full C3 topology divergence including `duplicate_frame`, `set_frame_parent`, and edge rewiring (still 100% human-gated in `PatchReviewDrawer`) |
