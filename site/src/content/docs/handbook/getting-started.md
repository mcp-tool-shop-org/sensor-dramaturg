---
title: Getting Started
description: Install and wire @mcptoolshop/sensor-dramaturg alongside @storyboard-os/mcp in any MCP client.
sidebar:
  order: 1
---

## Requirements

- **Node.js** `>= 22.13.0`
- **Companion server (recommended):** `@storyboard-os/mcp` `>= 1.8.0` for slicing `.storyboard.json` Project Packs and writing reviewed `.storyboard-patch.json` proposals
- **Optional local LLM:** [Ollama](https://ollama.com) running locally on loopback (`127.0.0.1:11434`) with a model such as `qwen2.5:7b` (`$0.00` cloud spend; deterministic offline mode works immediately with no model installed)

## 1. Two-Server MCP Configuration

Add both `storyboard` and `dramaturg` to your MCP client configuration (`claude_desktop_config.json`, `.cursor/mcp.json`, or `.vscode/mcp.json`):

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
      "args": ["-y", "@mcptoolshop/sensor-dramaturg"],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

### Progressive Gateway via Tool Compass (`v2.6.0+`)

If you run the full MCP Tool Shop creative suite (`storyboard-os`, `sensor-dramaturg`, `world-forge`, `voice-soundboard-mcp`, and `sensor-humor`), generate a unified progressive gateway configuration in one command:

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

## 2. Your First Writers-Room Loop

Once connected, run the three-step causal-cone loop:

### Step A — Set Your Vertical & Writers-Room Ensemble

Call `dramaturg_mode_set` to pick the active Storyboard OS vertical (`rpg`, `marketing`, `cinematic`, or `screenplay`), up to 4 personas, and an optional canon bundle:

```json
{
  "domain": "rpg",
  "personaIds": ["quest-architect", "grimdark-lorekeeper", "reactive-psychologist"],
  "autonomyLevel": 2,
  "canon": {
    "title": "Ashfall Compact",
    "doctrineKeywords": ["iron-ration", "oath-debt", "ash-tithe"],
    "bannedTropes": ["amnesia", "chosen-one prophecy"],
    "requiredTerminology": ["Compact", "Warden"]
  }
}
```

### Step B — Slice a Causal Cone & Pitch Contrastive Variants

1. Call `storyboard_inspect_subgraph` on `@storyboard-os/mcp` around a bottleneck frame (for example `focusFrameIds: ["frame_bridge_parley"]`, `hops: 2`, `direction: "causal_cone"`).
2. Pass the returned `subgraph` into `dramaturg_pitch_variants`:

```json
{
  "projectId": "proj_ashfall_act1",
  "subgraph": "<InspectedSubgraph from storyboard_inspect_subgraph>",
  "variantCount": 3,
  "creativeGoal": "Turn the bridge bottleneck into three morally distinct faction bargains"
}
```

`dramaturg_pitch_variants` returns:
- `variants`: 3 distinct operations lists, each tagged with `personaId` and `stanceLabel` (e.g., `[quest-architect]` · `Fail-Forward Detour`), with zero pixel coordinates required.
- `bwsRanking`: Best-Worst Scaling contrast score (`0..100`), recommended best/most-orthodox pair, and pairwise divergence matrix.
- `patchProposal`: A ready-to-submit `storyboard-os.patch-proposal` (`schemaVersion: "1.0.0"`) locked to `subgraph.canonicalBoardDigest`.

### Step C — Write & Review Live in the Browser

Pass `pitch.patchProposal` directly into `storyboard_propose_patch`:

```json
{
  "pack": "ashfall-act1.storyboard.json",
  "proposal": "<pitch.patchProposal>",
  "out": "bridge-bargains.storyboard-patch.json"
}
```

If you clicked **Link Folder** inside the Storyboard OS browser editor, the `"Link Folder"` live-watch state machine detects `bridge-bargains.storyboard-patch.json` within `1.5s`, displays the WCAG 2.1 AA `[personaId]` and `[stanceLabel]` badges in `PatchReviewDrawer`, previews the auto-laid-out frames side-by-side, and commits your chosen variant onto the 50-step Undo/Redo stack (`Ctrl+Z` reverts in one keystroke).

## 3. CLI Smoke Verification

Verify the installed binary directly from your terminal:

```bash
npx -y @mcptoolshop/sensor-dramaturg --version
npx -y @mcptoolshop/sensor-dramaturg --help
```
