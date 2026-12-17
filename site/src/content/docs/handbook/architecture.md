---
title: Architecture & Security
description: Variant-scoped citation sanitization, Best-Worst Scaling contrast math, 6-stage text safety floor, and zero-egress threat model.
sidebar:
  order: 6
---

## Architectural Boundary with Storyboard OS

Sensor Dramaturg is engineered around a strict **two-process separation of authority**:

```
┌────────────────────────────────────────┐      InspectedSubgraph       ┌────────────────────────────────────────┐
│         @storyboard-os/mcp             │ ───────────────────────────► │     @mcptoolshop/sensor-dramaturg      │
│  • WorkspaceSandbox fs.realpath guard  │                              │  • Pure in-memory stdio MCP server     │
│  • 6-stage deterministic DAG layout    │ ◄─────────────────────────── │  • 12 dramaturg-voice/v1.0 personas    │
│  • Schema & C2/C3 invariant gate       │   StoryboardPatchProposal    │  • Variant-scoped citation sanitizer   │
│  • Writes .storyboard-patch.json only  │   (2..4 BWS-ranked variants) │  • BWS + 4D Canon + Voice Soundboard   │
└──────────────────┬─────────────────────┘                              └────────────────────────────────────────┘
                   │
                   ▼  ("Link Folder" zero-egress FSA watcher, connect-src 'none')
┌────────────────────────────────────────┐
│   Storyboard OS Browser Vertical App   │
│  • PatchReviewDrawer side-by-side diff │
│  • WCAG 2.1 AA [personaId] chips       │
│  • Single-step Ctrl+Z history.commit   │
└────────────────────────────────────────┘
```

---

## Sequential Variant-Scoped Sanitizer (`src/evidence/sanitizePitch.ts`)

A classic bug in naive graph-patch validation is validating every operation strictly against the *initial* board snapshot — which falsely strips valid `add_connection` edges targeting a frame that was just added two operations earlier in the same variant. Conversely, pooling newly added IDs globally across all variants lets Variant B accidentally reference a frame that only exists in Variant A.

`sanitizeVariantOperationsAndCitations` resolves both hazards cleanly:

1. Seeds `knownFrames` and `knownConnections` from `subgraph.frames` and `subgraph.connections`.
2. Creates a **fresh per-variant ledger** (`introducedFrames`, `introducedConnections`, `removedFrames`, `removedConnections`) at the start of each variant.
3. Steps through `variant.operations` sequentially:
   - `add_frame`: verifies `frameId` is not already in `knownFrames` or `introducedFrames`, strips any LLM-hallucinated `position`/`size`, clamps `title` (`<=80`) and `summary` (`<=140`) through the 6-stage safety floor, and records `frameId` in `introducedFrames`.
   - `add_connection`: accepts `fromFrameId` / `toFrameId` in `(knownFrames ∪ introducedFrames) \ removedFrames` and records `connectionId` in `introducedConnections`.
   - `remove_frame`: moves `frameId` into `removedFrames` so later operations in the same variant cannot wire new edges to a deleted node.
4. Drops any operation whose target fails membership and records exact counts in `SanitizedVariantReport`.

---

## Best-Worst Scaling (BWS) Contrast Engine (`src/bws.ts`)

To ensure authors receive genuinely different creative choices rather than three slight rewordings of the same beat, `scoreVariantsBws` measures pairwise distance $D(V_i, V_j) \in [0, 100]$ across four orthogonal axes:

- **Operation-kind Jaccard distance ($30\%$):** Structural verb diversity (`add_frame`, `update_frame_content`, `remove_connection`, etc.).
- **Target-frame Jaccard distance ($30\%$):** Which causal-cone nodes are touched or introduced.
- **Net topology delta divergence ($20\%$):** Difference in $(\Delta \text{frames}, \Delta \text{edges})$.
- **Persona & stance orthogonality ($20\%$):** Distinct `personaId` and `stanceLabel` lenses.

---

## Six-Stage Text Safety & Hygiene Floor (`src/safety.ts`)

Every generated string passing into critiques, C2 card titles/summaries, inspector payloads, or SSML-lite Voice Soundboard directives traverses six deterministic stages:

1. **Unicode NFKC normalization**
2. **Zero-width & bidi-override character stripping**
3. **ASCII/C1 control-character removal**
4. **Confusable homoglyph normalization**
5. **Single-line whitespace collapsing & C2 byte/character length clamping** (`80` / `140` chars)
6. **XML/SSML entity escaping (`escapeVoiceMarkup`)** on all spoken table-read text so untrusted frame titles can never inject arbitrary markup tags into downstream TTS engines.

---

## Threat Model & Supply-Chain Posture

- **Zero disk writes & zero telemetry:** The server never imports `fs.writeFile*` in runtime paths and emits zero analytics.
- **Loopback confinement:** `assertLocalOnlyOllamaConfig` blocks `:cloud` models, `ollama.com`, and non-loopback hosts by default.
- **Provenance & static analysis:** Published via GitHub Actions OIDC Trusted Publishing with Sigstore SLSA provenance attestations, guarded by 40-char SHA-pinned workflows, linear-time $O(N)$ parsers (CodeQL `javascript-typescript` `0` alerts), and `>= 80%` branch / `>= 90%` statement Vitest V8 coverage.
