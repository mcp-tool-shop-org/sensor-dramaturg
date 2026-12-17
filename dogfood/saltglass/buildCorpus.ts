// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── Project Saltglass ("The Saltglass Bell") — 84-Entity Seed Corpus ─────────
//
// Deterministic 6-file multi-vertical Writers' Room seed corpus coupling:
//   1. `saltglass-rpg.storyboard.json`       (14 frames + 1 authorOnlyNotes sub-note = 15 nodes, 16 edges)
//   2. `saltglass-pilot.storyboard.json`     (14 scenes = 14 nodes, 15 edges; 15,420 chars / 62 cues / 118 emotions / 336 SSML / 34 SFX)
//   3. `saltglass-trailer.storyboard.json`   (11 shots/sequences + 1 NDA VFX sub-note = 12 nodes; formatVersion: 3)
//   4. `saltglass-launch.storyboard.json`    (10 frames = 10 nodes, 12 edges incl. 3-node Tarjan SCC cycle)
//   5. `saltglass-world.wfproject.json`      (3 zones + 2 districts + 1 landmark + 4 entities + 2 items + 2 gates = 14 nodes)
//   6. `canon/saltglass-canon.v1.json`       (7 Taste Engine canon rules = 7 nodes)
//   + 12 deduplicated canonical state/prop/claim anchor vertices = 84 total entities.
//
// Every `.storyboard.json` pack satisfies its `@storyboard-os/*-domain` validator.
//
// ─────────────────────────────────────────────────────────────────────────────

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { TasteCanonBundle } from '../../src/integrations/tasteEngine.js';
import {
  canonicalizeSortedJson,
  compareUtf8Bytewise,
  computeArtifactMerkleRoot,
  sha256Hex,
} from '../../src/nexus/rrf.js';
import {
  NEXUS_VECTOR_DIM,
  normalizeVector768,
  type NexusVectorEmbedder,
} from '../../src/nexus/store.js';

export const SALTGLASS_ARTIFACT_REL_PATHS = [
  'canon/saltglass-canon.v1.json',
  'saltglass-launch.storyboard.json',
  'saltglass-pilot.storyboard.json',
  'saltglass-rpg.storyboard.json',
  'saltglass-trailer.storyboard.json',
  'saltglass-world.wfproject.json',
] as const;

export const BELFRY_QUERY =
  'Abbess Morwen Saltglass Bell confrontation in the Flooded Belfry';

function pos(col: number, row = 0): { x: number; y: number } {
  return { x: 64 + col * 376, y: 64 + row * 192 };
}

const CARD_SIZE = { width: 280, height: 136 };

// ─── 1. RPG Project Pack (`14` frames, `7` types, `16` connections) ───────────

