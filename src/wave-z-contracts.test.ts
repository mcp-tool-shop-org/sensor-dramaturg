// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  COMEDIC_VOICE_DIRECTIVE_SCHEMA,
  EMOTION_NAMES,
  MUSICAL_VOICE_DIRECTIVE_SCHEMA,
  compileMusicalVoiceDirective,
  parseEmotionSpans,
  validateComedicVoiceDirective,
  validateMusicalVoiceDirective,
  validateVoiceProsodyDirective,
} from '@mcptoolshop/voice-soundboard-core';
import { validatePatchProposalStructure } from '@storyboard-os/core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildComedicVoiceDirectiveV2,
  buildExistingEvidenceSet,
  createSensorDramaturgServer,
  generateDramaturgTableRead,
  normalizeSoundboardEmotion,
  pitchContrastiveVariants,
  resetDramaturgSession,
  sanitizeVariantOperationsAndCitations,
  type DramaturgPatchOperation,
  type InspectedSubgraphInput,
} from './index.js';

function makeEmotionalSubgraph(baseUpdatedAt?: string): InspectedSubgraphInput {
  return {
    projectId: 'proj-wave-z-contracts',
    domainId: 'screenplay',
    canonicalBoardDigest: 'fedcba9876543210',
    ...(baseUpdatedAt ? { baseUpdatedAt } : {}),
    focusFrameIds: ['scn-1'],
    frames: [
      {
        role: 'focus',
        frame: {
          id: 'scn-1',
          type: 'scene',
          title: 'Ambush on the Ridge',
          summary: 'A sudden ambush and fury erupt at dawn.',
          content: {
            durationSeconds: 1.0,
            dialogueBlocks: [
              { character: 'SCOUT', dialogue: 'Ambush ahead, danger on the ridge, take cover now!' },
              { character: 'CAPTAIN', dialogue: 'Their fury and rage will not break this line!' },
              { character: 'MEDIC', dialogue: 'We mourn the loss and regret leaving them alone.' },
              { character: 'SIGNAL', dialogue: 'What a sudden twist and unexpected reveal!' },
              { character: 'HERALD', dialogue: 'Celebrate this victory and welcome the dawn!' },
              { character: 'CLERK', dialogue: 'Such corrupt fraud and cynic bribery.' },
              { character: 'GUIDE', dialogue: 'The lantern burns steady by the wooden post.' },
            ],
          },
        },
      },
      {
        role: 'downstream',
        frame: {
          id: 'scn-2',
          type: 'act_break',
          title: 'Bridge Crossing',
          summary: 'The convoy crosses before nightfall.',
          content: {
            dialogue: 'Keep moving toward the eastern tower.',
          },
        },
      },
      {
        role: 'downstream',
        frame: {
          id: 'scn-3',
          type: 'scene',
          title: 'Quiet Camp',
          summary: 'They rest after the crossing.',
          content: {
            dialogue: 'Set the watch and bank the embers.',
          },
        },
      },
    ],
    connections: [
      { id: 'c-1', fromFrameId: 'scn-1', toFrameId: 'scn-2', type: 'sequence' },
      { id: 'c-2', fromFrameId: 'scn-2', toFrameId: 'scn-3', type: 'sequence' },
    ],
  };
}

