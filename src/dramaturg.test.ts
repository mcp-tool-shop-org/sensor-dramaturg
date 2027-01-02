// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { readFileSync } from 'node:fs';
import { createServer as createNetServer } from 'node:net';
import { describe, expect, it, beforeEach } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  CloudEndpointForbiddenError,
  DRAMATURG_MCP_NAME,
  DRAMATURG_PERSONAS,
  DRAMATURG_PERSONA_IDS,
  DRAMATURG_TOOL_NAMES,
  VERSION,
  assertLocalOnlyOllamaConfig,
  buildComedicVoiceDirectiveV2,
  buildExistingEvidenceSet,
  createSensorDramaturgServer,
  evaluateCanonCheck4D,
  generateDramaturgTableRead,
  listPersonasForDomain,
  pitchContrastiveVariants,
  rankVariantsWithBws,
  resetDramaturgSession,
  sanitizeVariantOperationsAndCitations,
  type InspectedSubgraphInput,
} from './index.js';

async function allocateUnusedLoopbackPort(): Promise<number> {
  const probe = createNetServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = probe.address();
  const port = addr && typeof addr !== 'string' ? addr.port : 0;
  await new Promise<void>((resolve, reject) => {
    probe.close(err => (err ? reject(err) : resolve()));
  });
  if (port <= 0) throw new Error('Expected ephemeral TCP port');
  return port;
}

function makeSampleSubgraph(domainId: InspectedSubgraphInput['domainId'] = 'screenplay'): InspectedSubgraphInput {
  return {
    projectId: 'proj-harbour-01',
    domainId,
    canonicalBoardDigest: 'a1b2c3d4e5f60718',
    subgraphDigest: '1122334455667788',
    focusFrameIds: ['scn-dock'],
    frames: [
      {
        role: 'upstream',
        hopDistance: 1,
        frame: {
          id: 'scn-ledger',
          type: domainId === 'rpg' ? 'hook' : 'cold_open',
          title: 'Forged Harbour Ledger',
          summary: 'Maren hides the iron ledger under the pier.',
          content: {
            slugline: 'EXT. HARBOUR PIER - NIGHT',
            dialogueBlocks: [
              { character: 'MAREN', dialogue: 'Keep the iron ledger dry, or the harbour bell rings for us both.' },
              { character: 'INSPECTOR VANE', dialogue: 'Open the manifest before the tide turns!' },
            ],
            entryConditions: ['ledger_found == true'],
          },
        },
      },
      {
        role: 'focus',
        hopDistance: 0,
        frame: {
          id: 'scn-dock',
          type: 'choice',
          title: 'Customs Checkpoint',
          summary: 'Inspector Vane blocks the gangplank demanding the iron ledger.',
          content: {},
        },
      },
      {
        role: 'downstream',
        hopDistance: 1,
        frame: {
          id: 'scn-escape',
          type: domainId === 'rpg' ? 'consequence' : 'scene',
          title: 'Smuggler Skiff Payoff',
          summary: 'The iron ledger unlocks the smuggler gate.',
          content: {
            playerVisibleText: 'The iron seal clicks into the floodgate.',
            involvedCharacters: ['Maren'],
          },
        },
      },
    ],
    connections: [
      { id: 'c-1', fromFrameId: 'scn-ledger', toFrameId: 'scn-dock', type: 'sequence' },
      { id: 'c-2', fromFrameId: 'scn-dock', toFrameId: 'scn-escape', type: 'consequence' },
    ],
    upstreamEntryConditions: [
      {
        sourceFrameId: 'scn-prologue-horizon',
        targetFrameId: 'scn-ledger',
        connectionId: 'c-0-horizon',
        kind: 'horizon_cut_edge',
        conditionSummary: 'Harbour lockdown active',
        sourceInsideSubgraph: false,
      },
    ],
    downstreamStateConsumers: [
      {
        producerFrameId: 'scn-escape',
        consumerFrameId: 'scn-act2-horizon',
        connectionId: 'c-3-horizon',
        stateKey: 'harbour_escaped',
        consumerInsideSubgraph: false,
        impactSummary: 'Triggers Act 2 pursuit',
      },
    ],
  };
}