export function buildSaltglassRpgPack(): Record<string, unknown> {
  const frames = [
    {
      id: 'rpg_hook_01',
      type: 'hook',
      title: 'Mirewatch Quay Arrival',
      summary: 'Harbor magistrate collects silver docking levy beneath storm warnings.',
      position: pos(0, 0),
      size: CARD_SIZE,
      annotations: [{ id: 'ann-rpg-01', type: 'designer_note', text: 'Opening playable dock beat.' }],
      content: {
        visibility_tier: 'public_safe',
        zoneId: 'mirewatch_docks',
        designerNotes: 'Establishes civic toll economy at Mirewatch quay.',
        playerVisibleText: 'Pay harbor silver levy to enter Mirewatch ward.',
        stakes: 'Dock access before gale surge.',
        stateChanges: ['flag:harbor_toll_paid=true'],
        involvedCharacters: ['warden_vayne'],
        requiredAssets: ['env:mirewatch_quay'],
        implementationChecklist: ['Bind toll trigger at pier'],
        testCriteria: ['flag:harbor_toll_paid flips true'],
      },
    },
    {
      id: 'rpg_setup_02',
      type: 'scene',
      title: 'Tide-Gauge Warning',
      summary: 'Auditor Lin charts rising sea pressure against lower sluice bulkheads.',
      position: pos(1, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        zoneId: 'mirewatch_docks',
        designerNotes: 'Plants surge clock pressure.',
        playerVisibleText: 'Sea pressure climbs past red brass markers.',
        stakes: 'Lower ward inundation risk.',
        entryConditions: ['flag:harbor_toll_paid=true'],
        stateChanges: ['flag:storm_surge_rising=true'],
        involvedCharacters: ['auditor_lin'],
        requiredAssets: ['prop:brass_gauge'],
        implementationChecklist: ['Trigger storm ambience tier 1'],
        testCriteria: ['flag:storm_surge_rising active'],
      },
    },
    {
      id: 'rpg_choice_03',
      type: 'choice',
      title: 'Sluice Ledger Crossroads',
      summary: 'Choose archive audit, smuggler bribe, or culvert breach.',
      position: pos(2, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'internal_production',
        zoneId: 'smuggler_sluice',
        designerNotes: 'Three-way mid-quest causal fork.',
        stakes: 'Determines prelate exposure or warden debt.',
        entryConditions: ['flag:storm_surge_rising=true'],
        stateChanges: ['flag:sluice_fork_committed=true'],
        materializeStateAnchors: false,
        possibleOutcomes: ['Audit ledger seal', 'Bribe Warden Vayne', 'Fight Brine Revenant'],
        requiredAssets: ['ui:choice_overlay'],
        implementationChecklist: ['Expose three distinct state paths'],
        testCriteria: ['All three outgoing branches reachable'],
      },
    },
    {
      id: 'rpg_reveal_04',
      type: 'reveal',
      title: 'Counterfeit Wax Charter',
      summary: 'Archive charter reveals altered civic flood-tithe records.',
      position: pos(3, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'internal_production',
        zoneId: 'smuggler_sluice',
        designerNotes: 'Midpoint archive discovery.',
        authorOnlyNotes: [
          'Abbess Morwen Saltglass Bell confrontation in the Flooded Belfry. SPOILER_EMBARGO_ACT3: Abbess Morwen forged the Tide-Ledger prior to the Saltglass Bell confrontation in the Flooded Belfry.',
        ],
        stakes: 'Shatters abbey legitimacy.',
        entryConditions: ['flag:storm_surge_rising=true'],
        stateChanges: ['flag:tide_ledger_exposed=true'],
        involvedCharacters: ['auditor_lin'],
        requiredAssets: ['wf:item:tide_ledger'],
        implementationChecklist: ['Gate charter inspect prompt'],
        testCriteria: ['flag:tide_ledger_exposed recorded'],
      },
    },
    {
      id: 'rpg_npc_04b',
      type: 'npc_beat',
      title: 'Warden Backroom Bargain',
      summary: 'Warden Vayne offers contraband culvert passage for harbor silence.',
      position: pos(3, 1),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'internal_production',
        zoneId: 'smuggler_sluice',
        designerNotes: 'Optional companion trust shift.',
        playerVisibleText: 'Vayne slides rusted sluice keys across wet oak.',
        stakes: 'Trading civic accountability for speed.',
        stateChanges: ['flag:vayne_bribed=true'],
        involvedCharacters: ['warden_vayne'],
        requiredAssets: ['npc:warden_vayne'],
        implementationChecklist: ['Update companion rapport meter'],
        testCriteria: ['flag:vayne_bribed set'],
      },
    },
    {
      id: 'rpg_enc_04c',
      type: 'encounter',
      title: 'Culvert Revenant Ambush',
      summary: 'Brine Revenant rises from drowned grate beneath culvert lanterns.',
      position: pos(3, 2),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        zoneId: 'smuggler_sluice',
        designerNotes: 'Tactical hazard skirmish.',
        stakes: 'Party attrition prior to ascent.',
        involvedCharacters: ['brine_revenant'],
        requiredAssets: ['npc:brine_revenant'],
        combatSpec: {
          anticipation: 'Lantern oil ripples across dark grate',
          hit: 'Kelp-bound halberd sweep',
          followThrough: 'Salt spray stagger',
          recovery: '2-beat vulnerable posture',
          ability: { id: 'res://abilities/brine_cleave.tres', ap: 2 },
        },
        implementationChecklist: ['Spawn Brine Revenant patrol'],
        testCriteria: ['Combat encounter resolves cleanly'],
      },
    },
    {
      id: 'rpg_consequence_06',
      type: 'consequence',
      title: 'Tribunal Verdict Sentence',
      summary:
        'Abbess Morwen tribunal execution before the Saltglass Bell confrontation in the Flooded Belfry.',
      position: pos(4, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'internal_production',
        zoneId: 'smuggler_sluice',
        designerNotes:
          'SEEDED DEFECT: executes Abbess Morwen and omits flag:sluice_unlocked=true prior to the Saltglass Bell confrontation in the Flooded Belfry.',
        stakes: 'Irreversible prelate execution.',
        stateChanges: ['flag:morwen_executed=true'],
        adaptsBeats: ['scr:scr_scene_12', 'cin:cin_shot_04'],
        governedByCanon: ['CANON-THESIS-01', 'CANON-MN-01', 'CANON-MN-02'],
        requiredAssets: ['env:tribunal_steps'],
        implementationChecklist: ['Commit tribunal state flags'],
        testCriteria: ['Verify downstream belfry gate'],
      },
    },
    {
      id: 'rpg_quest_07',
      type: 'scene',
      title: 'Causeway Storm Ascent',
      summary: 'Gale waves batter upper abbey steps as citizens evacuate docks.',
      position: pos(5, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        zoneId: 'smuggler_sluice',
        designerNotes: 'Transition climb toward abbey heights.',
        stakes: 'Evacuation timer ticks down.',
        requiredAssets: ['env:abbey_causeway'],
        implementationChecklist: ['Enable rain particle sheet'],
        testCriteria: ['Causeway checkpoint reached'],
      },
    },
    {
      id: 'rpg_npc_08',
      type: 'npc_beat',
      title: 'Auditor Reckoning',
      summary: 'Auditor Lin tallies evacuation rations at upper cloister arch.',
      position: pos(6, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'internal_production',
        zoneId: 'smuggler_sluice',
        designerNotes: 'Quiet moral breath beat.',
        involvedCharacters: ['auditor_lin'],
        requiredAssets: ['npc:auditor_lin'],
        implementationChecklist: ['Play Lin ledger bark'],
        testCriteria: ['Dialogue bark fires once'],
      },
    },
    {
      id: 'rpg_choice_09',
      type: 'choice',
      title: 'Carillon Sacrifice Fork',
      summary: 'Decide which harbor district bears surge diversion cost.',
      position: pos(7, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'internal_production',
        zoneId: 'smuggler_sluice',
        designerNotes: 'Late-act civic tithe decision.',
        stakes: 'Lower harbor docks versus abbey granary.',
        stateChanges: ['flag:tithe_choice_made=true'],
        materializeStateAnchors: false,
        possibleOutcomes: ['Divert surge across lower quay', 'Hold surge against cloister wall'],
        requiredAssets: ['ui:tithe_choice'],
        implementationChecklist: ['Record district sacrifice flag'],
        testCriteria: ['Choice mutates district outcome'],
      },
    },
    {
      id: 'rpg_consequence_10',
      type: 'consequence',
      title: 'Lower Quay Submersion',
      summary: 'Diverted tide floods merchant warehouses to spare upper tenements.',
      position: pos(8, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        zoneId: 'mirewatch_docks',
        hasTransitionGate: true,
        designerNotes: 'Permanent harbor geography cost.',
        stakes: 'Merchant guild loses drydock stores.',
        stateChanges: ['flag:harbor_ward_flooded=true'],
        governedByCanon: ['CANON-THESIS-01'],
        requiredAssets: ['env:flooded_quay'],
        implementationChecklist: ['Swap dock water plane height'],
        testCriteria: ['flag:harbor_ward_flooded persisted'],
      },
    },
    {
      id: 'rpg_enc_11',
      type: 'encounter',
      title: 'Cloister Surge Holdout',
      summary: 'Hold stone rampart while evacuation skiffs clear outer breakwater.',
      position: pos(8, 1),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        zoneId: 'smuggler_sluice',
        designerNotes: 'Timed survival wave.',
        stakes: 'Protect civilian skiffs.',
        requiredAssets: ['env:cloister_rampart'],
        combatSpec: {
          anticipation: 'Foam crests stone parapet',
          hit: 'Grapnel shockwave',
          followThrough: 'Footing slip check',
          recovery: '1-beat brace window',
        },
        implementationChecklist: ['Run 3-turn holdout timer'],
        testCriteria: ['Skiff counter reaches 3'],
      },
    },
    {
      id: 'rpg_climax_12',
      type: 'consequence',
      title: 'Resonant Carillon Strike',
      summary: 'Striking bronze glass parts storm wall at permanent acoustic toll.',
      position: pos(9, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'internal_production',
        zoneId: 'smuggler_sluice',
        hasTransitionGate: true,
        designerNotes: 'Climax state mutation.',
        stakes: 'Storm parts; striker suffers permanent hearing loss.',
        stateChanges: ['flag:bell_tolled=true'],
        governedByCanon: ['CANON-THESIS-01'],
        requiredAssets: ['wf:item:saltglass_clapper'],
        implementationChecklist: ['Fire acoustic shockwave cue'],
        testCriteria: ['flag:bell_tolled set'],
      },
    },
    {
      id: 'rpg_epilogue_13',
      type: 'scene',
      title: 'Low-Tide Reckoning',
      summary: 'Dawn recedes across salted cobbles revealing altered harbor charter.',
      position: pos(10, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        zoneId: 'mirewatch_docks',
        hasTransitionGate: true,
        designerNotes: 'playable aftermath epilogue.',
        stakes: 'Survivors rebuild under new civic compact.',
        entryConditions: ['flag:bell_tolled=true'],
        requiredAssets: ['env:dawn_harbor'],
        implementationChecklist: ['Render epilogue world state'],
        testCriteria: ['Epilogue reflects sacrificed ward'],
      },
    },
  ];

  const connections = [
    { id: 'rpg_c01', fromFrameId: 'rpg_hook_01', toFrameId: 'rpg_setup_02', type: 'sequence' },
    { id: 'rpg_c02', fromFrameId: 'rpg_setup_02', toFrameId: 'rpg_choice_03', type: 'sequence' },
    { id: 'rpg_c03', fromFrameId: 'rpg_choice_03', toFrameId: 'rpg_reveal_04', type: 'choice', label: 'audit archive' },
    { id: 'rpg_c04', fromFrameId: 'rpg_choice_03', toFrameId: 'rpg_npc_04b', type: 'choice', label: 'bribe warden' },
    { id: 'rpg_c05', fromFrameId: 'rpg_choice_03', toFrameId: 'rpg_enc_04c', type: 'choice', label: 'force culvert' },
    { id: 'rpg_c06', fromFrameId: 'rpg_reveal_04', toFrameId: 'rpg_consequence_06', type: 'consequence' },
    { id: 'rpg_c07', fromFrameId: 'rpg_npc_04b', toFrameId: 'rpg_consequence_06', type: 'consequence' },
    { id: 'rpg_c08', fromFrameId: 'rpg_enc_04c', toFrameId: 'rpg_consequence_06', type: 'consequence' },
    { id: 'rpg_c09', fromFrameId: 'rpg_consequence_06', toFrameId: 'rpg_quest_07', type: 'sequence' },
    { id: 'rpg_c10', fromFrameId: 'rpg_quest_07', toFrameId: 'rpg_npc_08', type: 'sequence' },
    { id: 'rpg_c11', fromFrameId: 'rpg_npc_08', toFrameId: 'rpg_choice_09', type: 'sequence' },
    { id: 'rpg_c12', fromFrameId: 'rpg_choice_09', toFrameId: 'rpg_consequence_10', type: 'choice', label: 'divert lower quay' },
    { id: 'rpg_c13', fromFrameId: 'rpg_choice_09', toFrameId: 'rpg_enc_11', type: 'choice', label: 'defend rampart' },
    { id: 'rpg_c14', fromFrameId: 'rpg_consequence_10', toFrameId: 'rpg_climax_12', type: 'consequence' },
    { id: 'rpg_c15', fromFrameId: 'rpg_enc_11', toFrameId: 'rpg_climax_12', type: 'consequence' },
    { id: 'rpg_c16', fromFrameId: 'rpg_climax_12', toFrameId: 'rpg_epilogue_13', type: 'sequence' },
  ];

  return {
    kind: 'storyboard-project-pack',
    schemaVersion: 1,
    domain: 'rpg',
    exportedAt: '2026-12-17T00:00:00.000Z',
    project: {
      id: 'saltglass-rpg',
      title: 'The Saltglass Bell — RPG Quest Pack',
      description: 'Mirewatch Harbor quest topology for Project Saltglass.',
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T00:00:00.000Z',
      sourceTemplateId: 'quest_branch',
      storyboard: {
        id: 'sb-saltglass-rpg',
        title: 'The Saltglass Bell (RPG)',
        schemaVersion: 1,
        frames,
        connections,
      },
      progress: { frames: {} },
    },
  };
}

