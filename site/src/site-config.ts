import type { SiteConfig } from '@mcptoolshop/site-theme';
import rootPkg from '../../package.json' with { type: 'json' };

export const config: SiteConfig = {
  title: 'Sensor Dramaturg',
  description:
    'Evidence-grounded creative dramaturg MCP sidekick for Storyboard OS across RPG, Marketing, Cinematic, and Screenplay verticals.',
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
      'Twelve five-layer dramaturgical personas, Best-Worst Scaling contrastive variant pitches, 4D Taste Engine canon checks, and Voice Soundboard table-read cues for Storyboard OS — zero pack mutation, zero cloud spend.',
    primaryCta: { href: '#features', label: 'Explore capabilities' },
    secondaryCta: { href: 'handbook/', label: 'Read the Handbook' },
    previews: [
      {
        label: 'Run MCP',
        code: 'npx -y @mcptoolshop/sensor-dramaturg',
      },
      {
        label: 'Local Ollama',
        code: 'SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b \\\n  npx -y @mcptoolshop/sensor-dramaturg',
      },
      {
        label: 'Tool Compass',
        code: 'npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop',
      },
    ],
  },

  sections: [
    {
      kind: 'features',
      id: 'features',
      title: 'Creative divergence, structural discipline',
      subtitle:
        'Built specifically as the read-only creative companion to @storyboard-os/mcp (v1.8.0+). Dramaturg proposes bold alternatives; Storyboard OS enforces graph invariants and human review.',
      features: [
        {
          title: '12 Five-Layer Dramaturgical Personas',
          desc: 'Three domain specialists per vertical (RPG, Marketing, Cinematic, Screenplay), each modeled across Psyche, Theme, Rhetoric, Delivery, and Stance (dramaturg-voice/v1.0).',
        },
        {
          title: 'Evidence-Locked Subgraph Critique',
          desc: 'Consumes bounded k-hop InspectedSubgraph windows from storyboard_inspect_subgraph and strips any hallucinated frame or connection ID server-side.',
        },
        {
          title: 'BWS Contrastive Variant Pitching',
          desc: 'Pitches 2–4 distinct Feature Pass C3 variants ranked by Best-Worst Scaling contrast, tracking newly minted IDs sequentially per variant with zero cross-variant leakage.',
        },
        {
          title: 'Layout-Agnostic C3 Patch Proposals',
          desc: 'Omits pixel coordinates on add_frame operations so Storyboard OS v1.8.0 deterministic 6-stage DAG auto-layout places every branch collision-free on an 8px grid.',
        },
        {
          title: '4D Taste Engine Canon Drift Gate',
          desc: 'Scores doctrineAlignment, continuityCoherence, voiceDistinctiveness, and thematicPayoff with harmonic weakest-link penalties to catch lore or brand drift early.',
        },
        {
          title: 'Voice Soundboard Table-Read Directives',
          desc: 'Emits ComedicVoiceDirectiveV2 (reciprocal Kokoro/Piper VITS envelopes + Mandarin zf_/zm_ zero-pitch-shift guard), MusicalVoiceDirective, and multi-speaker dialogue scripts.',
        },
      ],
    },
    {
      kind: 'data-table',
      id: 'personas',
      title: '12 Vertical Personas',
      subtitle: 'Select 1–4 complementary voices per session via dramaturg_mode_set.',
      columns: ['Vertical', 'Persona ID', 'Role & Dramaturgical Lens'],
      rows: [
        ['RPG', 'quest-architect', 'Branching choice agency, fail-forward gates, and dead-end elimination'],
        ['RPG', 'grimdark-lorekeeper', 'World cost, faction scarcity, and internal consequence logic'],
        ['RPG', 'reactive-psychologist', 'Companion memory callbacks, moral friction, and faction allegiance turns'],
        ['Marketing', 'skeptical-cmo', 'Proof-before-claim discipline, buyer skepticism, and positioning clarity'],
        ['Marketing', 'launch-marshal', 'Pre-launch forward-DAG dependencies, approval owners, and rollback readiness'],
        ['Marketing', 'direct-response-chief', 'Hook velocity, single-CTA focus, and conversion friction cuts'],
        ['Cinematic', 'previs-producer', 'Shot economy, stunt/VFX budget realism, and schedule protection'],
        ['Cinematic', 'auteur-dp', 'Eyeline continuity, focal-length grammar, and motivated camera movement'],
        ['Cinematic', 'trailer-cutter', 'Cold-open hook, rhythmic escalation, and button-cut punctuation'],
        ['Screenplay', 'showrunner-doctor', 'Act turns, A/B-story collisions, and scene-to-scene propulsion'],
        ['Screenplay', 'dialogue-punchup', 'Subtext sharpening, status reversals, and speech-length trimming'],
        ['Screenplay', 'table-read-director', 'Breath pacing, dual-dialogue overlap, and vocal contrast cues'],
      ],
    },
    {
      kind: 'code-cards',
      id: 'usage',
      title: 'Two-Server Creative Loop',
      cards: [
        {
          title: '1. Configure MCP Pair (Claude / Cursor / VS Code)',
          code: `{\n  "mcpServers": {\n    "storyboard": {\n      "command": "npx",\n      "args": ["-y", "@storyboard-os/mcp", "--workspace", "./packs", "--allow-write"]\n    },\n    "dramaturg": {\n      "command": "npx",\n      "args": ["-y", "@mcptoolshop/sensor-dramaturg"]\n    }\n  }\n}`,
        },
        {
          title: '2. Slice Subgraph → Pitch Variants → Propose C3 Patch',
          code: `// 1. @storyboard-os/mcp: slice 2-hop causal cone\nconst sub = await storyboard_inspect_subgraph({ pack: "act1.storyboard.json", focus: ["f_gate"], hops: 2 });\n\n// 2. @mcptoolshop/sensor-dramaturg: pitch 3 BWS-ranked variants\nconst pitch = await dramaturg_pitch_variants({ projectId: sub.projectId, subgraph: sub, goal: "Raise act-turn stakes" });\n\n// 3. @storyboard-os/mcp: write .storyboard-patch.json for browser PatchReviewDrawer\nawait storyboard_propose_patch({ pack: "act1.storyboard.json", proposal: pitch.patchProposal, out: "act1.storyboard-patch.json" });`,
        },
      ],
    },
  ],
};