describe('Wave Z cross-package contract compliance (voice-soundboard-core & storyboard-os/core)', () => {
  beforeEach(() => {
    resetDramaturgSession();
  });

  describe('[P2 dbd6ab58] Table-read directives & emotions satisfy @mcptoolshop/voice-soundboard-core', () => {
    it('normalizes legacy and canonical emotions into valid EMOTION_NAMES without neutral fallback warnings', () => {
      expect(normalizeSoundboardEmotion('fear')).toBe('urgent');
      expect(normalizeSoundboardEmotion('anger')).toBe('exasperated');
      expect(normalizeSoundboardEmotion('sadness')).toBe('whisper');
      expect(normalizeSoundboardEmotion('surprise')).toBe('manic');
      expect(normalizeSoundboardEmotion('disgust')).toBe('deadpan');
      expect(normalizeSoundboardEmotion('contempt')).toBe('sarcastic');
      expect(normalizeSoundboardEmotion('joy')).toBe('joy');
      expect(normalizeSoundboardEmotion('neutral')).toBe('neutral');
      expect(normalizeSoundboardEmotion('unknown-tag')).toBe('neutral');

      const direct = buildComedicVoiceDirectiveV2({
        speakerId: 'NARRATOR',
        kokoroVoiceId: 'bm_lewis',
        piperVoiceId: 'en_GB-alba-medium',
        emotion: 'contempt',
      });
      expect(direct.schemaVersion).toBe(COMEDIC_VOICE_DIRECTIVE_SCHEMA);
      expect(direct.emotion).toBe('sarcastic');
      expect(direct.mood).toBe('roast');
      expect(direct.plainText).toBe('NARRATOR');
      expect(() => validateComedicVoiceDirective(direct)).not.toThrow();
    });

    it('emits comedic and musical directives that pass real voice-soundboard-core validators and emotion parsing', () => {
      const result = generateDramaturgTableRead(makeEmotionalSubgraph(), {
        baseTempoBpm: 104,
      });

      expect(result.cues).toHaveLength(9);

      const seenEmotions = new Set<string>();
      const seenArchetypes = new Set<string>();

      for (const cue of result.cues) {
        // 1. Comedic directive passes real voice-soundboard-core validation
        expect(cue.voiceDirective.schemaVersion).toBe(COMEDIC_VOICE_DIRECTIVE_SCHEMA);
        const validatedComedic = validateComedicVoiceDirective(cue.voiceDirective);
        expect(validatedComedic.plainText).toBe(cue.plainText);
        expect(validatedComedic.prosody.rateMultiplier).toBe(cue.voiceDirective.prosody.kokoroSpeed);
        expect(() => validateVoiceProsodyDirective(cue.voiceDirective)).not.toThrow();

        // 2. Musical directive passes real voice-soundboard-core validation & compilation
        expect(cue.musicalDirective).toBeDefined();
        expect(cue.musicalDirective!.schemaVersion).toBe(MUSICAL_VOICE_DIRECTIVE_SCHEMA);
        const validatedMusical = validateMusicalVoiceDirective(cue.musicalDirective);
        expect(validatedMusical.rawText).toBe(cue.plainText);
        expect(validatedMusical.pocket.timeSignature).toEqual([4, 4]);
        expect(() => validateVoiceProsodyDirective(cue.musicalDirective)).not.toThrow();
        expect(() => compileMusicalVoiceDirective(cue.musicalDirective!)).not.toThrow();
        seenArchetypes.add(validatedMusical.archetype);

        // 3. Emotion tag exists in EMOTION_MAP and parses with zero fallback warnings
        expect(EMOTION_NAMES.has(cue.voiceDirective.emotion)).toBe(true);
        seenEmotions.add(cue.voiceDirective.emotion);
        const parsed = parseEmotionSpans(cue.annotatedLine);
        expect(parsed.warnings).toEqual([]);
        expect(parsed.spans.length).toBeGreaterThanOrEqual(1);
        expect(parsed.spans[0]!.emotion).toBe(cue.voiceDirective.emotion);
      }

      // All 6 non-neutral inferred emotions + neutral are preserved without collapsing to neutral
      expect(seenEmotions).toEqual(
        new Set(['urgent', 'exasperated', 'whisper', 'manic', 'joy', 'sarcastic', 'neutral']),
      );
      expect(seenArchetypes.size).toBeGreaterThanOrEqual(3);
    });
  });

  describe('[P2 a5222d72] Patch proposals pass @storyboard-os/core validation directly with baseUpdatedAt and non-null connection labels', () => {
    it('emits baseUpdatedAt on pitchContrastiveVariants and passes validatePatchProposalStructure without manual patching', async () => {
      const boardTs = '2026-12-30T12:00:00.000Z';
      const fromSubgraph = await pitchContrastiveVariants(makeEmotionalSubgraph(boardTs), {
        goal: 'Escalate ridge tension',
        variantCount: 3,
      });
      expect(fromSubgraph.patchProposal.baseUpdatedAt).toBe(boardTs);
      expect(validatePatchProposalStructure(fromSubgraph.patchProposal)).toMatchObject({
        ok: true,
      });

      const explicitTs = '2026-12-31T15:30:00.000Z';
      const fromOption = await pitchContrastiveVariants(makeEmotionalSubgraph(boardTs), {
        goal: 'Tighten bridge crossing',
        variantCount: 2,
        baseUpdatedAt: explicitTs,
      });
      expect(fromOption.patchProposal.baseUpdatedAt).toBe(explicitTs);
      expect(validatePatchProposalStructure(fromOption.patchProposal)).toMatchObject({
        ok: true,
      });

      const fallback = await pitchContrastiveVariants(makeEmotionalSubgraph(), {
        goal: 'Fallback timestamp test',
        variantCount: 2,
      });
      expect(fallback.patchProposal.baseUpdatedAt).toBe(fallback.patchProposal.createdAt);
      expect(validatePatchProposalStructure(fallback.patchProposal)).toMatchObject({
        ok: true,
      });
    });

    it('emits baseUpdatedAt on table-read pacingPatchProposal and passes validatePatchProposalStructure directly', () => {
      const boardTs = '2026-12-30T18:45:00.000Z';
      const tr = generateDramaturgTableRead(makeEmotionalSubgraph(boardTs), {
        shotBudgets: [
          {
            frameId: 'scn-1',
            shotId: 'shot-ridge-01',
            parentSequenceId: 'seq-ridge',
            targetDomain: 'cinematic',
            budgetSeconds: 2.0,
          },
        ],
      });

      expect(tr.pacingPatchProposal).not.toBeNull();
      expect(tr.pacingPatchProposal!.baseUpdatedAt).toBe(boardTs);
      expect(validatePatchProposalStructure(tr.pacingPatchProposal)).toMatchObject({
        ok: true,
      });
      // Non-Saltglass cutaway stays project-generic
      expect(JSON.stringify(tr.pacingPatchProposal)).not.toMatch(/saltglass|morwen|belfry/i);

      const overrideTs = '2026-12-31T09:15:00.000Z';
      const trOverride = generateDramaturgTableRead(makeEmotionalSubgraph(boardTs), {
        baseUpdatedAt: overrideTs,
      });
      expect(trOverride.pacingPatchProposal!.baseUpdatedAt).toBe(overrideTs);
      expect(validatePatchProposalStructure(trOverride.pacingPatchProposal)).toMatchObject({
        ok: true,
      });
    });

    it('strips runtime null connection labels in sanitizeVariantOperationsAndCitations while keeping string labels', () => {
      const sub = makeEmotionalSubgraph('2026-12-30T12:00:00.000Z');
      const existing = buildExistingEvidenceSet(sub);
      const rawOps = [
        {
          op: 'update_connection',
          connectionId: 'c-1',
          type: 'consequence',
          label: null,
        } as unknown as DramaturgPatchOperation,
        {
          op: 'update_connection' as const,
          connectionId: 'c-2',
          label: 'escalates cleanly',
        },
      ];

      const sanitized = sanitizeVariantOperationsAndCitations(rawOps, [], ['c-1', 'c-2'], existing);
      expect(sanitized.operations).toHaveLength(2);
      expect(sanitized.operations[0]).toEqual({
        op: 'update_connection',
        connectionId: 'c-1',
        type: 'consequence',
      });
      expect('label' in sanitized.operations[0]!).toBe(false);
      expect(sanitized.operations[1]).toEqual({
        op: 'update_connection',
        connectionId: 'c-2',
        label: 'escalates cleanly',
      });
    });

    it('propagates baseUpdatedAt through MCP dramaturg_pitch_variants and dramaturg_table_read tools', async () => {
      const server = createSensorDramaturgServer();
      const [ct, st] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'wave-z-mcp-client', version: '1.0.0' });
      await Promise.all([server.connect(st), client.connect(ct)]);

      try {
        const boardTs = '2026-12-30T20:00:00.000Z';
        const sub = makeEmotionalSubgraph(boardTs);

        const pitchRes = await client.callTool({
          name: 'dramaturg_pitch_variants',
          arguments: {
            subgraph: sub,
            goal: 'Sharpen ridge confrontation',
            variantCount: 2,
          },
        });
        expect(pitchRes.isError).toBeFalsy();
        const pitchProposal = (pitchRes.structuredContent as { patchProposal: Record<string, unknown> })
          .patchProposal;
        expect(pitchProposal.baseUpdatedAt).toBe(boardTs);
        expect(validatePatchProposalStructure(pitchProposal)).toMatchObject({ ok: true });

        const tableRes = await client.callTool({
          name: 'dramaturg_table_read',
          arguments: {
            subgraph: sub,
            baseUpdatedAt: '2026-12-31T01:02:03.000Z',
          },
        });
        expect(tableRes.isError).toBeFalsy();
        const tableBody = tableRes.structuredContent as {
          cues: Array<{ voiceDirective: unknown; musicalDirective: unknown }>;
          pacingPatchProposal: Record<string, unknown> | null;
        };
        expect(tableBody.pacingPatchProposal).not.toBeNull();
        expect(tableBody.pacingPatchProposal!.baseUpdatedAt).toBe('2026-12-31T01:02:03.000Z');
        expect(validatePatchProposalStructure(tableBody.pacingPatchProposal)).toMatchObject({
          ok: true,
        });
        for (const cue of tableBody.cues) {
          expect(() => validateComedicVoiceDirective(cue.voiceDirective)).not.toThrow();
          expect(() => validateMusicalVoiceDirective(cue.musicalDirective)).not.toThrow();
        }
      } finally {
        await client.close();
        await server.close();
      }
    });
  });
});