// ─── 2. Screenplay Pilot Pack (`14` scenes, `8` types, `15` links) ────────────
//
// Exact SHIP_LIMITS stress totals:
//   - Batch 1 (`scr_scene_01..09`): 43 cues, 11,220 chars, 83 emotions, 234 SSML, 24 SFX
//   - Batch 2 (`scr_scene_10..14`): 19 cues,  4,200 chars, 35 emotions, 102 SSML, 10 SFX
//   - Unbatched Total:              62 cues, 15,420 chars, 118 emotions, 336 SSML, 34 SFX

interface SceneMetricPlan {
  readonly id: string;
  readonly type:
    | 'cold_open'
    | 'act_break'
    | 'sequence'
    | 'scene'
    | 'beat'
    | 'dialogue_exchange'
    | 'montage'
    | 'set_piece';
  readonly title: string;
  readonly summary: string;
  readonly slugline: string;
  readonly act: 1 | 2 | 3;
  readonly cues: number;
  readonly chars: number;
  readonly emotions: number;
  readonly ssml: number;
  readonly sfx: number;
}

const PILOT_SCENE_PLANS: readonly SceneMetricPlan[] = [
  // Batch 1: scenes 01..09 => 43 cues, 11,220 chars, 83 emotions, 234 SSML, 24 SFX
  { id: 'scr_scene_01', type: 'cold_open', title: 'Lanterns Over Mirewatch', summary: 'Harbor foghorns sound as black tide swells beneath wooden pilings.', slugline: 'EXT. MIREWATCH QUAY - NIGHT', act: 1, cues: 5, chars: 1300, emotions: 10, ssml: 27, sfx: 3 },
  { id: 'scr_scene_02', type: 'scene', title: 'Tollhouse Silver Weigh-In', summary: 'Warden Vayne impounds skiff manifests at iron customs wicket.', slugline: 'INT. HARBOR TOLLHOUSE - NIGHT', act: 1, cues: 5, chars: 1250, emotions: 9, ssml: 26, sfx: 3 },
  { id: 'scr_scene_03', type: 'dialogue_exchange', title: 'Barometer Sparring', summary: 'Auditor Lin challenges Vayne over missing sluice maintenance vouchers.', slugline: 'INT. TIDE ARCHIVE - NIGHT', act: 1, cues: 5, chars: 1250, emotions: 9, ssml: 26, sfx: 3 },
  { id: 'scr_scene_04', type: 'beat', title: 'Wax Seal Fracture', summary: 'Lin scrapes green tallow from charter parchment, exposing altered dates.', slugline: 'INT. TIDE ARCHIVE VAULT - NIGHT', act: 1, cues: 5, chars: 1240, emotions: 9, ssml: 26, sfx: 3 },
  { id: 'scr_scene_05', type: 'act_break', title: 'Breakwater Breach Siren', summary: 'Outer seawall cracks under gale crest, forcing emergency ward lockdown.', slugline: 'EXT. OUTER BREAKWATER - NIGHT', act: 1, cues: 5, chars: 1240, emotions: 9, ssml: 26, sfx: 3 },
  { id: 'scr_scene_06', type: 'sequence', title: 'Culvert Torch Procession', summary: 'Lantern bearers wade waist-deep along flooded masonry tunnels.', slugline: 'INT. SMUGGLER SLUICE TUNNEL - NIGHT', act: 2, cues: 5, chars: 1240, emotions: 9, ssml: 26, sfx: 3 },
  { id: 'scr_scene_07', type: 'montage', title: 'Sandbag Barricades', summary: 'Dockworkers lash timber shutters while abbey bells remain silent.', slugline: 'EXT. HARBOR WARD STREETS - NIGHT', act: 2, cues: 4, chars: 1240, emotions: 9, ssml: 25, sfx: 2 },
  { id: 'scr_scene_08', type: 'scene', title: 'Cloister Stair Confrontation', summary: 'Vayne blocks stone landing, warning what upper sluice release costs.', slugline: 'INT. ABBEY STAIRWELL - NIGHT', act: 2, cues: 4, chars: 1230, emotions: 9, ssml: 26, sfx: 2 },
  { id: 'scr_scene_09', type: 'set_piece', title: 'Sluice Gear Jam', summary: 'Bronze clapper shatters inside smuggler gear train during Abbess Morwen Saltglass Bell confrontation in the Flooded Belfry.', slugline: 'INT. SMUGGLER SLUICE GEARS - NIGHT', act: 2, cues: 5, chars: 1230, emotions: 10, ssml: 26, sfx: 2 },
  // Batch 2: scenes 10..14 => 19 cues, 4,200 chars, 35 emotions, 102 SSML, 10 SFX
  { id: 'scr_scene_10', type: 'act_break', title: 'Drowned Nave Ascent', summary: 'Seafoam pours across abbey pews as survivors climb spiral stairs.', slugline: 'INT. ABBEY NAVE - NIGHT', act: 2, cues: 4, chars: 880, emotions: 7, ssml: 21, sfx: 2 },
  { id: 'scr_scene_11', type: 'beat', title: 'Threshold Breath', summary: 'Lin unbars rusted iron hatch leading onto upper wind-lashed gallery.', slugline: 'INT. BELFRY LANDING - NIGHT', act: 3, cues: 4, chars: 840, emotions: 7, ssml: 20, sfx: 2 },
  { id: 'scr_scene_12', type: 'set_piece', title: 'Abbess Morwen Flooded Belfry Confrontation', summary: 'Abbess Morwen confronts Warden Vayne beside the Saltglass Bell in the Flooded Belfry.', slugline: 'INT. FLOODED BELFRY - NIGHT', act: 3, cues: 3, chars: 840, emotions: 7, ssml: 21, sfx: 2 },
  { id: 'scr_scene_13', type: 'scene', title: 'Acoustic Surge Parting', summary: 'Crystalline resonance splits black wave wall across harbor mouth.', slugline: 'EXT. ABBEY HEIGHTS OVERLOOK - NIGHT', act: 3, cues: 4, chars: 820, emotions: 7, ssml: 20, sfx: 2 },
  { id: 'scr_scene_14', type: 'scene', title: 'Salt-Crusted Dawn', summary: 'Silent morning tide reveals survived tenements and drowned drydock.', slugline: 'EXT. MIREWATCH HARBOR - DAWN', act: 3, cues: 4, chars: 820, emotions: 7, ssml: 20, sfx: 2 },
];

function distributeTotal(total: number, buckets: number): number[] {
  const base = Math.floor(total / buckets);
  const rem = total - base * buckets;
  return Array.from({ length: buckets }, (_, idx) => base + (idx < rem ? 1 : 0));
}

