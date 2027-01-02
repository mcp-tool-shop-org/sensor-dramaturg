import type { DefaultSiteConfig } from '@mcptoolshop/site-theme';
import rootPkg from '../../package.json' with { type: 'json' };

export const config: DefaultSiteConfig = {
  title: 'Sensor Dramaturg',
  description:
    'Evidence-grounded creative dramaturg MCP sidekick for Storyboard OS across RPG, Marketing, Cinematic, and Screenplay verticals — 12 personas, 11 C3-safe tools, Gemini 4 / Colab / Ollama providers, and SQLite+RRF Nexus.',
  logoBadge: 'SD',
  brandName: 'sensor-dramaturg',
  repoUrl: 'https://github.com/mcp-tool-shop-org/sensor-dramaturg',
  packageUrl: 'https://www.npmjs.com/package/@mcptoolshop/sensor-dramaturg',
  npmUrl: 'https://www.npmjs.com/package/@mcptoolshop/sensor-dramaturg',
  footerText:
    'MIT Licensed — built by <a href="https://mcp-tool-shop.github.io/" style="color:var(--color-muted);text-decoration:underline">MCP Tool Shop</a>',

  hero: {
    badge: `Open source · v${rootPkg.version}`,
    headline: 'A writers-room sidekick',
    headlineAccent: 'that cites the graph.',
    description:
      'Twelve five-layer dramaturgical personas, 11 C3-safe MCP tools, 4-provider routing (deterministic, local Ollama, Google Gemini 4 + Decisions API + Embedding 2, and Colab GPUs), Cross-Domain SQLite+RRF Nexus, and 22/22 zero-collision Voice Soundboard + OTIO table reads (12 Dramaturg personas + 4 table-read spares + 6 sensor-humor mood voices).',
    primaryCta: { href: '#features', label: 'Explore capabilities' },
    secondaryCta: { href: 'handbook/', label: 'Read the Handbook' },
    previews: [
      {
        label: 'Run MCP',
        code: 'npx -y @mcptoolshop/sensor-dramaturg --workspace ./packs',
      },
      {
        label: 'Gemini 4 Neon',
        code: 'GEMINI_API_KEY=... SENSOR_DRAMATURG_PROVIDER=neon \\\n  npx -y @mcptoolshop/sensor-dramaturg --workspace ./packs',
      },
      {
        label: 'Tool Compass',
        code: 'npx -y @mcptoolshop/sensor-dramaturg compass --mode writers-room --embedder npu',
      },
    ],
  },

  sections: [
    {
      kind: 'features',
      id: 'features',
      title: 'Creative divergence, structural discipline',
      subtitle:
        'Built as the C3-safe creative companion to @storyboard-os/mcp (v1.8.0+). Dramaturg proposes bold, canon-vetted alternatives; Storyboard OS enforces graph invariants and human review.',
      features: [
        {
          title: '12 Five-Layer Dramaturgical Personas',
          desc: 'Three domain specialists per vertical (RPG, Marketing, Cinematic, Screenplay) modeled across Psyche, Theme, Rhetoric, Delivery, and Stance with 22/22 zero-collision Kokoro/Piper voices (12 Dramaturg personas + 4 table-read spares + 6 sensor-humor mood voices).',
        },
        {
          title: '4-Provider Inference & Confidentiality Gate',
          desc: 'Zero-hijack deterministic default, local loopback Ollama, Google Gemini 4 Interactions + 0-output-token Decisions API + Embedding 2, and Google Colab L4/T4 GPUs — guarded by an O(N) Confidentiality Gate.',
        },
        {
          title: 'Cross-Domain SQLite + 768-d RRF Nexus',
          desc: 'Built-in node:sqlite WAL + FTS5 + pure-TS Float32Array Reciprocal Rank Fusion across 6 domains and 7 predicates, pre-filtered by PersonaNexusOverlay spoiler seawalls and SHA-256 receipts.',
        },
        {
          title: 'Pre-BWS Canon Hard-Veto & Active BWS',
          desc: 'Tests every candidate variant on an isolated shadow subgraph against Taste Engine must_not blockers before ranking 2–4 C3 variants via Jaccard + Gemini Decisions Active BWS.',
        },
        {
          title: 'Voice Soundboard v1.3 & OTIO Pacing Loop',
          desc: 'Partitions cues within SHIP_LIMITS (<= 11.5k chars / <= 50 cues), emits dual-dialogue OpenTimelineIO (Timeline.1) tracks, and proposes 2-variant C3 pacing patches on shot overruns.',
        },
        {
          title: 'Tool Compass Gateway & OSPS Level 3',
          desc: 'Includes sensor-dramaturg compass (writers-room, creative-worlds, solo, full-studio) and ships with SLSA v1 provenance, CycloneDX SBOMs, SHA256SUMS.txt, and OpenVEX.',
        },
      ],
    },
    {
      kind: 'data-table',
      id: 'personas',
      title: '12 Vertical Personas (22/22 Disjoint Voices)',
      subtitle: 'Select 1–4 complementary voices per session via dramaturg_mode_set.',
      columns: ['Vertical', 'Persona ID', 'Kokoro Voice', 'Role & Dramaturgical Lens'],
      rows: [
        ['RPG', 'quest-architect', 'bm_lewis', 'Branching choice agency, fail-forward gates, and dead-end elimination'],
        ['RPG', 'grimdark-lorekeeper', 'bm_fable', 'World cost, faction scarcity, and internal consequence logic'],
        ['RPG', 'reactive-psychologist', 'af_sarah', 'Companion memory callbacks, moral friction, and faction allegiance turns'],
        ['Marketing', 'skeptical-cmo', 'bf_alice', 'Proof-before-claim discipline, spoiler seawall, and positioning clarity'],
        ['Marketing', 'launch-marshal', 'am_eric', 'Pre-launch forward-DAG dependencies, approval owners, and rollback readiness'],
        ['Marketing', 'direct-response-chief', 'am_puck', 'Hook velocity, single-CTA focus, and conversion friction cuts'],
        ['Cinematic', 'previs-producer', 'af_jessica', 'Shot economy, stunt/VFX budget realism, and timing fit'],
        ['Cinematic', 'auteur-dp', 'af_aoede', 'Eyeline continuity, focal-length grammar, and motivated camera movement'],
        ['Cinematic', 'trailer-cutter', 'am_onyx', 'Cold-open hook, rhythmic escalation, and button-cut punctuation'],
        ['Screenplay', 'showrunner-doctor', 'bf_isabella', 'Act turns, A/B-story collisions, and scene-to-scene propulsion'],
        ['Screenplay', 'dialogue-punchup', 'af_sky', 'Subtext sharpening, status reversals, and speech-length trimming'],
        ['Screenplay', 'table-read-director', 'am_liam', 'Breath pacing, dual-dialogue overlap, and vocal contrast cues'],
      ],
    },
    {
      kind: 'code-cards',
      id: 'usage',
      title: 'Two-Server Creative Loop',
      cards: [
        {
          title: '1. Configure MCP Pair (Claude / Antigravity / Cursor / VS Code)',
          code: `{\n  "mcpServers": {\n    "storyboard": {\n      "command": "npx",\n      "args": ["-y", "@storyboard-os/mcp", "--workspace", "./packs", "--allow-write"]\n    },\n    "dramaturg": {\n      "command": "npx",\n      "args": ["-y", "@mcptoolshop/sensor-dramaturg", "--workspace", "./packs", "--allow-write"]\n    }\n  }\n}`,
        },
        {
          title: '2. Slice Subgraph → Pitch Canon-Vetted Variants → Propose C3 Patch',
          code: `// 1. @storyboard-os/mcp: slice 2-hop causal cone\nconst sub = await storyboard_inspect_subgraph({ pack: "act1.storyboard.json", focus: ["f_gate"], hops: 2 });\n\n// 2. @mcptoolshop/sensor-dramaturg: pitch 3 Active-BWS-ranked variants\nconst pitch = await dramaturg_pitch_variants({ subgraph: sub, goal: "Raise act-turn stakes" });\n\n// 3. @storyboard-os/mcp: write .storyboard-patch.json for browser PatchReviewDrawer\nawait storyboard_propose_patch({ pack: "act1.storyboard.json", proposal: pitch.patchProposal, out: "act1.storyboard-patch.json" });`,
        },
      ],
    },
  ],
};
