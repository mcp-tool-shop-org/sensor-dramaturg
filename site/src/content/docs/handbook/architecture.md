---
title: Architecture & Security
description: Two-plane authority boundary, SQLite + 768-d RRF Nexus, Outbound Confidentiality Gate, Pre-BWS canon veto, and OSPS Level 3 supply chain.
sidebar:
  order: 6
---

## Architectural Boundary with Storyboard OS

Sensor Dramaturg preserves a strict **separation of authoring authority**:

```
┌────────────────────────────────────────┐   InspectedSubgraph    ┌──────────────────────────────────────────────────┐
│         @storyboard-os/mcp             │ ─────────────────────► │         @mcptoolshop/sensor-dramaturg            │
│  • WorkspaceSandbox fs.realpath guard  │                        │  • 12 dramaturg-voice/v1.0 personas (22/22 TTS)  │
│  • 6-stage deterministic DAG layout    │ ◄───────────────────── │  • 4-Provider Router + Confidentiality Gate      │
│  • Schema & C2/C3 invariant gate       │  StoryboardPatchProp   │  • Pre-BWS Canon Veto + Active Decisions BWS     │
│  • Writes .storyboard-patch.json only  │  + OTIO Pacing Patch   │  • node:sqlite FTS5 + 768-d RRF Dramaturg Nexus  │
└──────────────────┬─────────────────────┘                        └──────────────────────────────────────────────────┘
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

## Cross-Domain Dramaturg Nexus (`src/nexus/`)

Built directly on Node `>= 22.13.0` `node:sqlite` (`DatabaseSync` with `PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;`) and pure-TypeScript 768-dimensional L2-normalized `Float32Array` vectors (zero native C++ addons):

1. **Spoiler Seawall Pre-Filtering:** Every `PersonaNexusOverlay` defines `forbiddenSources` (for example, Marketing personas block `cinematic:unreleasedSpoiler`, `rpg:authorOnlyNotes`, and `screenplay:ndaLocked`). Excluded tags are filtered in SQL `WHERE` before BM25 or vector cosine scoring and stripped from edge traversals (`0.0%` fuzz-verified leakage).
2. **Reciprocal Rank Fusion ($k = 60$) & `embedder_id` Isolation:** Combines FTS5 `unicode61` BM25 rank $r_{\text{lex}}$ with 768-dim cosine rank $r_{\text{vec}}$ strictly within matching `embedder_id` partitions (`gemini-embedding-2:768`, `bge-base-en-v1.5:768`, `nomic-embed-text:768`), multiplied by each persona's domain boost:
   $$\text{RRF}(d) = \left(\frac{1}{60 + r_{\text{lex}}(d)} + \frac{1}{60 + r_{\text{vec}}(d)}\right) \times B_{\text{persona}}(\text{domain}(d))$$
3. **Cross-Domain Contradiction Audit & SHA-256 Receipts:** Every ingest records an append-only `NexusReceipt` (`bundleSha256`) and flags dead/absent speakers bound to shots, spoiler promotions in marketing touchpoints, unbacked `requiresProof` claims, and unguarded cross-zone continuity jumps.

---

## Pre-BWS Canon Hard-Veto & Active Best-Worst Scaling

1. **Sequential Variant-Scoped Sanitizer (`src/evidence/sanitizePitch.ts`):** Tracks newly introduced frame/connection IDs per variant so intra-variant wiring succeeds while cross-variant leakage and hallucinated IDs are stripped.
2. **Shadow-Subgraph Canon Veto (`src/integrations/tasteEngine.ts`):** Before ranking, `applyPatchOperationsToShadowSubgraph` simulates each candidate variant and vetoes any variant introducing a new `must_not` canon blocker, backfilling taboo-clean repair variants so Feature Pass C3's `2..4` variant floor never breaks.
3. **Active BWS (`src/bws.ts`):** Blends pairwise structural Jaccard distinctiveness with 0-output-token calibrated `choice` probabilities from Google Gemini's Decisions API (`gemini-decision-1`) when `neon` is active.

---

## Threat Model & OSPS Baseline Level 3 Posture

- **Zero-hijack local defaults & Confidentiality Gate:** Defaults to `deterministic` (`0` sockets); outbound `neon`/`colab` prompts pass an $O(N)$ linear Confidentiality Gate (`CONFIDENTIAL_TAG_KEYS`, `EMBARGO UNTIL`, secret prefixes, PII) and TLS check.
- **Confinement & SSRF protection:** `WorkspaceSandbox` enforces `fs.realpathSync` containment; optional Voice Soundboard sidecar URLs enforce strict loopback `:11435` host validation.
- **Provenance, SBOM & OpenVEX:** Published via GitHub Actions OIDC Trusted Publishing with Sigstore SLSA v1 provenance, CycloneDX SBOM (`sensor-dramaturg.cdx.json`), `SHA256SUMS.txt`, `SUPPORT.md`, `.github/security-insights.yml`, and `vex/openvex.json`.