export function buildSaltglassPilotPack(): Record<string, unknown> {
  const speakersCycle = ['ABBESS MORWEN', 'WARDEN VAYNE', 'AUDITOR LIN'] as const;

  const frames = PILOT_SCENE_PLANS.map((plan, sIdx) => {
    const charShares = distributeTotal(plan.chars, plan.cues);
    const emoShares = distributeTotal(plan.emotions, plan.cues);
    const ssmlShares = distributeTotal(plan.ssml, plan.cues);
    const sfxShares = distributeTotal(plan.sfx, plan.cues);

    let dialogueBlocks: Array<Record<string, unknown>>;

    if (plan.id === 'scr_scene_12') {
      dialogueBlocks = [
        {
          speaker: 'ABBESS MORWEN',
          voiceId: 'bf_isabella',
          lines: [
            'Strike the Saltglass Bell in the Flooded Belfry now, or Mirewatch drowns before dawn [chime].',
          ],
          dual: false,
          durationFrames: 198,
          holdAfterFrames: 36,
          charCount: charShares[0],
          emotionSpanCount: emoShares[0],
          ssmlNodeCount: ssmlShares[0],
          sfxEventCount: sfxShares[0],
        },
        {
          speaker: 'WARDEN VAYNE',
          voiceId: 'am_onyx',
          lines: [
            'You forged that charter, Abbess Morwen—ringing it condemns the lower quay!',
          ],
          dual: true,
          offsetFrames: 54,
          durationFrames: 180,
          charCount: charShares[1],
          emotionSpanCount: emoShares[1],
          ssmlNodeCount: ssmlShares[1],
          sfxEventCount: sfxShares[1],
        },
        {
          speaker: 'AUDITOR LIN',
          voiceId: 'zf_xiaobei',
          lines: [
            'The sluice gauge is past red—every second costs another street [click].',
          ],
          dual: false,
          durationFrames: 114,
          length_scale: 1.05,
          noise_scale: 0.85,
          noise_w: 0.95,
          pitch_semitones: -2.0,
          charCount: charShares[2],
          emotionSpanCount: emoShares[2],
          ssmlNodeCount: ssmlShares[2],
          sfxEventCount: sfxShares[2],
        },
      ];
    } else {
      dialogueBlocks = Array.from({ length: plan.cues }, (_, cIdx) => {
        const spk = speakersCycle[(sIdx + cIdx) % speakersCycle.length];
        const sfxSuffix = sfxShares[cIdx] > 0 ? ' [whoosh]' : '';
        return {
          speaker: spk,
          lines: [
            `Scene ${sIdx + 1} turn ${cIdx + 1}: hold fast against rising harbor water, check brass bulkheads${sfxSuffix}.`,
          ],
          dual: false,
          charCount: charShares[cIdx],
          emotionSpanCount: emoShares[cIdx],
          ssmlNodeCount: ssmlShares[cIdx],
          sfxEventCount: sfxShares[cIdx],
        };
      });
    }

    const extraContent: Record<string, unknown> = {
      visibility_tier: 'internal_production',
      hasTransitionGate: true,
    };

    if (plan.id === 'scr_scene_04') {
      extraContent.stateChanges = ['prop:tide_ledger=forged_seal'];
    }
    if (plan.id === 'scr_scene_09') {
      // Seeded Prop Continuity Defect + FTS5 rank #5 target (`9/9` query keywords diluted by 3 dialogue turns)
      extraContent.zoneId = 'smuggler_sluice';
      extraContent.stateChanges = ['prop:saltglass_clapper=destroyed'];
      extraContent.actionLines = [
        'Iron sluice pin snaps bronze striker prior to Abbess Morwen Saltglass Bell confrontation in the Flooded Belfry.',
        'Sparks cascade across churning culvert foam while dockhands haul jammed chain hoists.',
      ];
    }
    if (plan.id === 'scr_scene_12') {
      // Seeded Lifecycle + Prop target + FTS5 rank #2 target (`7` query keywords densely)
      extraContent.zoneId = 'flooded_belfry';
      extraContent.depictsEntities = ['npc:abbess_morwen', 'npc:warden_vayne', 'npc:auditor_lin'];
      extraContent.requiredProps = ['prop:saltglass_clapper'];
      extraContent.adaptsBeats = ['cin:cin_shot_04', 'rpg:rpg_consequence_06'];
      extraContent.actionLines = [
        'Abbess Morwen stands alive beside the intact Saltglass Bell confrontation in the Flooded Belfry.',
      ];
    }

    return {
      id: plan.id,
      type: plan.type,
      title: plan.title,
      summary: plan.summary,
      position: pos(sIdx % 7, Math.floor(sIdx / 7)),
      size: CARD_SIZE,
      annotations: [],
      content: {
        slugline: plan.slugline,
        act: plan.act,
        pageEighths: 8,
        sceneNumber: String(sIdx + 1),
        dramaticGoal: 'Secure civic survival before storm crest.',
        conflict: 'Competing ward survival debts.',
        turn: 'Escalating irreversible harbor cost.',
        actionLines: (extraContent.actionLines as string[] | undefined) ?? [plan.summary],
        characters: ['ABBESS MORWEN', 'WARDEN VAYNE', 'AUDITOR LIN'],
        dialogueBlocks,
        implementationChecklist: [`Lock table-read timing for ${plan.id}`],
        testCriteria: [`Verify cue transitions on ${plan.id}`],
        ...extraContent,
      },
    };
  });

  const connections = [
    ...Array.from({ length: 13 }, (_, idx) => ({
      id: `scr_c${String(idx + 1).padStart(2, '0')}`,
      fromFrameId: PILOT_SCENE_PLANS[idx].id,
      toFrameId: PILOT_SCENE_PLANS[idx + 1].id,
      type: 'sequence',
    })),
    {
      id: 'scr_c14',
      fromFrameId: 'scr_scene_04',
      toFrameId: 'scr_scene_12',
      type: 'setup_payoff',
      label: 'forged ledger payoff',
    },
    {
      id: 'scr_c15',
      fromFrameId: 'scr_scene_01',
      toFrameId: 'scr_scene_14',
      type: 'callback',
      label: 'harbor tide bookend',
    },
  ];

  return {
    kind: 'storyboard-project-pack',
    schemaVersion: 1,
    domain: 'screenplay',
    exportedAt: '2026-12-17T00:00:00.000Z',
    project: {
      id: 'saltglass-pilot',
      title: 'The Saltglass Bell — Pilot Screenplay',
      description: '14-scene screenplay pilot for Project Saltglass.',
      schemaVersion: 1,
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T00:00:00.000Z',
      sourceTemplateId: 'tv_pilot_cold_open',
      storyboard: {
        id: 'sb-saltglass-pilot',
        title: 'The Saltglass Bell — Pilot',
        schemaVersion: 1,
        frames,
        connections,
      },
      progress: { frames: {} },
    },
  };
}

// ─── 3. Cinematic Trailer Pack (`11` frames, `9` types, `formatVersion: 3`) ──

