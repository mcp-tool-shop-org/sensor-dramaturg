// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  buildComedicVoiceDirectiveV2,
  buildExistingEvidenceSet,
  clampSingleLineC2,
  runSixStageSafetyGate,
  sanitizeVariantOperationsAndCitations,
  type DramaturgPatchOperation,
  type InspectedSubgraphInput,
} from './index.js';

describe('sensor-dramaturg property-based fuzz suite (fast-check)', () => {
  it('guarantees C2 single-line bounds and strips invisible/control characters across arbitrary Unicode inputs', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), fc.integer({ min: 10, max: 140 }), (raw, maxChars) => {
        const clamped = clampSingleLineC2(raw, maxChars, 'Fallback Beat');
        expect(clamped.length).toBeLessThanOrEqual(maxChars);
        expect(/[\r\n\x00-\x1F]/.test(clamped)).toBe(false);

        const gate = runSixStageSafetyGate(raw, maxChars);
        if (gate.safe) {
          expect(gate.cleaned.length).toBeGreaterThan(0);
          expect(gate.cleaned.length).toBeLessThanOrEqual(maxChars);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('never leaks ungrounded frame/connection citations and preserves sequential variant additions', () => {
    fc.assert(
      fc.property(
        fc.array(fc.stringMatching(/^[a-z]{3,8}$/), { minLength: 1, maxLength: 8 }),
        fc.array(fc.stringMatching(/^[a-z]{3,8}$/), { minLength: 0, maxLength: 8 }),
        (boardIdsRaw, citedRaw) => {
          const boardIds = [...new Set(boardIdsRaw)];
          const subgraph: InspectedSubgraphInput = {
            projectId: 'p-fuzz',
            domainId: 'rpg',
            canonicalBoardDigest: 'abcdef0123456789',
            focusFrameIds: [boardIds[0]],
            frames: boardIds.map(id => ({
              frame: { id, type: 'scene', title: `T ${id}`, summary: `S ${id}` },
            })),
            connections: [],
          };
          const existing = buildExistingEvidenceSet(subgraph);
          const addedId = 'added_fuzz_node';
          const ops: DramaturgPatchOperation[] = [
            {
              op: 'add_frame',
              frame: { id: addedId, type: 'scene', title: 'New', summary: 'New sum' },
            },
            {
              op: 'remove_frame',
              frameId: 'never_existed_999',
            },
          ];

          const res = sanitizeVariantOperationsAndCitations(
            ops,
            [...citedRaw, addedId],
            ['fake_conn_1'],
            existing,
          );

          const allowed = new Set([...boardIds, addedId]);
          for (const cit of res.citations) {
            expect(allowed.has(cit.id)).toBe(true);
          }
          expect(res.citations.some(c => c.origin === 'existing_board')).toBe(true);
        },
      ),
      { numRuns: 120 },
    );
  });

  it('always maintains Voice Soundboard VITS clamps and Mandarin zf_/zm_ zero-pitch invariant', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.1, max: 4.0, noNaN: true }),
        fc.double({ min: -1.0, max: 2.0, noNaN: true }),
        fc.double({ min: -1.0, max: 2.0, noNaN: true }),
        fc.integer({ min: -12, max: 12 }),
        fc.boolean(),
        (speed, noiseScale, noiseW, pitch, mandarin) => {
          const dir = buildComedicVoiceDirectiveV2({
            speakerId: 'ACTOR',
            kokoroVoiceId: mandarin ? 'zf_xiaoxiao' : 'bm_george',
            piperVoiceId: 'en_GB-alan-medium',
            emotion: 'neutral',
            speed,
            noiseScale,
            noiseW,
            pitchSemitones: pitch,
          });
          expect(dir.prosody.kokoroSpeed).toBeGreaterThanOrEqual(0.5);
          expect(dir.prosody.kokoroSpeed).toBeLessThanOrEqual(2.0);
          expect(dir.prosody.vitsLengthScale).toBeGreaterThanOrEqual(0.5);
          expect(dir.prosody.vitsLengthScale).toBeLessThanOrEqual(2.0);
          expect(dir.prosody.vitsNoiseScale).toBeGreaterThanOrEqual(0.35);
          expect(dir.prosody.vitsNoiseScale).toBeLessThanOrEqual(0.78);
          expect(dir.prosody.vitsNoiseW).toBeGreaterThanOrEqual(0.4);
          expect(dir.prosody.vitsNoiseW).toBeLessThanOrEqual(0.9);
          if (mandarin) {
            expect(dir.prosody.pitchSemitones).toBe(0);
          }
        },
      ),
      { numRuns: 150 },
    );
  });
});