describe('@mcptoolshop/sensor-dramaturg core & MCP suite', () => {
  beforeEach(() => {
    resetDramaturgSession();
  });

  it('validates all 12 five-layer vertical personas (3 per Storyboard OS vertical) and enforces zero-cloud Ollama policy', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string;
    };
    expect(VERSION).toBe(pkg.version);
    expect(DRAMATURG_PERSONA_IDS).toHaveLength(12);
    for (const domain of ['rpg', 'marketing', 'cinematic', 'screenplay'] as const) {
      const list = listPersonasForDomain(domain);
      expect(list).toHaveLength(3);
      for (const p of list) {
        expect(DRAMATURG_PERSONAS[p.id]).toBeDefined();
        expect(p.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(p.layers.rhetoric.devices.length).toBeGreaterThanOrEqual(1);
      }
    }

    // Zero-cloud spend policy enforcement
    expect(() => assertLocalOnlyOllamaConfig('http://127.0.0.1:11434', 'qwen2.5:7b')).not.toThrow();
    expect(() => assertLocalOnlyOllamaConfig('https://ollama.com/api', 'qwen2.5:7b')).toThrow(
      CloudEndpointForbiddenError,
    );
    expect(() => assertLocalOnlyOllamaConfig('https://custom-gateway.example.net', 'qwen2.5:7b')).toThrow(
      CloudEndpointForbiddenError,
    );
    expect(() => assertLocalOnlyOllamaConfig('not-a-url', 'qwen2.5:7b')).toThrow(
      CloudEndpointForbiddenError,
    );
    expect(() => assertLocalOnlyOllamaConfig('http://127.0.0.1:11434', 'deepseek-v3:cloud')).toThrow(
      CloudEndpointForbiddenError,
    );
  });

  it('preserves intra-variant newly added frame/connection IDs while stripping hallucinated IDs without cross-variant leakage', () => {
    const sub = makeSampleSubgraph('rpg');
    const existing = buildExistingEvidenceSet(sub);

    // Variant A adds `beat-new-a` and connects `scn-dock -> beat-new-a`, plus cites a hallucinated `ghost-99`
    const sanA = sanitizeVariantOperationsAndCitations(
      [
        {
          op: 'add_frame',
          frame: {
            id: 'beat-new-a',
            type: 'consequence',
            title: 'Bribe Harbour Watch',
            summary: 'Costs 50 silver; sets watch_bribed.',
          },
        },
        {
          op: 'add_connection',
          connection: {
            id: 'conn-new-a',
            fromFrameId: 'scn-dock',
            toFrameId: 'beat-new-a',
            type: 'choice',
          },
        },
        {
          op: 'update_frame_meta',
          frameId: 'hallucinated-frame-xyz',
          title: 'Should be stripped',
        },
      ],
      ['scn-dock', 'beat-new-a', 'ghost-99'],
      ['conn-new-a', 'ghost-conn-88'],
      existing,
    );

    expect(sanA.operations).toHaveLength(2);
    expect(sanA.strippedIds).toEqual(['hallucinated-frame-xyz', 'ghost-99', 'ghost-conn-88']);
    expect(sanA.citations).toEqual([
      { kind: 'frame', id: 'scn-dock', origin: 'existing_board' },
      { kind: 'frame', id: 'beat-new-a', origin: 'introduced_in_variant' },
      { kind: 'connection', id: 'conn-new-a', origin: 'introduced_in_variant' },
    ]);

    // Sibling Variant B CANNOT reference `beat-new-a` from Variant A (zero cross-variant leakage!)
    const sanB = sanitizeVariantOperationsAndCitations(
      [
        {
          op: 'add_connection',
          connection: {
            id: 'conn-leak-attempt',
            fromFrameId: 'scn-dock',
            toFrameId: 'beat-new-a',
            type: 'choice',
          },
        },
      ],
      ['beat-new-a'],
      [],
      existing,
    );
    expect(sanB.operations).toHaveLength(0);
    expect(sanB.strippedIds).toContain('conn-leak-attempt');
  });

  it('enforces Voice Soundboard ComedicVoiceDirectiveV2 reciprocal tempo, VITS clamps, and Mandarin zf_/zm_ zero-pitch tonal protection', () => {
    const english = buildComedicVoiceDirectiveV2({
      speakerId: 'MAREN',
      kokoroVoiceId: 'af_bella',
      piperVoiceId: 'en_US-lessac-high',
      emotion: 'fear',
      speed: 1.25,
      noiseScale: 0.99, // clamped to 0.78
      noiseW: 0.12, // clamped to 0.40
      pitchSemitones: -3,
    });
    expect(english.schemaVersion).toBe('comedic-voice-directive/v2');
    expect(english.prosody.kokoroSpeed).toBe(1.25);
    expect(english.prosody.vitsLengthScale).toBe(0.8);
    expect(english.prosody.vitsNoiseScale).toBe(0.78);
    expect(english.prosody.vitsNoiseW).toBe(0.4);
    expect(english.prosody.pitchSemitones).toBe(-3);

    const mandarin = buildComedicVoiceDirectiveV2({
      speakerId: 'CHEN',
      kokoroVoiceId: 'zf_xiaobei',
      piperVoiceId: 'zh_CN-huayan-medium',
      emotion: 'joy',
      speed: 1.0,
      pitchSemitones: 4, // MUST force to 0 for tonal Mandarin!
    });
    expect(mandarin.prosody.pitchSemitones).toBe(0);

    const tr = generateDramaturgTableRead(makeSampleSubgraph('screenplay'), {
      castOverrides: { MAREN: 'zm_yunjian' },
      baseTempoBpm: 108,
    });
    expect(tr.cues.length).toBeGreaterThanOrEqual(3);
    expect(tr.cast.MAREN).toBe('zm_yunjian');
    expect(tr.cues[0].voiceDirective.prosody.pitchSemitones).toBe(0);
    expect(tr.dialogueScript).toContain('MAREN:');
  });

  it('runs Taste Engine 4D canon drift checks and strips violations on must_not taboos', async () => {
    const sub = makeSampleSubgraph('rpg');
    const res = await evaluateCanonCheck4D(sub, {
      canonBundle: {
        canonId: 'canon-low-magic',
        version: '1.0.0',
        domainId: 'rpg',
        rules: [
          {
            ruleId: 'no-iron-ledger-taboo',
            dimension: 'doctrineAlignment',
            polarity: 'must_not',
            statement: 'Beats must not mention "iron ledger" before Act 3.',
          },
        ],
      },
    });
    expect(res.scores.passGate).toBe(false);
    expect(res.violations.some(v => v.ruleId === 'no-iron-ledger-taboo' && v.severity === 'blocker')).toBe(true);
  });

  it('connects end-to-end over MCP Client ↔ Server and executes all 8 tools across verticals with 4-hint annotations', async () => {
    const server = createSensorDramaturgServer();
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'dramaturg-test-client', version: '1.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(11);
      expect(tools.map(t => t.name).sort()).toEqual([...DRAMATURG_TOOL_NAMES].sort());
      for (const tool of tools) {
        expect(tool.annotations?.openWorldHint).toBe(false);
        expect(tool.annotations?.destructiveHint).toBe(false);
      }

      // 1 & 2. mode_set + mode_get (including underscore alias normalization!)
      const setRes = await client.callTool({
        name: 'dramaturg_mode_set',
        arguments: {
          domainId: 'rpg',
          personaIds: ['quest_architect', 'grimdark_lorekeeper', 'reactive_psychologist'],
          autonomy: 3,
        },
      });
      expect(setRes.isError).toBeFalsy();

      const getRes = await client.callTool({ name: 'dramaturg_mode_get', arguments: {} });
      expect(getRes.isError).toBeFalsy();
      expect(
        (getRes.structuredContent as { session: { personaIds: string[] } }).session.personaIds,
      ).toEqual(['quest-architect', 'grimdark-lorekeeper', 'reactive-psychologist']);

      // Invalid persona error branch
      const badMode = await client.callTool({
        name: 'dramaturg_mode_set',
        arguments: { personaIds: ['nonexistent-persona'] },
      });
      expect(badMode.isError).toBe(true);

      const sub = makeSampleSubgraph('rpg');

      // 3. critique_subgraph
      const crit = await client.callTool({
        name: 'dramaturg_critique_subgraph',
        arguments: { subgraph: sub, focusQuestion: 'Is scn-dock under-branched?' },
      });
      expect(crit.isError).toBeFalsy();
      const critBody = crit.structuredContent as { findings: Array<{ citations: unknown[] }> };
      expect(critBody.findings.length).toBeGreaterThanOrEqual(3);
      expect(critBody.findings.every(f => f.citations.length >= 1)).toBe(true);

      // 4. pitch_variants (3 contrastive variants across 4 domains!)
      for (const dom of ['rpg', 'marketing', 'cinematic', 'screenplay'] as const) {
        const pitch = await client.callTool({
          name: 'dramaturg_pitch_variants',
          arguments: {
            subgraph: makeSampleSubgraph(dom),
            goal: 'Add contrastive mid-scene complication',
            variantCount: 4,
          },
        });
        expect(pitch.isError).toBeFalsy();
        const pBody = pitch.structuredContent as {
          patchProposal: { basePackDigest: string; variants: Array<{ variantId: string; personaId: string }> };
          bwsContrastScore: number;
        };
        expect(pBody.patchProposal.basePackDigest).toBe('a1b2c3d4e5f60718');
        expect(pBody.patchProposal.variants).toHaveLength(4);
        expect(pBody.bwsContrastScore).toBeGreaterThan(20);
      }

      // 5. punch_up_inspector (+ missing frame error branch)
      const punch = await client.callTool({
        name: 'dramaturg_punch_up_inspector',
        arguments: { subgraph: sub, frameId: 'scn-dock', fields: ['stakes', 'designerNotes'] },
      });
      expect(punch.isError).toBeFalsy();
      const badPunch = await client.callTool({
        name: 'dramaturg_punch_up_inspector',
        arguments: { subgraph: sub, frameId: 'missing-id' },
      });
      expect(badPunch.isError).toBe(true);

      // 6. motif_track
      const motifs = await client.callTool({
        name: 'dramaturg_motif_track',
        arguments: { subgraph: sub, motifs: ['iron ledger', 'unplanted relic'] },
      });
      expect(motifs.isError).toBeFalsy();
      const mBody = motifs.structuredContent as { motifs: Array<{ status: string }> };
      expect(mBody.motifs[0].status).toBe('resolved');
      expect(mBody.motifs[1].status).toBe('unearned_payoff');

      // 7. canon_check
      const canon = await client.callTool({
        name: 'dramaturg_canon_check',
        arguments: { subgraph: sub },
      });
      expect(canon.isError).toBeFalsy();

      // 8. table_read
      const tr = await client.callTool({
        name: 'dramaturg_table_read',
        arguments: { subgraph: makeSampleSubgraph('screenplay'), baseTempoBpm: 92 },
      });
      expect(tr.isError).toBeFalsy();
      expect((tr.structuredContent as { cues: unknown[] }).cues.length).toBeGreaterThan(0);
    } finally {
      await client.close();
      await server.close();
    }

    expect(DRAMATURG_MCP_NAME).toBe('io.github.mcp-tool-shop-org/sensor-dramaturg');

    // Extra coverage on custom candidate variants & BWS edge cases
    expect(rankVariantsWithBws([]).orderedVariants).toEqual([]);
    const customPitch = await pitchContrastiveVariants(makeSampleSubgraph('cinematic'), {
      goal: 'Test custom candidates',
      variantCount: 2,
      extraCandidateVariants: [
        {
          variantId: 'custom-1',
          label: 'Custom Shot Trim',
          rationale: 'Tightens beat',
          tradeOffs: 'Shorter hold',
          personaId: 'trailer-cutter',
          stanceLabel: 'Hard Cut',
          operations: [{ op: 'update_frame_meta', frameId: 'scn-dock', title: 'Trimmed Checkpoint' }],
        },
      ],
    });
    expect(customPitch.patchProposal.variants.length).toBe(2);
  });

  it('covers all 9 PatchOperation branches in sanitizePitch & BWS, safety floor triggers, empty/orphan subgraphs, auto-motif discovery, and offline ollama fallback', async () => {
    // 1. 6-stage safety floor triggers: harsh slur, non-Latin code-switch, prompt injection fences
    const {
      hasHarshSlurLeak,
      hasNonLatinCodeSwitch,
      sanitizeForPromptInput,
      runSixStageSafetyGate,
      sanitizeExistingCitations,
      tryLocalOllamaJson,
      critiqueSubgraph,
      trackSubgraphMotifs,
      updateDramaturgMode,
      resolveActivePersonas,
    } = await import('./index.js');

    expect(hasHarshSlurLeak('clean creative critique')).toBe(false);
    expect(hasNonLatinCodeSwitch('English text only 100%')).toBe(false);
    expect(hasNonLatinCodeSwitch('English then 中文测试代码切换')).toBe(true);
    expect(runSixStageSafetyGate('   ').safe).toBe(false);
    expect(runSixStageSafetyGate('中文测试代码切换').reason).toBe('code_switch');
    expect(sanitizeForPromptInput('```<system>hello</system>```')).toBe("'''hello'''");

    // 2. All 9 PatchOperation types through sanitizeVariantOperationsAndCitations & rankVariantsWithBws
    const sub = makeSampleSubgraph('marketing');
    const existing = buildExistingEvidenceSet(sub);
    const fullOps = [
      { op: 'duplicate_frame' as const, sourceId: 'scn-ledger', newId: 'scn-ledger-dup' },
      { op: 'duplicate_frame' as const, sourceId: 'missing-src', newId: 'bad-dup' },
      { op: 'update_frame_content' as const, frameId: 'scn-dock', patch: { coreMessage: 'Updated' } },
      { op: 'update_frame_content' as const, frameId: 'missing-frame', patch: {} },
      { op: 'set_frame_parent' as const, childId: 'scn-ledger-dup', parentId: 'scn-dock' },
      { op: 'set_frame_parent' as const, childId: 'missing-child', parentId: 'scn-dock' },
      { op: 'set_frame_parent' as const, childId: 'scn-ledger-dup', parentId: 'missing-parent' },
      { op: 'update_connection' as const, connectionId: 'c-1', label: 'tighter handoff' },
      { op: 'update_connection' as const, connectionId: 'missing-conn', label: 'x' },
      { op: 'remove_connection' as const, connectionId: 'c-2' },
      { op: 'remove_connection' as const, connectionId: 'missing-conn-2' },
      { op: 'remove_frame' as const, frameId: 'scn-escape' },
      { op: 'add_frame' as const, frame: { id: 'scn-dock', type: 'channel', title: 'Dup ID', summary: 'S' } },
      { op: 'add_frame' as const, frame: { id: 'bad-parent-node', type: 'channel', title: 'T', summary: 'S', parentFrameId: 'nope' } },
    ];
    const sanFull = sanitizeVariantOperationsAndCitations(fullOps, [], [], existing);
    expect(sanFull.operations.length).toBe(6);
    // Auto-augmented existing_board citation when caller passed []
    expect(sanFull.citations.some(c => c.origin === 'existing_board')).toBe(true);

    const citOnly = sanitizeExistingCitations(['scn-dock', 'scn-dock', 'fake-f'], ['c-1', 'c-1', 'fake-c'], existing);
    expect(citOnly.citations).toHaveLength(2);
    expect(citOnly.strippedIds).toEqual(['fake-f', 'fake-c']);

    // Single-variant BWS & full-op BWS ranking across 2 variants
    expect(
      rankVariantsWithBws([
        {
          variantId: 'only-one',
          label: 'One',
          rationale: 'R',
          tradeOffs: 'T',
          personaId: 'skeptical-cmo',
          stanceLabel: 'Proof',
          operations: sanFull.operations,
        },
      ]).contrastScore,
    ).toBe(0);

    const twoVarBws = rankVariantsWithBws([
      {
        variantId: 'bws-a',
        label: 'A',
        rationale: 'R1',
        tradeOffs: 'T1',
        personaId: 'skeptical-cmo',
        stanceLabel: 'Cut',
        operations: [
          ...sanFull.operations,
          { op: 'remove_connection', connectionId: 'c-1' },
          { op: 'set_frame_parent', childId: 'scn-dock' },
        ],
      },
      {
        variantId: 'bws-b',
        label: 'B',
        rationale: 'R2',
        tradeOffs: 'T2',
        personaId: 'launch-marshal',
        stanceLabel: 'Gate',
        operations: [{ op: 'update_frame_meta', frameId: 'scn-dock', title: 'Gate' }],
      },
    ]);
    expect(twoVarBws.contrastScore).toBeGreaterThan(50);

    // 3. Empty subgraph bootstrap + unwired orphan / duplicate-title / dangling-setup branches
    const emptySub: InspectedSubgraphInput = {
      projectId: 'p-empty',
      domainId: 'cinematic',
      canonicalBoardDigest: '0000111122223333',
      focusFrameIds: [],
      frames: [],
      connections: [],
    };
    const emptyPitch = await pitchContrastiveVariants(emptySub, { goal: 'Bootstrap trailer', variantCount: 2 });
    expect(emptyPitch.patchProposal.variants).toHaveLength(2);
    expect(trackSubgraphMotifs(emptySub).closureRatio).toBe(1);

    const orphanSub: InspectedSubgraphInput = {
      projectId: 'p-orph',
      domainId: 'marketing',
      canonicalBoardDigest: '4444555566667777',
      focusFrameIds: ['m1'],
      frames: [
        { frame: { id: 'm1', type: 'hook', title: 'Same Title', summary: 'Short', content: { coreMessage: 'Celebrate victory launch!' } } },
        { frame: { id: 'm2', type: 'channel', title: 'Same Title', summary: 'Unwired island with fury attack clash', content: { dialogue: 'Fury attack clash, right now!' } } },
        { frame: { id: 'm3', type: 'reveal', title: 'Twist Reveal', summary: 'Sudden shock twist', content: { visualDescription: 'Mourn loss grief alone, in the rain.' } } },
      ],
      connections: [],
    };
    const orphCrit = await critiqueSubgraph(orphanSub);
    expect(orphCrit.findings.some(f => f.severity === 'pacing_drag')).toBe(true);

    const autoMotifs = trackSubgraphMotifs(orphanSub);
    expect(autoMotifs.motifs.length).toBeGreaterThan(0);

    const orphCanon = await evaluateCanonCheck4D(orphanSub);
    expect(orphCanon.violations.some(v => v.dimension === 'continuityCoherence')).toBe(true);
    expect(orphCanon.violations.some(v => v.dimension === 'voiceDistinctiveness')).toBe(true);
    expect(orphCanon.violations.some(v => v.dimension === 'thematicPayoff')).toBe(true);

    const orphTable = generateDramaturgTableRead(orphanSub);
    expect(orphTable.cues).toHaveLength(3);

    // 4. Session domain switch without explicit personaIds + cross-domain fallback
    updateDramaturgMode({ domainId: 'cinematic' });
    expect(resolveActivePersonas('rpg')[0].domain).toBe('rpg');

    // 5. Offline local Ollama fallback when SENSOR_DRAMATURG_PROVIDER=ollama points to an unused closed port
    const prevProvider = process.env.SENSOR_DRAMATURG_PROVIDER;
    const prevHost = process.env.SENSOR_DRAMATURG_OLLAMA_HOST;
    try {
      const unusedPort = await allocateUnusedLoopbackPort();
      process.env.SENSOR_DRAMATURG_PROVIDER = 'ollama';
      process.env.SENSOR_DRAMATURG_OLLAMA_HOST = `http://127.0.0.1:${unusedPort}`;
      const offlineAttempt = await tryLocalOllamaJson({
        system: 'test',
        prompt: 'test',
        timeoutMs: 600,
        parse: () => ({ ok: true }),
      });
      expect(offlineAttempt.ok).toBe(false);

      // 6. Live loopback HTTP Ollama wire test exercising real Ollama client JSON parsing + hallucination stripping
      const { createServer } = await import('node:http');
      let mode: 'critique' | 'pitch' | 'invalid' = 'critique';
      const stubServer = createServer((_req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        if (mode === 'invalid') {
          res.end(JSON.stringify({ message: { role: 'assistant', content: '{"unexpected":true}' } }));
          return;
        }
        if (mode === 'critique') {
          res.end(
            JSON.stringify({
              message: {
                role: 'assistant',
                content: JSON.stringify({
                  findings: [
                    {
                      personaId: 'skeptical-cmo',
                      severity: 'structural_risk',
                      headline: 'Missing proof artifact on m1',
                      critique: 'Add concrete benchmark proof before spend.',
                      frameIds: ['m1', 'hallucinated-99'],
                      connectionIds: ['fake-c'],
                    },
                    {
                      personaId: 'launch-marshal',
                      severity: 'craft_note',
                      headline: 'Ungrounded finding dropped',
                      critique: 'Only cites fake IDs.',
                      frameIds: ['totally-fake'],
                    },
                  ],
                }),
              },
            }),
          );
          return;
        }
        res.end(
          JSON.stringify({
            message: {
              role: 'assistant',
              content: JSON.stringify({
                variants: [
                  {
                    variantId: 'llm-v1',
                    label: 'LLM Proof First',
                    rationale: 'Anchors claim with live benchmark.',
                    tradeOffs: '+1 beat.',
                    personaId: 'skeptical-cmo',
                    stanceLabel: 'Proof Gate',
                    operations: [
                      {
                        op: 'add_frame',
                        frame: { id: 'm-proof', type: 'channel', title: 'Benchmark Proof', summary: 'Live numbers.' },
                      },
                      {
                        op: 'add_connection',
                        connection: { id: 'c-m1-proof', fromFrameId: 'm1', toFrameId: 'm-proof', type: 'handoff' },
                      },
                    ],
                    frameCitations: ['m1', 'm-proof', 'ghost-id'],
                    connectionCitations: ['c-m1-proof'],
                  },
                  {
                    variantId: 'llm-v2',
                    label: 'LLM Tighten Headline',
                    rationale: 'Zero-bloat headline.',
                    tradeOffs: 'Shorter hook.',
                    personaId: 'direct-response-chief',
                    stanceLabel: 'Friction Cut',
                    operations: [{ op: 'update_frame_meta', frameId: 'm1', title: 'Crisp Launch Hook' }],
                    frameCitations: ['m1'],
                  },
                ],
              }),
            },
          }),
        );
      });
      await new Promise<void>(resolve => stubServer.listen(0, '127.0.0.1', resolve));
      const addr = stubServer.address() as { port: number };
      process.env.SENSOR_DRAMATURG_OLLAMA_HOST = `http://127.0.0.1:${addr.port}`;

      try {
        mode = 'invalid';
        const mismatch = await tryLocalOllamaJson({
          system: 's',
          prompt: 'p',
          parse: () => null,
        });
        expect(mismatch.ok).toBe(false);

        mode = 'critique';
        const liveCrit = await critiqueSubgraph(orphanSub, { personaIds: ['skeptical-cmo'] });
        expect(liveCrit.inferenceBackend).toBe('ollama-local');
        expect(liveCrit.findings).toHaveLength(1);
        expect(liveCrit.strippedHallucinatedIds).toContain('hallucinated-99');

        mode = 'pitch';
        const livePitch = await pitchContrastiveVariants(orphanSub, {
          goal: 'Add proof gate',
          variantCount: 2,
          personaIds: ['skeptical-cmo', 'direct-response-chief'],
        });
        expect(livePitch.inferenceBackend).toBe('ollama-local');
        expect(livePitch.patchProposal.variants).toHaveLength(2);
        expect(livePitch.strippedHallucinatedIds).toContain('ghost-id');
      } finally {
        await new Promise<void>(resolve => stubServer.close(() => resolve()));
      }
    } finally {
      if (prevProvider === undefined) delete process.env.SENSOR_DRAMATURG_PROVIDER;
      else process.env.SENSOR_DRAMATURG_PROVIDER = prevProvider;
      if (prevHost === undefined) delete process.env.SENSOR_DRAMATURG_OLLAMA_HOST;
      else process.env.SENSOR_DRAMATURG_OLLAMA_HOST = prevHost;
    }
  });
});