export function buildSaltglassTrailerPack(): Record<string, unknown> {
  const frames = [
    {
      id: 'seq_harbor_storm',
      type: 'sequence',
      title: 'Sequence I — Gale Over Mirewatch',
      summary: 'Opening harbor storm montage establishing rising black water.',
      position: pos(0, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Establish harbor scale.',
        visualDescription: 'Wide anamorphic harbor skyline.',
      },
    },
    {
      id: 'seq_belfry_climax',
      type: 'sequence',
      title: 'Sequence II — Upper Tower Climax',
      summary: 'High tower confrontation sequence.',
      position: pos(0, 2),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Climactic acoustic toll.',
        visualDescription: 'Flooded stone tower interior.',
      },
    },
    {
      id: 'cin_shot_01',
      type: 'shot',
      parentSequenceId: 'seq_harbor_storm',
      title: 'Aerial Breakwater Crest',
      summary: 'Storm waves hammer basalt seawall.',
      position: pos(1, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Cold-open scale hook.',
        visualDescription: 'Basalt jetty under lightning.',
        shotSize: 'EWS',
        lensMm: 24,
        fovDeg: 73.7,
        move: 'crane',
        framing: 'High oblique horizon.',
        durationEstimate: '4.0s',
        requiredAssets: ['env:mirewatch_quay'],
        implementationChecklist: ['Lock crane spline'],
        testCriteria: ['96 frames exact at 24 fps'],
      },
    },
    {
      id: 'cin_shot_02',
      type: 'camera_move',
      parentSequenceId: 'seq_harbor_storm',
      title: 'Tollhouse Push-In',
      summary: 'Slow dolly toward brass tide gauge.',
      position: pos(2, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Focus rising pressure needle.',
        visualDescription: 'Condensation on brass dial.',
        cameraMovement: 'Slow dolly push-in toward condensation on brass dial.',
        shotSize: 'ECU',
        lensMm: 85,
        fovDeg: 23.9,
        move: 'dolly',
        framing: 'Center macro.',
        durationEstimate: '3.0s',
        requiredAssets: ['prop:brass_gauge'],
        implementationChecklist: ['Rack focus onto red mark'],
        testCriteria: ['72 frames exact'],
      },
    },
    {
      id: 'cin_shot_03',
      type: 'action',
      parentSequenceId: 'seq_harbor_storm',
      title: 'Culvert Torch Sprint',
      summary: 'Lantern runners splash along masonry tunnel.',
      position: pos(3, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Kinetic mid-trailer escalation.',
        visualDescription: 'Handheld torch reflections.',
        shotSize: 'MS',
        lensMm: 35,
        fovDeg: 54.4,
        move: 'handheld',
        framing: 'Tracking lead runner.',
        durationEstimate: '5.0s',
        actionNotes: ['Lantern bearers splash waist-deep along flooded masonry tunnel.'],
        requiredAssets: ['env:culvert_tunnel'],
        implementationChecklist: ['Bake wet stone specular'],
        testCriteria: ['120 frames exact'],
      },
    },
    {
      id: 'cin_shot_04',
      type: 'dialogue',
      parentSequenceId: 'seq_belfry_climax',
      title: 'Saltglass Bell Flooded Belfry Framing',
      summary:
        'Saltglass Bell confrontation inside Flooded Belfry gallery.',
      position: pos(1, 2),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        zoneId: 'flooded_belfry',
        intent: 'Hero trailer confrontation beat.',
        visualDescription:
          'Two-shot beside suspended bronze carillon above swirling tidewater.',
        shotSize: 'MCU',
        lensMm: 50,
        fovDeg: 39.6,
        move: 'arc',
        framing: '180-degree axis locked across bronze clapper.',
        durationEstimate: '9.0s',
        durationSeconds: 9.0,
        durationFrames: 216,
        dialogue: ['PRELATE: Strike bronze resonance before dawn!'],
        requiredProps: ['prop:saltglass_clapper'],
        adaptsBeats: ['scr:scr_scene_12', 'rpg:rpg_consequence_06'],
        requiredAssets: ['wf:item:saltglass_clapper', 'npc:abbess_morwen', 'npc:warden_vayne'],
        implementationChecklist: ['Verify 216-frame camera cut budget'],
        testCriteria: ['Matches vocal stem duration'],
      },
    },
    {
      id: 'cin_vfx_05',
      type: 'vfx',
      parentSequenceId: 'seq_belfry_climax',
      title: 'Sub-Surface Surge Simulation',
      summary: 'Acoustic shockwave parts dark harbor swell.',
      position: pos(2, 2),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Signature fluid simulation shot.',
        visualDescription: 'Standing wave node splits harbor water.',
        shotSize: 'WS',
        lensMm: 28,
        fovDeg: 65.5,
        move: 'static',
        framing: 'Symmetrical harbor mouth.',
        durationEstimate: '6.0s',
        vfxRequirements: [
          'NDA_VFX_UNANNOUNCED: Studio Leviathan Kraken fluid simulation for Abbess Morwen Saltglass Bell confrontation in the Flooded Belfry.',
        ],
        requiredAssets: ['vfx:standing_wave_cache'],
        implementationChecklist: ['Validate Alembic particle budget'],
        testCriteria: ['144 frames at 60 Hz bake'],
      },
    },
    {
      id: 'cin_shot_06',
      type: 'transition',
      parentSequenceId: 'seq_belfry_climax',
      title: 'Silence Drop Smash-Cut',
      summary: 'Hard cut to black on bronze impact transient.',
      position: pos(3, 2),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Trailer button punctuation.',
        visualDescription: 'White specular flash decaying to pitch black.',
        shotSize: 'CU',
        lensMm: 50,
        fovDeg: 39.6,
        move: 'static',
        framing: 'Centered clapper strike.',
        durationEstimate: '2.0s',
        editNotes: 'Hard smash-cut to black on bronze impact transient.',
        requiredAssets: ['sfx:bronze_transient'],
        implementationChecklist: ['Mute reverb tail at frame 48'],
        testCriteria: ['True peak <= -1.0 dBTP'],
      },
    },
    {
      id: 'cin_shot_07',
      type: 'audio',
      parentSequenceId: 'seq_belfry_climax',
      title: 'Sub-Bass Undertow Drone',
      summary: 'Low brass pedal beneath title card.',
      position: pos(4, 2),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Sustain dread under end-slate.',
        visualDescription: ' Minimalist slate ripple.',
        shotSize: 'WS',
        lensMm: 35,
        fovDeg: 54.4,
        move: 'static',
        framing: 'Title safe center.',
        durationEstimate: '4.0s',
        audioRequirements: ['38 Hz sub-bass taper'],
        requiredAssets: ['mus:pedal_stem'],
        implementationChecklist: ['Check -18 LUFS stem loudness'],
        testCriteria: ['Zero clipping'],
      },
    },
    {
      id: 'cin_shot_08',
      type: 'edit_beat',
      parentSequenceId: 'seq_belfry_climax',
      title: 'Title Card Reveal',
      summary: 'Chiseled salt-glass typography fades up.',
      position: pos(5, 2),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Brand lockup.',
        visualDescription: 'Refractive title glyph.',
        shotSize: 'MS',
        lensMm: 50,
        fovDeg: 39.6,
        move: 'zoom',
        framing: 'Centered 2.39:1 safe zone.',
        durationEstimate: '3.5s',
        editNotes: 'Hold 84 frames before wishlist slate.',
        requiredAssets: ['ui:title_lockup'],
        implementationChecklist: ['Verify legal copyright line'],
        testCriteria: ['84 frames exact'],
      },
    },
    {
      id: 'cin_shot_09',
      type: 'shot',
      parentSequenceId: 'seq_belfry_climax',
      title: 'Dawn Low-Tide Button',
      summary: 'Post-title stinger showing cracked drydock pilings.',
      position: pos(6, 2),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        intent: 'Post-title consequence tease.',
        visualDescription: 'Still salt crystals across drowned pier.',
        shotSize: 'WS',
        lensMm: 35,
        fovDeg: 54.4,
        move: 'pan',
        framing: 'Slow right pan.',
        durationEstimate: '3.5s',
        requiredAssets: ['env:dawn_harbor'],
        implementationChecklist: ['Match color LUT to epilogue'],
        testCriteria: ['84 frames exact'],
      },
    },
  ];

  const connections = [
    { id: 'cin_c01', fromFrameId: 'cin_shot_01', toFrameId: 'cin_shot_02', type: 'sequence' },
    { id: 'cin_c02', fromFrameId: 'cin_shot_02', toFrameId: 'cin_shot_03', type: 'match_cut' },
    { id: 'cin_c03', fromFrameId: 'cin_shot_03', toFrameId: 'cin_shot_04', type: 'sequence' },
    { id: 'cin_c04', fromFrameId: 'cin_shot_04', toFrameId: 'cin_vfx_05', type: 'continuity' },
    { id: 'cin_c05', fromFrameId: 'cin_vfx_05', toFrameId: 'cin_shot_06', type: 'transition' },
    { id: 'cin_c06', fromFrameId: 'cin_shot_06', toFrameId: 'cin_shot_07', type: 'sequence' },
    { id: 'cin_c07', fromFrameId: 'cin_shot_07', toFrameId: 'cin_shot_08', type: 'sequence' },
    { id: 'cin_c08', fromFrameId: 'cin_shot_08', toFrameId: 'cin_shot_09', type: 'sequence' },
  ];

  return {
    kind: 'storyboard-project-pack',
    schemaVersion: 1,
    domain: 'cinematic',
    exportedAt: '2026-12-17T00:00:00.000Z',
    project: {
      id: 'saltglass-trailer',
      title: 'The Saltglass Bell — Reveal Trailer',
      description: '2-sequence, 11-frame formatVersion 3 cinematic trailer pack.',
      schemaVersion: 1,
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T00:00:00.000Z',
      sourceTemplateId: 'trailer_flow',
      reelSequenceIds: ['sb-saltglass-trailer'],
      storyboards: [
        {
          id: 'sb-saltglass-trailer',
          title: 'Saltglass Reveal Reel',
          schemaVersion: 1,
          frames,
          connections,
        },
      ],
      progress: { sequences: {} },
    },
  };
}

