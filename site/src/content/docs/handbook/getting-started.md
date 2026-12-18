---
title: Getting Started
description: Install and wire @mcptoolshop/sensor-dramaturg v0.3.0 alongside @storyboard-os/mcp in any MCP client.
sidebar:
  order: 1
---

## Requirements

- **Node.js** `>= 22.13.0` (includes built-in `node:sqlite` for the Cross-Domain Dramaturg Nexus)
- **Companion server (recommended):** `@storyboard-os/mcp` `>= 1.8.0` for slicing `.storyboard.json` Project Packs and writing reviewed `.storyboard-patch.json` proposals
- **Inference choice:** Works out of the box in `deterministic` mode (`$0.00`, zero network sockets), or connects to local loopback [Ollama](https://ollama.com) (`ollama`), Google Gemini 4 (`neon`), or Google Colab GPUs (`colab`)

## 1. Two-Server MCP Configuration

Add both `storyboard` and `dramaturg` to your MCP client configuration (`claude_desktop_config.json`, Antigravity `mcp_config.json`, `.cursor/mcp.json`, or `.vscode/mcp.json`):

```json
{
  "mcpServers": {
    "storyboard": {
      "command": "npx",
      "args": [
        "-y",
        "@storyboard-os/mcp",
        "--workspace",
        "/absolute/path/to/storyboards",
        "--allow-write"
      ]
    },
    "dramaturg": {
      "command": "npx",
      "args": [
        "-y",
        "@mcptoolshop/sensor-dramaturg",
        "--workspace",
        "/absolute/path/to/storyboards",
        "--allow-write"
      ],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

### Progressive Gateway via `sensor-dramaturg compass` (`v2.6.4+`)

Generate a unified Tool Compass semantic gateway manifest (`writers-room`, `creative-worlds`, `solo`, or `full-studio`) or client snippet directly from the CLI:

```bash
# Emit a 4-server writers-room gateway manifest using Intel NPU embeddings
npx -y @mcptoolshop/sensor-dramaturg compass --mode writers-room --embedder npu --workspace ./packs

# Emit a ready-to-paste MCP client snippet
npx -y @mcptoolshop/sensor-dramaturg compass --client antigravity --runner npx
```

## 2. Your First Writers-Room Loop

### Step A — Set Your Vertical & Writers-Room Ensemble

Call `dramaturg_mode_set` to select the active Storyboard OS vertical (`rpg`, `marketing`, `cinematic`, or `screenplay`), up to 4 personas, autonomy tier (`0..3`), and optional Taste Engine canon rules:

```json
{
  "domainId": "rpg",
  "personaIds": ["quest-architect", "grimdark-lorekeeper", "reactive-psychologist"],
  "autonomy": 2,
  "canonBundle": {
    "canonId": "canon-ashfall",
    "version": "1.0.0",
    "domainId": "rpg",
    "rules": [
      {
        "ruleId": "no-chosen-one",
        "dimension": "doctrineAlignment",
        "polarity": "must_not",
        "statement": "Beats must not introduce \"chosen prophecy\" tropes."
      }
    ]
  }
}
```

### Step B — Slice a Causal Cone, Query Nexus & Pitch Variants

1. Call `storyboard_inspect_subgraph` on `@storyboard-os/mcp` around a bottleneck frame (`focusFrameIds: ["frame_bridge_parley"]`, `hops: 2`).
2. Optionally index or query cross-domain lore via `dramaturg_nexus_ingest` and `dramaturg_nexus_query`.
3. Pass `subgraph` into `dramaturg_pitch_variants`:

```json
{
  "subgraph": "<InspectedSubgraph from storyboard_inspect_subgraph>",
  "variantCount": 3,
  "goal": "Turn the bridge bottleneck into three morally distinct faction bargains"
}
```

`dramaturg_pitch_variants` pre-tests every candidate on a shadow subgraph against `must_not` canon blockers, ranks `2..4` distinct alternatives via Active Best-Worst Scaling, and returns a drop-in `patchProposal` (`kind: "storyboard-patch-proposal"`, `schemaVersion: 1`) with `position`/`size` omitted for Storyboard OS 6-stage DAG auto-layout.

### Step C — Table-Read & Review Live in the Browser

- Run `dramaturg_table_read` to generate 22/22 disjoint Kokoro/Piper Voice Soundboard cues (12 Dramaturg personas, 4 table-read spares, and 6 `sensor-humor` mood voices), `SHIP_LIMITS` `batches[]`, an OpenTimelineIO (`Timeline.1`) dual-dialogue reference timeline, and an automatic 2-variant `pacingPatchProposal` if spoken lines overrun authored shot timing.
- Pass `patchProposal` (or `pacingPatchProposal`) into `storyboard_propose_patch` and review variants side-by-side in Storyboard OS's browser `PatchReviewDrawer` (`Ctrl+Z` reversible).

## 3. CLI Smoke Verification

```bash
npx -y @mcptoolshop/sensor-dramaturg --version
npx -y @mcptoolshop/sensor-dramaturg --help
npx -y @mcptoolshop/sensor-dramaturg compass --help
```
