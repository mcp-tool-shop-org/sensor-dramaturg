---
title: Welcome to Sensor Dramaturg
description: Evidence-grounded writers-room companion MCP server for Storyboard OS across RPG, Marketing, Cinematic, and Screenplay verticals.
sidebar:
  order: 0
---

**Sensor Dramaturg** (`@mcptoolshop/sensor-dramaturg`, Official MCP Registry `io.github.mcp-tool-shop-org/sensor-dramaturg`) is the read-only creative writers-room companion to **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)** (`v1.8.0+`).

Where `@storyboard-os/mcp` acts as the deterministic **structural governor** — owning `.storyboard.json` Project Packs, schema enforcement, DAG auto-layout, and Post-C4 engine exports — `sensor-dramaturg` (`v0.3.0`) acts as the **creative dramaturg**: critiquing causal cones through 12 inhabited vertical personas, querying a `node:sqlite` + 768-dim Reciprocal Rank Fusion (`k=60`) Cross-Domain Nexus with SQL spoiler seawalls, pitching 2–4 contrastive story variants ranked via Active Best-Worst Scaling (BWS) with Pre-BWS canon hard-vetoes, and generating `@mcptoolshop/voice-soundboard-core` table-read batches, OpenTimelineIO (`Timeline.1`) timelines, and C3 pacing patches across 4 selectable providers (`deterministic`, `ollama`, `neon`/Google Gemini 4, and `colab`).

## Why Split Governor and Dramaturg?

Putting generative brainstorming and file-mutating graph validators inside a single monolithic server creates two failure modes:

1. **Context & authority blur:** A model asked to invent bold dramatic turns should never hold direct write authority over production `.storyboard.json` files.
2. **Hallucinated graph topology:** Free-form creative prompts frequently cite non-existent node IDs or invent colliding pixel coordinates.

Sensor Dramaturg solves both by operating strictly **in memory** over bounded `InspectedSubgraph` windows produced by `storyboard_inspect_subgraph`:

- **Zero pack mutation:** Every structural suggestion is emitted as a Feature Pass C3 `StoryboardPatchProposal` containing `2..4` genuinely distinct variants for human comparison inside Storyboard OS's `PatchReviewDrawer`.
- **Server-side citation & topology sanitization:** Every frame and connection ID cited in critiques or variant operations is verified against the input `InspectedSubgraph` (plus intra-variant newly added IDs tracked sequentially per variant via `introduced_in_variant`).
- **Coordinate-free DAG delegation:** `add_frame` operations omit `position` and `size` so Storyboard OS `v1.8.0` hydrates deterministic, 8px-snapped, collision-free coordinates automatically.

## Four Verticals, Twelve Voices

| Vertical | Specialist Personas | Primary Storyboard OS Artifacts |
|---|---|---|
| **RPG** | `quest-architect`, `grimdark-lorekeeper`, `reactive-psychologist` | Branching quests, faction locks, `WorldForgePack v1.1.0`, Godot 4 `.tres` |
| **Marketing** | `skeptical-cmo`, `launch-marshal`, `direct-response-chief` | Campaign funnels, forward-DAG launch gates, OWASP-safe task manifests |
| **Cinematic** | `previs-producer`, `auteur-dp`, `trailer-cutter` | Shot lists, camera/VFX signals, Unreal Sequencer & OpenTimelineIO (`.otio`) |
| **Screenplay** | `showrunner-doctor`, `dialogue-punchup`, `table-read-director` | Beat boards, dual dialogue, Table-Read signals, Fountain 1.1 & Final Draft (`.fdx`) |

## Next Steps

- **[Getting Started](../getting-started/)** — Connect `@storyboard-os/mcp` and `@mcptoolshop/sensor-dramaturg` via `sensor-dramaturg compass` in Claude Desktop, Claude Code, Cursor, VS Code, or Tool Compass.
- **[Vertical Personas](../personas/)** — Explore all 12 five-layer `dramaturg-voice/v1.0` character profiles, approved Kokoro/Piper voices, and Nexus spoiler seawalls.
- **[Workflows & Usage](../usage/)** — Walk through Cross-Domain Nexus retrieval, causal-cone critique, Active BWS variant pitching, C2 inspector punch-ups, canon checks, and Voice Soundboard table reads.
- **[MCP Tool Reference](../reference/)** — Full input/output schemas and dynamic 4-hint `ToolAnnotations` for all 11 tools.