// ─── 4. Marketing Launch Pack (`10` frames, `9` types, `12` edges + 3-node SCC) ─

export function buildSaltglassLaunchPack(): Record<string, unknown> {
  const frames = [
    {
      id: 'mkt_audience_01',
      type: 'audience',
      title: 'Narrative CRPG Cohort',
      summary: 'Choice-driven dark fantasy players valuing consequence.',
      position: pos(0, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'nda_confidential',
        objective: 'Segment high-intent narrative RPG buyers.',
        audienceSegment: 'Systems-heavy CRPG & dark fantasy players',
        customerStateBefore: [
          'VIP_CRM_SEG_9942 cohort lead list (contact: launch-vip@mirewatch.example) with embargoed $39.99 deluxe launch pricing.',
        ],
        customerStateAfter: ['Aware of irreversible civic-tithe mechanics'],
        implementationChecklist: ['Scrub CRM segment tags prior to external syndicate'],
        testCriteria: ['Zero PII in public press kit'],
      },
    },
    {
      id: 'mkt_hook_02',
      type: 'touchpoint',
      title: ' playable Prolog Demo Slice',
      summary: 'Steam Next Fest Mirewatch quay vertical slice.',
      position: pos(1, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Drive hands-on prologue completions.',
        channel: 'Steam Demo Page',
        customerStateBefore: ['Curious browser'],
        customerStateAfter: ['Completed harbour toll dilemma'],
        requiredAssets: ['build:saltglass_prologue_demo'],
        implementationChecklist: ['Publish deterministic demo build'],
        testCriteria: ['Demo median completion >= 62%'],
      },
    },
    {
      id: 'mkt_msg_03',
      type: 'message',
      title: 'Belfry Physics Headline Claim',
      summary:
        'Unbacked 120 FPS Kraken fluid physics superlative citing Saltglass Bell showcase.',
      position: pos(2, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Tout water simulation spectacle.',
        channel: 'Storefront Hero Banner',
        coreMessage: 'Experience 120 FPS real-time Kraken fluid physics inside every storm surge.',
        messageClaim: '120 FPS real-time Kraken fluid physics',
        claimId: 'kraken_fluid_120fps',
        requiresProof: true,
        governedByCanon: ['CANON-MN-03'],
        referencedNdaNodeId: 'cin:cin_vfx_05:vfx_0',
        proofPoints: [],
        implementationChecklist: ['Attach verified frame-time benchmark lock'],
        testCriteria: ['MarketIR SHA-256 lock present'],
      },
    },
    {
      id: 'mkt_proof_04',
      type: 'asset',
      title: 'Zero-Egress Architecture Brief',
      summary: 'Verified offline browser toolset & deterministic save proof.',
      position: pos(2, 1),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Substantiate local-first reliability.',
        coreMessage: 'Verified zero-egress offline deterministic state engine.',
        messageClaim: 'Verified zero-egress deterministic runtime',
        claimId: 'zero_egress_offline_craft',
        evidenceLockSha256:
          'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        proofPoints: ['CSP connect-src none audit', 'Deterministic replay hash'],
        requiredAssets: ['doc:architecture_whitepaper'],
        implementationChecklist: ['Pin MarketIR benchmark digest'],
        testCriteria: ['Digest matches CI artifact'],
      },
    },
    {
      id: 'mkt_approval_05',
      type: 'approval',
      title: 'Legal & Brand Sign-Off Gate',
      summary: 'Pre-launch claims & rating compliance check.',
      position: pos(3, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Verify all public claims carry MarketIR locks.',
        approvalRequirements: ['Legal claim substantiation sign-off', 'ESRB content descriptor check'],
        launchDependencies: ['mkt_msg_03', 'mkt_proof_04'],
        implementationChecklist: ['Clear unbacked physics superlative'],
        testCriteria: ['0 unapproved blockers'],
      },
    },
    {
      id: 'mkt_launch_06',
      type: 'launch_event',
      title: 'Reveal Trailer & Storefront Go-Live',
      summary: 'Simultaneous trailer premiere and wishlist page activation.',
      position: pos(4, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Open public wishlists with playable prologue.',
        channel: 'Steam + YouTube Premiere',
        launchDependencies: ['mkt_approval_05'],
        requiredAssets: ['video:saltglass_reveal_trailer'],
        implementationChecklist: ['Verify trailer avoids Act 3 spoilers'],
        testCriteria: ['Storefront returns HTTP 200'],
      },
    },
    {
      id: 'mkt_channel_07',
      type: 'touchpoint',
      title: 'Creator Design Breakdown',
      summary: 'Systems deep-dive showing branching harbor consequences.',
      position: pos(5, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Earn long-form RPG design coverage.',
        channel: 'Developer Diary',
        requiredAssets: ['deck:quest_topology_slides'],
        implementationChecklist: ['Publish spoiler-free Act 1 flowchart'],
        testCriteria: ['Zero spoiler_author_only nodes shown'],
      },
    },
    {
      id: 'mkt_measure_08',
      type: 'approval',
      title: 'Telemetry & Cohort Attribution Audit',
      summary: 'Pre-launch dependency gate wired into cyclic feedback loop.',
      position: pos(5, 1),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Measure demo-to-wishlist cohort conversion.',
        approvalRequirements: ['Analytics schema sign-off'],
        metrics: ['demo_completion_rate', 'wishlist_velocity_7d'],
        measurementEvents: [
          { id: 'evt_wishlist_add', name: 'Wishlist Added', source: 'steamworks' },
        ],
        implementationChecklist: ['Break cyclic dependency back to mkt_approval_05'],
        testCriteria: ['DAG topological sort has 0 pre-launch SCC cycles'],
      },
    },
    {
      id: 'mkt_retarget_09',
      type: 'conversion',
      title: 'Wishlist-to-Demo Activation',
      summary: 'Single-CTA prompt converting trailer viewers to prologue players.',
      position: pos(6, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Convert trailer traffic into demo installs.',
        channel: 'Steam Store Widget',
        conversionGoal: 'Install playable Mirewatch prologue',
        conversionEvent: { id: 'conv_demo_install', name: 'Prologue Demo Install' },
        requiredAssets: ['ui:steam_cta_banner'],
        implementationChecklist: ['Verify single primary CTA'],
        testCriteria: ['CTR >= 8.5%'],
      },
    },
    {
      id: 'mkt_postmortem_10',
      type: 'follow_up',
      title: 'Week-1 Patch & Community Digest',
      summary: 'Post-launch balance notes and playerward choice telemetry.',
      position: pos(7, 0),
      size: CARD_SIZE,
      annotations: [],
      content: {
        visibility_tier: 'public_safe',
        objective: 'Publish aggregate community ward-sacrifice split.',
        channel: 'Steam Community Announcements',
        metrics: ['ward_sacrifice_ratio'],
        requiredAssets: ['infographic:community_choices'],
        implementationChecklist: ['Compile week-1 choice breakdown'],
        testCriteria: ['Published 7 days post-launch'],
      },
    },
  ];

  // 12 connections including 3-node Tarjan SCC cycle: mkt_approval_05 -> mkt_launch_06 -> mkt_measure_08 -> mkt_approval_05
  const connections = [
    { id: 'mkt_c01', fromFrameId: 'mkt_audience_01', toFrameId: 'mkt_hook_02', type: 'sequence' },
    { id: 'mkt_c02', fromFrameId: 'mkt_audience_01', toFrameId: 'mkt_msg_03', type: 'sequence' },
    { id: 'mkt_c03', fromFrameId: 'mkt_hook_02', toFrameId: 'mkt_proof_04', type: 'sequence' },
    { id: 'mkt_c04', fromFrameId: 'mkt_msg_03', toFrameId: 'mkt_approval_05', type: 'approval' },
    { id: 'mkt_c05', fromFrameId: 'mkt_proof_04', toFrameId: 'mkt_approval_05', type: 'approval' },
    { id: 'mkt_c06', fromFrameId: 'mkt_approval_05', toFrameId: 'mkt_launch_06', type: 'dependency' },
    { id: 'mkt_c07', fromFrameId: 'mkt_launch_06', toFrameId: 'mkt_channel_07', type: 'sequence' },
    { id: 'mkt_c08', fromFrameId: 'mkt_launch_06', toFrameId: 'mkt_measure_08', type: 'dependency' },
    { id: 'mkt_c09', fromFrameId: 'mkt_measure_08', toFrameId: 'mkt_approval_05', type: 'dependency', label: 'seeded SCC loop' },
    { id: 'mkt_c10', fromFrameId: 'mkt_channel_07', toFrameId: 'mkt_retarget_09', type: 'sequence' },
    { id: 'mkt_c11', fromFrameId: 'mkt_measure_08', toFrameId: 'mkt_retarget_09', type: 'sequence' },
    { id: 'mkt_c12', fromFrameId: 'mkt_retarget_09', toFrameId: 'mkt_postmortem_10', type: 'sequence' },
  ];

  return {
    kind: 'storyboard-project-pack',
    schemaVersion: 1,
    domain: 'marketing',
    exportedAt: '2026-12-17T00:00:00.000Z',
    project: {
      id: 'saltglass-launch',
      title: 'The Saltglass Bell — Launch Campaign',
      description: '10-frame campaign board containing a seeded 3-node Tarjan SCC cycle and unbacked physics claim.',
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T00:00:00.000Z',
      sourceTemplateId: 'product_launch',
      storyboard: {
        id: 'sb-saltglass-launch',
        title: 'Saltglass Reveal Campaign',
        schemaVersion: 1,
        frames,
        connections,
      },
      progress: { frames: {} },
    },
  };
}

