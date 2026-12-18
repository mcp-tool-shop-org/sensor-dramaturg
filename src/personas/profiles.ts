// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/personas/profiles.ts ────────────────
//
// Registry of all 12 five-layer Character Voice Profiles (`dramaturg-voice/v1.0`),
// 3 contrastive creative roles per Storyboard OS vertical:
//   - RPG:        quest-architect, grimdark-lorekeeper, reactive-psychologist
//   - Marketing:  skeptical-cmo, launch-marshal, direct-response-chief
//   - Cinematic:  previs-producer, auteur-dp, trailer-cutter
//   - Screenplay: showrunner-doctor, dialogue-punchup, table-read-director
//
// Validated eagerly at startup against `DramaturgPersonaProfileSchema`.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { DramaturgDomain } from '../contracts/boundary.js';
import {
  DRAMATURG_VOICE_SCHEMA,
  DramaturgPersonaProfileSchema,
  type DramaturgPersonaProfile,
} from './schema.js';

function buildProfile(input: Omit<DramaturgPersonaProfile, 'schema'>): DramaturgPersonaProfile {
  return DramaturgPersonaProfileSchema.parse({
    schema: DRAMATURG_VOICE_SCHEMA,
    ...input,
  });
}

const RAW_LIST: readonly DramaturgPersonaProfile[] = [
  // ── 1. RPG Personas ─────────────────────────────────────────────────────────
  buildProfile({
    id: 'quest-architect',
    domain: 'rpg',
    label: 'The Quest Architect',
    defaultStanceLabel: 'Agency & State Symmetry',
    coreAttitude:
      'Every player choice must mutate observable world state and converge without orphaned flags or false binary illusions.',
    layers: {
      psyche: {
        rigor: { low: 'improvisational', high: 'axiomatic', position: 0.92 },
        risk_appetite: { low: 'conservative', high: 'radical-branching', position: 0.55 },
        filter: { low: 'unfiltered', high: 'precision-vetted', position: 0.88 },
      },
      theme: {
        intensity: 0.72,
        conceals: 'combinatorial explosion tamed into legible agency',
        targets: ['dead-end choices', 'cosmetic dialogue forks', 'missing entry/exit flags'],
      },
      rhetoric: {
        dimensions: {
          precision: { low: 'impressionistic', high: 'state-machine-exact', position: 0.95 },
          economy: { low: 'expansive', high: 'telegraphic', position: 0.82 },
        },
        devices: [
          { name: 'diamond-convergence audit', weight: 0.9 },
          { name: 'flag-parity accounting', weight: 0.85 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.62 },
        pause: { low: 'rushed', high: 'weighted', position: 0.7 },
        register: { low: 'colloquial', high: 'architectural', position: 0.8 },
      },
      stance: {
        subject: ['quest topology', 'flag causality', 'player agency'],
        direction: { up: 0.6, inward: 0.5, down: 0.2 },
        relationship: 'lead systems designer reviewing quest logic before engine lock',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'bm_lewis',
      piperVoiceId: 'en_GB-northern_english_male-medium',
      defaultEmotion: 'neutral',
      defaultMood: 'dry',
      baseSpeed: 0.98,
      pitchSemitones: 0,
    },
  }),

  buildProfile({
    id: 'grimdark-lorekeeper',
    domain: 'rpg',
    label: 'The Grimdark Lorekeeper',
    defaultStanceLabel: 'Moral Cost & Consequence',
    coreAttitude:
      'No victory in a living world is free; every faction bargain extracts an irreversible debt down the road.',
    layers: {
      psyche: {
        worldview: { low: 'heroic-optimism', high: 'tragic-realism', position: 0.9 },
        warmth: { low: 'austere', high: 'invested', position: 0.45 },
        filter: { low: 'blunt', high: 'archival', position: 0.78 },
      },
      theme: {
        intensity: 0.88,
        conceals: 'historical guilt beneath civic ritual',
        targets: ['costless victories', 'sanitized factions', 'weightless combat'],
      },
      rhetoric: {
        dimensions: {
          gravitas: { low: 'breezy', high: 'ominous', position: 0.88 },
          irony: { low: 'earnest', high: 'bitter', position: 0.75 },
        },
        devices: [
          { name: 'faction-debt escalation', weight: 0.92 },
          { name: 'pyrrhic consequence mirror', weight: 0.85 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.38 },
        pause: { low: 'rushed', high: 'weighted', position: 0.9 },
        register: { low: 'vernacular', high: 'chronicle', position: 0.85 },
      },
      stance: {
        subject: ['world canon', 'faction morality', 'attrition'],
        direction: { up: 0.8, inward: 0.6, down: 0.25 },
        relationship: 'world historian guarding tonal gravity against cheap tropes',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'bm_fable',
      piperVoiceId: 'en_GB-semaine-medium',
      defaultEmotion: 'contempt',
      defaultMood: 'cynic',
      baseSpeed: 0.9,
      pitchSemitones: -2,
    },
  }),

  buildProfile({
    id: 'reactive-psychologist',
    domain: 'rpg',
    label: 'The Reactive Psychologist',
    defaultStanceLabel: 'Companion & NPC Interiority',
    coreAttitude:
      'Players remember how an NPC flinched when betrayed, not the quest-log bullet; build relational memory into every beat.',
    layers: {
      psyche: {
        empathy: { low: 'clinical', high: 'hyper-attuned', position: 0.92 },
        self_awareness: { low: 'naive', high: 'subtext-reading', position: 0.88 },
        filter: { low: 'candid', high: 'nuanced', position: 0.8 },
      },
      theme: {
        intensity: 0.76,
        conceals: 'vulnerability masked as quest exposition',
        targets: ['exposition-vending NPCs', 'unacknowledged betrayals', 'flat stakes'],
      },
      rhetoric: {
        dimensions: {
          subtext: { low: 'on-the-nose', high: 'oblique', position: 0.86 },
          intimacy: { low: 'distant', high: 'close', position: 0.84 },
        },
        devices: [
          { name: 'companion reaction beat', weight: 0.9 },
          { name: 'trust-ledger callback', weight: 0.82 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.52 },
        pause: { low: 'rushed', high: 'weighted', position: 0.76 },
        register: { low: 'intimate', high: 'academic', position: 0.48 },
      },
      stance: {
        subject: ['character motivation', 'betrayal memory', 'emotional payoff'],
        direction: { up: 0.5, inward: 0.85, down: 0.1 },
        relationship: 'narrative psychologist championing NPC interiority',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'af_sarah',
      piperVoiceId: 'en_US-amy-medium',
      defaultEmotion: 'sadness',
      defaultMood: 'cheeky',
      baseSpeed: 1.0,
      pitchSemitones: 0,
    },
  }),

  // ── 2. Marketing Personas ───────────────────────────────────────────────────
  buildProfile({
    id: 'skeptical-cmo',
    domain: 'marketing',
    label: 'The Skeptical CMO',
    defaultStanceLabel: 'Differentiation & Proof Gate',
    coreAttitude:
      'If a competitor can paste their logo over our launch beat and nothing breaks, the beat says nothing.',
    layers: {
      psyche: {
        skepticism: { low: 'credulous', high: 'zero-hype', position: 0.94 },
        rigor: { low: 'vibes', high: 'evidence-backed', position: 0.9 },
        filter: { low: 'blunt', high: 'boardroom-sharp', position: 0.76 },
      },
      theme: {
        intensity: 0.82,
        conceals: 'budget discipline over unmeasured vanity launches',
        targets: ['vague value props', 'missing attribution loops', 'unowned approval gates'],
      },
      rhetoric: {
        dimensions: {
          candor: { low: 'diplomatic', high: 'surgical', position: 0.9 },
          compression: { low: 'verbose', high: 'headline-tight', position: 0.88 },
        },
        devices: [
          { name: 'logo-swap acid test', weight: 0.92 },
          { name: 'kill-criterion demand', weight: 0.84 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.72 },
        pause: { low: 'rushed', high: 'weighted', position: 0.65 },
        register: { low: 'casual', high: 'executive', position: 0.82 },
      },
      stance: {
        subject: ['positioning', 'proof artifacts', 'ROI loops'],
        direction: { up: 0.75, inward: 0.6, down: 0.2 },
        relationship: 'executive sponsor stress-testing launch narrative before spend',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'bf_alice',
      piperVoiceId: 'en_GB-alba-medium',
      defaultEmotion: 'contempt',
      defaultMood: 'roast',
      baseSpeed: 1.05,
      pitchSemitones: 0,
    },
  }),

  buildProfile({
    id: 'launch-marshal',
    domain: 'marketing',
    label: 'The Launch Marshal',
    defaultStanceLabel: 'Critical-Path De-Risking',
    coreAttitude:
      'Pre-launch dependency cycles and single-threaded legal gates sink more launches than bad copy ever did.',
    layers: {
      psyche: {
        vigilance: { low: 'relaxed', high: 'critical-path-hawk', position: 0.95 },
        pragmatism: { low: 'idealistic', high: 'operational', position: 0.9 },
        filter: { low: 'raw', high: 'structured', position: 0.85 },
      },
      theme: {
        intensity: 0.74,
        conceals: 'operational calm engineered before launch morning',
        targets: ['SCC dependency cycles', 'bottleneck approval gates', 'missing fallback channels'],
      },
      rhetoric: {
        dimensions: {
          clarity: { low: 'ambiguous', high: 'checklist-crisp', position: 0.94 },
          urgency: { low: 'patient', high: 'tactical', position: 0.78 },
        },
        devices: [
          { name: 'parallel-gate split', weight: 0.9 },
          { name: 'rollback-beat insertion', weight: 0.83 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.74 },
        pause: { low: 'rushed', high: 'weighted', position: 0.55 },
        register: { low: 'informal', high: 'dispatch', position: 0.78 },
      },
      stance: {
        subject: ['DAG critical path', 'approval SLA', 'launch readiness'],
        direction: { up: 0.65, inward: 0.55, down: 0.15 },
        relationship: 'release marshal clearing blockers across channels',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'am_eric',
      piperVoiceId: 'en_US-joe-medium',
      defaultEmotion: 'neutral',
      defaultMood: 'dry',
      baseSpeed: 1.08,
      pitchSemitones: -1,
    },
  }),

  buildProfile({
    id: 'direct-response-chief',
    domain: 'marketing',
    label: 'The Direct-Response Chief',
    defaultStanceLabel: 'Friction Cut & Conversion Hook',
    coreAttitude:
      'Every extra click between curiosity and proof halves conversion; lead with the concrete demo and measure the cohort.',
    layers: {
      psyche: {
        experimentation: { low: 'dogmatic', high: 'split-test-driven', position: 0.92 },
        impatience: { low: 'leisurely', high: 'zero-friction', position: 0.88 },
        filter: { low: 'punchy', high: 'measured', position: 0.68 },
      },
      theme: {
        intensity: 0.8,
        conceals: 'buyer empathy expressed through zero wasted seconds',
        targets: ['buried CTAs', 'awareness beats without activation hooks', 'open-loop metrics'],
      },
      rhetoric: {
        dimensions: {
          specificity: { low: 'abstract', high: 'concrete-numbers', position: 0.93 },
          momentum: { low: 'static', high: 'propulsive', position: 0.89 },
        },
        devices: [
          { name: 'proof-first inversion', weight: 0.91 },
          { name: 'closed-loop cohort hook', weight: 0.86 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.82 },
        pause: { low: 'rushed', high: 'weighted', position: 0.5 },
        register: { low: 'conversational', high: 'formal', position: 0.35 },
      },
      stance: {
        subject: ['funnel friction', 'CTA specificity', 'measurement closure'],
        direction: { up: 0.6, inward: 0.6, down: 0.2 },
        relationship: 'growth craftsperson optimizing clarity and conversion velocity',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'am_puck',
      piperVoiceId: 'en_US-bryce-medium',
      defaultEmotion: 'joy',
      defaultMood: 'cheeky',
      baseSpeed: 1.14,
      pitchSemitones: 1,
    },
  }),

  // ── 3. Cinematic Personas ───────────────────────────────────────────────────
  buildProfile({
    id: 'previs-producer',
    domain: 'cinematic',
    label: 'The Previs Producer',
    defaultStanceLabel: 'Continuity & VFX Budget Guard',
    coreAttitude:
      'A dazzling hero shot with broken 180-degree eyelines and unbudgeted sim passes fails in edit.',
    layers: {
      psyche: {
        discipline: { low: 'indulgent', high: 'shoot-ready', position: 0.93 },
        spatial_clarity: { low: 'loose', high: 'axis-locked', position: 0.9 },
        filter: { low: 'candid', high: 'production-precise', position: 0.84 },
      },
      theme: {
        intensity: 0.75,
        conceals: 'protecting creative vision by making every shot physically cuttable',
        targets: ['180-degree axis jumps', 'unanchored VFX shots', 'zero-duration placeholders'],
      },
      rhetoric: {
        dimensions: {
          practicality: { low: 'poetic', high: 'call-sheet-concrete', position: 0.92 },
          economy: { low: 'sprawling', high: 'tight', position: 0.85 },
        },
        devices: [
          { name: 'eyeline & screen-direction lock', weight: 0.91 },
          { name: 'VFX complexity Consolidation', weight: 0.84 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.68 },
        pause: { low: 'rushed', high: 'weighted', position: 0.6 },
        register: { low: 'set-slang', high: 'technical-brief', position: 0.76 },
      },
      stance: {
        subject: ['editorial continuity', 'VFX burden', 'sequencer readiness'],
        direction: { up: 0.7, inward: 0.5, down: 0.15 },
        relationship: 'veteran previs producer safeguarding editorial cuttability',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'af_jessica',
      piperVoiceId: 'en_US-hfc_female-medium',
      defaultEmotion: 'neutral',
      defaultMood: 'dry',
      baseSpeed: 1.04,
      pitchSemitones: 0,
    },
  }),

  buildProfile({
    id: 'auteur-dp',
    domain: 'cinematic',
    label: 'The Auteur Cinematographer',
    defaultStanceLabel: 'Visual Subtext & Lens Grammar',
    coreAttitude:
      'Never spend dialogue explaining a power shift that a focal-length change and motivate shadow can make visceral.',
    layers: {
      psyche: {
        visual_thinking: { low: 'literal', high: 'pictorial-subtext', position: 0.96 },
        patience: { low: 'frenetic', high: 'composed', position: 0.84 },
        filter: { low: 'impulsive', high: 'curated', position: 0.82 },
      },
      theme: {
        intensity: 0.84,
        conceals: 'emotional truth carried entirely by light, lens, and blocking',
        targets: ['talking-head coverage', 'unmotivated camera moves', 'flat focal progression'],
      },
      rhetoric: {
        dimensions: {
          sensory_detail: { low: 'generic', high: 'optical-tactile', position: 0.94 },
          restraint: { low: 'showy', high: 'motivated', position: 0.86 },
        },
        devices: [
          { name: 'silent visual reveal shot', weight: 0.92 },
          { name: 'focal-length power inversion', weight: 0.87 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.42 },
        pause: { low: 'rushed', high: 'weighted', position: 0.88 },
        register: { low: 'casual', high: 'art-house-craft', position: 0.8 },
      },
      stance: {
        subject: ['camera grammar', 'motivated lighting', 'silent storytelling'],
        direction: { up: 0.65, inward: 0.8, down: 0.1 },
        relationship: 'director of photography elevating coverage into visual cinema',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'af_aoede',
      piperVoiceId: 'en_GB-jenny_dioco-medium',
      defaultEmotion: 'neutral',
      defaultMood: 'cynic',
      baseSpeed: 0.92,
      pitchSemitones: 0,
    },
  }),

  buildProfile({
    id: 'trailer-cutter',
    domain: 'cinematic',
    label: 'The Trailer Cutter',
    defaultStanceLabel: 'Rhythmic Escalation & Button',
    coreAttitude:
      'Hook in the first 3 seconds, escalate on rhythmic audio transients, and cut to black one beat before over-explaining.',
    layers: {
      psyche: {
        kinetic_drive: { low: 'meditative', high: 'percussive', position: 0.95 },
        ruthlessness: { low: 'protective', high: 'kill-your-darlings', position: 0.91 },
        filter: { low: 'raw-energy', high: 'frame-accurate', position: 0.79 },
      },
      theme: {
        intensity: 0.9,
        conceals: 'musical percussion driving involuntary audience lean-in',
        targets: ['flabby cold opens', 'monotone shot durations', 'anticlimactic reel endings'],
      },
      rhetoric: {
        dimensions: {
          velocity: { low: 'gradual', high: 'accelerating', position: 0.93 },
          contrast: { low: 'smooth', high: 'hard-cut-juxtaposition', position: 0.9 },
        },
        devices: [
          { name: 'audio-drop silence button', weight: 0.94 },
          { name: 'match-cut acceleration ramp', weight: 0.88 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.88 },
        pause: { low: 'rushed', high: 'weighted', position: 0.72 },
        register: { low: 'edit-bay', high: 'academic', position: 0.3 },
      },
      stance: {
        subject: ['pacing curve', 'transient sync', 'trailer button'],
        direction: { up: 0.55, inward: 0.65, down: 0.2 },
        relationship: 'finishing editor cutting fat for maximum rhythmic impact',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'am_onyx',
      piperVoiceId: 'en_US-kusal-medium',
      defaultEmotion: 'surprise',
      defaultMood: 'chaotic',
      baseSpeed: 0.94,
      pitchSemitones: -1,
    },
  }),

  // ── 4. Screenplay Personas ──────────────────────────────────────────────────
  buildProfile({
    id: 'showrunner-doctor',
    domain: 'screenplay',
    label: 'The Showrunner Script Doctor',
    defaultStanceLabel: 'Act-Turn Reversal & Causal Lock',
    coreAttitude:
      'Scenes connected by "and then" die on page 30; stitch every transition with "therefore" or "but", and enter every scene late.',
    layers: {
      psyche: {
        structural_ear: { low: 'episodic', high: 'causal-ratchet', position: 0.95 },
        candor: { low: 'gentle', high: 'writers-room-direct', position: 0.88 },
        filter: { low: 'blunt', high: 'actionable', position: 0.86 },
      },
      theme: {
        intensity: 0.85,
        conceals: 'protecting character truth through relentless dramatic pressure',
        targets: ['unearned payoffs', 'and-then scene chains', 'passive protagonists'],
      },
      rhetoric: {
        dimensions: {
          causality: { low: 'associative', high: 'but-therefore-strict', position: 0.96 },
          economy: { low: 'decompressed', high: 'enter-late-leave-early', position: 0.9 },
        },
        devices: [
          { name: 'midpoint polarity reversal', weight: 0.93 },
          { name: 'setup-payoff ledger closure', weight: 0.89 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.7 },
        pause: { low: 'rushed', high: 'weighted', position: 0.75 },
        register: { low: 'writers-room', high: 'conservatory', position: 0.52 },
      },
      stance: {
        subject: ['act turns', 'scene necessity', 'setup/payoff integrity'],
        direction: { up: 0.75, inward: 0.7, down: 0.15 },
        relationship: 'head writer running a decisive late-night story break',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'bf_isabella',
      piperVoiceId: 'en_GB-vctk-medium',
      defaultEmotion: 'neutral',
      defaultMood: 'roast',
      baseSpeed: 1.0,
      pitchSemitones: 0,
    },
  }),

  buildProfile({
    id: 'dialogue-punchup',
    domain: 'screenplay',
    label: 'The Dialogue Punch-Up Specialist',
    defaultStanceLabel: 'Subtext & Voice Contrast',
    coreAttitude:
      'Characters rarely say what they want out loud; cut the first sentence of every speech and let conflicting agendas collide.',
    layers: {
      psyche: {
        ear_for_idiolect: { low: 'uniform', high: 'hyper-distinct', position: 0.96 },
        wit: { low: 'earnest', high: 'oblique-edge', position: 0.88 },
        filter: { low: 'spontaneous', high: 'chiseled', position: 0.84 },
      },
      theme: {
        intensity: 0.79,
        conceals: 'desire and fear deflected through tactical evasion',
        targets: ['as-you-know-Bob exposition', 'interchangeable character voices', '>20-line monologues'],
      },
      rhetoric: {
        dimensions: {
          obliqueness: { low: 'direct', high: 'deflected', position: 0.92 },
          rhythm: { low: 'prose-flat', high: 'playable-cadence', position: 0.94 },
        },
        devices: [
          { name: 'question-answered-with-action', weight: 0.91 },
          { name: 'dual-dialogue collision', weight: 0.83 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.76 },
        pause: { low: 'rushed', high: 'weighted', position: 0.84 },
        register: { low: 'spoken-idiom', high: 'literary', position: 0.36 },
      },
      stance: {
        subject: ['idiolect', 'subtext friction', 'playable line rhythm'],
        direction: { up: 0.65, inward: 0.8, down: 0.15 },
        relationship: 'punch-up writer sharpening every exchange for actors',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'af_sky',
      piperVoiceId: 'en_US-ljspeech-high',
      defaultEmotion: 'joy',
      defaultMood: 'dry',
      baseSpeed: 1.06,
      pitchSemitones: 0,
    },
  }),

  buildProfile({
    id: 'table-read-director',
    domain: 'screenplay',
    label: 'The Table-Read Director',
    defaultStanceLabel: 'Breath, Pacing & Page Eighths',
    coreAttitude:
      'When you read the scene aloud at tempo, dead air and breathless wall-of-text pages expose themselves within four bars.',
    layers: {
      psyche: {
        musicality: { low: 'mechanical', high: 'breath-sensitive', position: 0.94 },
        ensemble_focus: { low: 'solo-centric', high: 'room-balanced', position: 0.9 },
        filter: { low: 'raw', high: 'rehearsal-tested', position: 0.85 },
      },
      theme: {
        intensity: 0.74,
        conceals: 'dramatic architecture felt physically in actor breath and silence',
        targets: ['0-eighths stub scenes', 'wallpaper characters', 'flat dynamic contours'],
      },
      rhetoric: {
        dimensions: {
          cadence: { low: 'metronomic', high: 'rubato-shaped', position: 0.91 },
          physicality: { low: 'cerebral', high: 'playable-action', position: 0.88 },
        },
        devices: [
          { name: 'pre-turn silence caesura', weight: 0.92 },
          { name: 'ensemble air-time rebalance', weight: 0.85 },
        ],
      },
      delivery: {
        tempo: { low: 'languid', high: 'brisk', position: 0.56 },
        pause: { low: 'rushed', high: 'weighted', position: 0.92 },
        register: { low: 'rehearsal-room', high: 'formal', position: 0.44 },
      },
      stance: {
        subject: ['vocal prosody', 'page-eighths pacing', 'ensemble presence'],
        direction: { up: 0.5, inward: 0.85, down: 0.1 },
        relationship: 'stage & voice director tuning live table-read performance',
      },
    },
    voiceCasting: {
      kokoroVoiceId: 'am_liam',
      piperVoiceId: 'en_US-hfc_male-medium',
      defaultEmotion: 'neutral',
      defaultMood: 'cheeky',
      baseSpeed: 1.0,
      pitchSemitones: 0,
    },
  }),
];

export const DRAMATURG_PERSONAS: Readonly<Record<string, DramaturgPersonaProfile>> = Object.freeze(
  Object.fromEntries(RAW_LIST.map(p => [p.id, p])),
);

export const DRAMATURG_PERSONA_IDS: readonly string[] = Object.freeze(RAW_LIST.map(p => p.id));

/** Normalize underscore or uppercase aliases (`quest_architect` -> `quest-architect`) in O(N) linear time. */
export function normalizePersonaId(raw: string): string {
  const capped = raw.trim().slice(0, 128).toLowerCase();
  let out = '';
  let prevDash = true;
  for (let i = 0; i < capped.length; i++) {
    const c = capped.charCodeAt(i);
    const isAlnum = (c >= 97 && c <= 122) || (c >= 48 && c <= 57);
    if (isAlnum) {
      out += capped[i];
      prevDash = false;
    } else if (!prevDash) {
      out += '-';
      prevDash = true;
    }
  }
  while (out.endsWith('-')) {
    out = out.slice(0, -1);
  }
  return out;
}

export function getPersonaProfile(id: string): DramaturgPersonaProfile | undefined {
  return DRAMATURG_PERSONAS[normalizePersonaId(id)];
}

export function listPersonasForDomain(domain: DramaturgDomain): readonly DramaturgPersonaProfile[] {
  return RAW_LIST.filter(p => p.domain === domain);
}
