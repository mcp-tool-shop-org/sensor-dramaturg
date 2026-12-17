---
title: Configuration & Local Inference
description: Environment variables, deterministic vs. local loopback Ollama execution, and Autonomy Levels 0..3.
sidebar:
  order: 4
---

## Inference Providers (`$0.00` Cloud Spend)

Sensor Dramaturg ships two zero-cloud-spend synthesis modes controlled via environment variables:

| Mode | `SENSOR_DRAMATURG_PROVIDER` | Network Activity | Behavior |
|---|---|---|---|
| **Deterministic** *(default)* | `deterministic` | **Zero** (`0` sockets) | High-speed, reproducible rule-and-persona dramaturgical engine; requires zero external daemon or GPU |
| **Local Loopback Ollama** | `ollama` | Loopback HTTP (`127.0.0.1:11434`) | Calls a local Ollama model (`qwen2.5:7b` default) with JSON schema guidance and falls back deterministically if the local daemon is offline |

### Strict Zero-Cloud & Loopback Guard (`CLOUD_ENDPOINT_FORBIDDEN`)

To guarantee zero accidental cloud spend or narrative exfiltration (`src/ollama.ts`):
- Any `SENSOR_DRAMATURG_MODEL` tag containing `:cloud` or `-cloud` throws `CLOUD_ENDPOINT_FORBIDDEN` immediately.
- Any `SENSOR_DRAMATURG_OLLAMA_HOST` targeting `ollama.com` (or `*.ollama.com`) throws `CLOUD_ENDPOINT_FORBIDDEN` unconditionally.
- Non-loopback hostnames (anything other than `127.0.0.1`, `localhost`, or `[::1]`) are rejected unless `SENSOR_DRAMATURG_ALLOW_LAN=true` is explicitly set for a trusted private LAN rig.

---

## Environment Variable Reference

| Variable | Default | Allowed Values | Purpose |
|---|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` | Selects offline deterministic synthesizer or local Ollama daemon |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | Any local Ollama tag (`!*:cloud`) | Model tag requested from local Ollama |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Loopback HTTP URL (or private LAN with `ALLOW_LAN=true`) | Local Ollama daemon base URL |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | `true` \| `false` | Opt-in switch allowing private LAN Ollama hosts (`ollama.com` always blocked) |

---

## Autonomy Levels (`autonomyLevel: 0..3`)

Set per session via `dramaturg_mode_set`:

| Level | Name | Allowed Patch Operations in Variants |
|:---:|---|---|
| `0` | **Diagnostic Only** | Critique, motif tracking, canon checks, and table reads; metadata-only refinement pitches |
| `1` | **Conservative Polish** | `update_frame_meta` and `update_frame_content` on existing frames only (zero new nodes or edges) |
| `2` | **Balanced Writers-Room** *(default)* | Adds new branch/complication frames (`add_frame`) and wiring (`add_connection`, `update_connection`) without deleting existing frames |
| `3` | **Bold Structural Rewrite** | Unlocks full C3 topology divergence including `duplicate_frame`, `set_frame_parent`, `remove_connection`, and `remove_frame` (still 100% human-gated in `PatchReviewDrawer`) |