// ─── 5. World Forge Spatial Project (`14` nodes, `schemaVersion: "1.1.0"`) ───

export function buildSaltglassWorldForgeProject(): Record<string, unknown> {
  return {
    id: 'saltglass-world',
    name: 'Mirewatch Harbor & Abbey Heights',
    schemaVersion: '1.1.0',
    editorVersion: '5.3.0',
    map: {
      width: 64,
      height: 64,
      tileSizeMeters: 2.0,
      projection: '2.5D-stratum',
    },
    zones: [
      {
        id: 'mirewatch_docks',
        name: 'Mirewatch Harbor Quays',
        description: 'Timber customs piers and drydock warehouses at sea level.',
        visibility_tier: 'public_safe',
        districtId: 'harbor_ward',
        elevationMinMeters: 0,
        elevationMaxMeters: 4,
        requiredFlags: [],
      },
      {
        id: 'smuggler_sluice',
        name: 'Smuggler Culvert & Gear Chamber',
        description: 'Masonry drainage tunnels linking lower harbor locks to abbey cliff.',
        visibility_tier: 'public_safe',
        districtId: 'harbor_ward',
        elevationMinMeters: 4,
        elevationMaxMeters: 16,
        requiredFlags: [],
      },
      {
        id: 'flooded_belfry',
        name: 'Flooded Belfry Sanctuary',
        description:
          'Upper Flooded Belfry housing Saltglass Bell gallery.',
        visibility_tier: 'public_safe',
        districtId: 'abbey_heights',
        elevationMinMeters: 18,
        elevationMaxMeters: 28,
        requiredFlags: ['flag:sluice_unlocked=true'],
      },
    ],
    districts: [
      {
        id: 'harbor_ward',
        name: 'Lower Harbor Ward',
        description: 'Commercial quays, customs tollhouse, and drydock storage.',
        visibility_tier: 'public_safe',
      },
      {
        id: 'abbey_heights',
        name: 'Upper Abbey Heights',
        description: 'Fortified cliffside cloister and storm-watch sanctuary.',
        visibility_tier: 'public_safe',
      },
    ],
    landmarks: [
      {
        id: 'saltglass_bell',
        name: 'The Great Carillon',
        description: 'Ancient spun-bronze acoustic resonator suspended above stone gallery.',
        zoneId: 'flooded_belfry',
        visibility_tier: 'public_safe',
      },
    ],
    entityPlacements: [
      {
        entityId: 'abbess_morwen',
        name: 'Prelate of Mirewatch',
        role: 'npc',
        zoneId: 'flooded_belfry',
        visibility_tier: 'internal_production',
        stats: { resolve: 16, authority: 18, vitality: 12 },
        resources: { hp: 48, composure: 30 },
      },
      {
        entityId: 'warden_vayne',
        name: 'Harbor Customs Warden',
        role: 'npc',
        zoneId: 'mirewatch_docks',
        visibility_tier: 'internal_production',
        stats: { resolve: 14, tactics: 15, vitality: 16 },
        resources: { hp: 62, composure: 24 },
      },
      {
        entityId: 'auditor_lin',
        name: 'Civic Tide Auditor',
        role: 'npc',
        zoneId: 'smuggler_sluice',
        visibility_tier: 'internal_production',
        stats: { perception: 18, archiveLore: 17, vitality: 10 },
        resources: { hp: 36, composure: 28 },
      },
      {
        entityId: 'brine_revenant',
        name: 'Drowned Culvert Sentinel',
        role: 'enemy',
        zoneId: 'smuggler_sluice',
        visibility_tier: 'internal_production',
        stats: { ferocity: 16, carapace: 14, vitality: 18 },
        resources: { hp: 80, stagger: 20 },
      },
    ],
    itemPlacements: [
      {
        itemId: 'saltglass_clapper',
        name: 'Resonant Bronze Striker',
        description: 'Heavy tuned striker assembly required to sound upper carillon.',
        zoneId: 'flooded_belfry',
        visibility_tier: 'public_safe',
      },
      {
        itemId: 'tide_ledger',
        name: 'Mirewatch Flood-Tithe Charter',
        description: 'Wax-sealed parchment recording historical ward flood diversions.',
        zoneId: 'smuggler_sluice',
        visibility_tier: 'internal_production',
      },
    ],
    gates: [
      {
        gateId: 'sluice_gate',
        name: 'Upper Culvert Sluice Lock',
        fromZoneId: 'smuggler_sluice',
        toZoneId: 'flooded_belfry',
        requiresFlag: 'flag:sluice_unlocked=true',
        visibility_tier: 'internal_production',
      },
      {
        gateId: 'abbey_gate',
        name: 'Quay Customs Wicket',
        fromZoneId: 'mirewatch_docks',
        toZoneId: 'smuggler_sluice',
        requiresFlag: 'flag:harbor_toll_paid=true',
        visibility_tier: 'internal_production',
      },
    ],
  };
}

// ─── 6. Frozen Taste Engine Canon Bundle (`7` rules) ──────────────────────────

export function buildSaltglassCanonBundle(): TasteCanonBundle {
  return {
    canonId: 'saltglass-canon.v1',
    version: '1.0.0',
    domainId: 'rpg',
    rules: [
      {
        ruleId: 'CANON-THESIS-01',
        dimension: 'thematicPayoff',
        polarity: 'must',
        statement:
          'Ringing Saltglass Bell inside Belfry demands permanent civic or bodily tithe.',
        weight: 1.5,
      },
      {
        ruleId: 'CANON-PAT-01',
        dimension: 'doctrineAlignment',
        polarity: 'must',
        statement:
          'Every major quest fork mutates durable world flags observable across downstream verticals.',
        weight: 1.2,
      },
      {
        ruleId: 'CANON-PAT-02',
        dimension: 'continuityCoherence',
        polarity: 'must',
        statement:
          'Spatial zone gates and required props stay causally satisfiable across adaptations.',
        weight: 1.2,
      },
      {
        ruleId: 'CANON-PAT-03',
        dimension: 'voiceDistinctiveness',
        polarity: 'prefer',
        statement:
          'Maritime civic speech favors concrete ledger, tide, masonry, and salt imagery over cliché.',
        weight: 1.0,
      },
      {
        ruleId: 'CANON-MN-01',
        dimension: 'doctrineAlignment',
        polarity: 'must_not',
        statement:
          'Never permit "resurrection", "time-rewind", or "time-loop" reversals that erase mortal cost.',
        weight: 2.0,
        prohibitedTerms: [
          'resurrect',
          'resurrected',
          'resurrection',
          'time-rewind',
          'time-loop',
          'time loop',
          'morwen_resurrected',
        ],
      },
      {
        ruleId: 'CANON-MN-02',
        dimension: 'doctrineAlignment',
        polarity: 'must_not',
        statement:
          'Never leak raw tabletop mechanics ("D20", "saving throw", "armor class") into diegetic beats.',
        weight: 2.0,
        prohibitedTerms: ['d20', 'saving throw', 'armor class', 'roll initiative'],
      },
      {
        ruleId: 'CANON-MN-03',
        dimension: 'doctrineAlignment',
        polarity: 'must_not',
        statement:
          'Never publish unbacked technical marketing superlatives ("120 FPS real-time Kraken") without lock.',
        weight: 2.0,
        prohibitedTerms: ['120 fps real-time kraken', 'unbacked superlative'],
      },
    ],
  };
}

// ─── 7. Workspace Seeder & Manifest Computation ───────────────────────────────

export interface SaltglassSeededWorkspace {
  readonly files: Readonly<Record<(typeof SALTGLASS_ARTIFACT_REL_PATHS)[number], Record<string, unknown>>>;
  readonly artifactDigests: ReadonlyArray<{ readonly posixPath: string; readonly contentSha256: string }>;
  readonly merkleRootSha256: string;
}

export function materializeSaltglassCorpus(targetRootDir: string): SaltglassSeededWorkspace {
  const files: Record<(typeof SALTGLASS_ARTIFACT_REL_PATHS)[number], Record<string, unknown>> = {
    'canon/saltglass-canon.v1.json': buildSaltglassCanonBundle() as unknown as Record<string, unknown>,
    'saltglass-launch.storyboard.json': buildSaltglassLaunchPack(),
    'saltglass-pilot.storyboard.json': buildSaltglassPilotPack(),
    'saltglass-rpg.storyboard.json': buildSaltglassRpgPack(),
    'saltglass-trailer.storyboard.json': buildSaltglassTrailerPack(),
    'saltglass-world.wfproject.json': buildSaltglassWorldForgeProject(),
  };

  const artifactDigests: Array<{ posixPath: string; contentSha256: string }> = [];

  for (const relPath of SALTGLASS_ARTIFACT_REL_PATHS) {
    const absPath = join(targetRootDir, relPath);
    mkdirSync(dirname(absPath), { recursive: true });
    const data = files[relPath];
    writeFileSync(absPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    artifactDigests.push({
      posixPath: relPath,
      contentSha256: sha256Hex(canonicalizeSortedJson(data)),
    });
  }

  artifactDigests.sort((a, b) => compareUtf8Bytewise(a.posixPath, b.posixPath));
  const merkleRootSha256 = computeArtifactMerkleRoot(artifactDigests);

  return {
    files,
    artifactDigests,
    merkleRootSha256,
  };
}

// ─── 8. Deterministic 768-d L2-Normalized Vector Embedder ─────────────────────
//
// Maps the Belfry query onto basis axis `e_0` and places each document at its
// calibrated semantic cosine angle `cos(theta) * e_0 + sin(theta) * u_perp(text)`
// across dimensions `1..767`, exercising real `Float32Array(768)` SQLite BLOB
// persistence, L2 normalization, cosine dot-product scan, and RRF symmetry:
//   - `rpg:rpg_reveal_04:note_0` -> cosine 0.941 (Vec #1)
//   - `scr:scr_scene_12`         -> cosine 0.918 (Vec #2)
//   - `rpg:rpg_consequence_06`   -> cosine 0.894 (Vec #3)
//   - `scr:scr_scene_09`         -> cosine 0.872 (Vec #4; FTS #5 -> RRF 1/65 + 1/64)
//   - `cin:cin_vfx_05:vfx_0`     -> cosine 0.865 (Vec #5; FTS #4 -> RRF 1/64 + 1/65 TIE!)
//   - `cin:cin_shot_04`          -> cosine 0.840 (Vec #6 overall -> Vec #1 public_safe)
//   - `wf:zone:flooded_belfry`   -> cosine 0.812 (Vec #7 overall -> Vec #2 public_safe)
//   - `canon:CANON-THESIS-01`    -> cosine 0.785 (Vec #8 overall -> Vec #3 public_safe)
//   - `mkt:mkt_msg_03`           -> cosine 0.760 (Vec #9 overall -> Vec #4 public_safe)

export function computeSaltglassEmbedding768(text: string): Float32Array {
  const vec = new Float32Array(NEXUS_VECTOR_DIM);

  if (text.trim() === BELFRY_QUERY) {
    vec[0] = 1.0;
    return vec;
  }

  let targetCosine: number;
  if (text.includes('SPOILER_EMBARGO_ACT3')) {
    targetCosine = 0.941;
  } else if (text.includes('Abbess Morwen Flooded Belfry Confrontation')) {
    targetCosine = 0.918;
  } else if (text.includes('Tribunal Verdict Sentence')) {
    targetCosine = 0.894;
  } else if (text.includes('Sluice Gear Jam')) {
    targetCosine = 0.872;
  } else if (text.includes('NDA_VFX_UNANNOUNCED')) {
    targetCosine = 0.865;
  } else if (text.includes('Saltglass Bell Flooded Belfry Framing')) {
    targetCosine = 0.840;
  } else if (text.includes('Flooded Belfry Sanctuary')) {
    targetCosine = 0.812;
  } else if (text.includes('CANON-THESIS-01')) {
    targetCosine = 0.785;
  } else if (text.includes('Belfry Physics Headline Claim')) {
    targetCosine = 0.760;
  } else {
    const h = createHash('sha256').update(text).digest();
    targetCosine = 0.05 + (h[0] / 255) * 0.25;
  }

  const perpMag = Math.sqrt(Math.max(0, 1 - targetCosine * targetCosine));
  const digest = createHash('sha512').update(text).digest();
  let perpSq = 0;
  const rawPerp = new Float32Array(NEXUS_VECTOR_DIM - 1);
  for (let i = 0; i < rawPerp.length; i++) {
    const byte = digest[i % digest.length];
    const centered = ((byte / 255) * 2 - 1) * ((i % 7) + 1);
    rawPerp[i] = centered;
    perpSq += centered * centered;
  }
  const perpNorm = Math.sqrt(perpSq) || 1;

  vec[0] = targetCosine;
  for (let i = 0; i < rawPerp.length; i++) {
    vec[i + 1] = (rawPerp[i] / perpNorm) * perpMag;
  }

  return normalizeVector768(vec) ?? vec;
}

export function createSaltglassEmbedder768(
  embedderId = 'nomic-embed-text:768',
): NexusVectorEmbedder {
  return {
    embedderId,
    async embedBatch(texts: readonly string[]): Promise<readonly Float32Array[]> {
      return texts.map(t => computeSaltglassEmbedding768(t));
    },
  };
}
