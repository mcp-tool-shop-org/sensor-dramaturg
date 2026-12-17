// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/integrations/voiceSoundboard.ts ─────
//
// Phase 5 `@mcptoolshop/voice-soundboard-mcp` Table-Read Bridge (`dramaturg_table_read`):
//   - Emits exact `ComedicVoiceDirectiveV2` (`schemaVersion: '2.0'`) with:
//       * Zero-collision Kokoro v1.0/v1.1 + Piper fallback voice pairings
//       * Reciprocal tempo invariant: `vitsLengthScale = clamp(1 / kokoroSpeed, 0.5, 2.0)`
//       * VITS consonant-clarity clamps: `vitsNoiseScale` in `[0.35, 0.78]`,
//         `vitsNoiseW` in `[0.40, 0.90]`
//       * EMNLP 2026 Mandarin tonal guard: `pitchSemitones = 0` whenever
//         `kokoroVoiceId` starts with `'zf_'` or `'zm_'`
//   - Emits `MusicalVoiceDirective` (`schemaVersion: '1.0'`) for Cinematic,
//     Screenplay, and Motif adaptive score synchronization.
//   - Emits direct drop-in `cast` and `dialogueScript` for `voice_dialogue`.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { InspectedSubgraphInput, MinimalSubgraphFrame } from '../contracts/boundary.js';
import { clampSingleLineC2, stripInvisibleAndControls } from '../safety.js';

export type SoundboardEmotion =
  | 'neutral'
  | 'joy'
  | 'sadness'
  | 'anger'
  | 'fear'
  | 'surprise'
  | 'disgust'
  | 'contempt';

export type SoundboardHumorMood =
  | 'dry'
  | 'roast'
  | 'chaotic'
  | 'cheeky'
  | 'cynic'
  | 'zoomer';

export type SoundboardSfxTag =
  | '[ding]'
  | '[chime]'
  | '[whoosh]'
  | '[tada]'
  | '[pop]'
  | '[click]';

export interface ComedicVoiceDirectiveV2 {
  readonly schemaVersion: '2.0';
  readonly speakerId: string;
  readonly kokoroVoiceId: string;
  readonly piperVoiceId: string;
  readonly mood?: SoundboardHumorMood;
  readonly emotion: SoundboardEmotion;
  readonly prosody: {
    readonly kokoroSpeed: number; // [0.5, 2.0]
    readonly vitsLengthScale: number; // 1 / kokoroSpeed clamped to [0.5, 2.0]
    readonly vitsNoiseScale: number; // [0.35, 0.78]
    readonly vitsNoiseW: number; // [0.40, 0.90]
    readonly pitchSemitones: number; // Forced to 0 for zf_* / zm_*
  };
  readonly timingEnvelope: {
    readonly setupRateMultiplier: number;
    readonly preTurnPauseMs: number;
    readonly punchlineRateMultiplier: number;
    readonly postLinePauseMs: number;
  };
}

export interface MusicalVoiceDirective {
  readonly schemaVersion: '1.0';
  readonly frameId: string;
  readonly tempoBpm: number; // 40..200
  readonly dynamicMarking: 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff';
  readonly cadenceContour:
    | 'rising_tension'
    | 'sustained_pedal'
    | 'abrupt_cut'
    | 'resolving_cadence';
  readonly motifCueTag?: string;
  readonly syncOffsetMs: number;
}

export interface TableReadBeatCue {
  readonly cueIndex: number;
  readonly frameId: string;
  readonly speaker: string;
  readonly plainText: string;
  readonly annotatedLine: string;
  readonly voiceDirective: ComedicVoiceDirectiveV2;
  readonly musicalDirective?: MusicalVoiceDirective;
}

export interface DramaturgTableReadOutput {
  readonly canonicalBoardDigest: string;
  readonly cast: Readonly<Record<string, string>>;
  readonly dialogueScript: string;
  readonly cues: readonly TableReadBeatCue[];
}

export interface VoiceCastingPair {
  readonly kokoroVoiceId: string;
  readonly piperVoiceId: string;
  readonly pitchSemitones: number;
}

const ENSEMBLE_VOICE_POOL: readonly VoiceCastingPair[] = [
  { kokoroVoiceId: 'bm_george', piperVoiceId: 'en_GB-alan-medium', pitchSemitones: -1 },
  { kokoroVoiceId: 'af_bella', piperVoiceId: 'en_US-lessac-high', pitchSemitones: 0 },
  { kokoroVoiceId: 'am_fenrir', piperVoiceId: 'en_US-ryan-high', pitchSemitones: -2 },
  { kokoroVoiceId: 'af_heart', piperVoiceId: 'en_US-amy-medium', pitchSemitones: 1 },
  { kokoroVoiceId: 'bm_lewis', piperVoiceId: 'en_GB-cori-high', pitchSemitones: 0 },
  { kokoroVoiceId: 'bf_emma', piperVoiceId: 'en_GB-alba-medium', pitchSemitones: 0 },
  { kokoroVoiceId: 'am_michael', piperVoiceId: 'en_US-joe-medium', pitchSemitones: -1 },
  { kokoroVoiceId: 'af_nicole', piperVoiceId: 'en_US-kristin-medium', pitchSemitones: 0 },
];

function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

function round3(val: number): number {
  return Number(val.toFixed(3));
}

export function buildComedicVoiceDirectiveV2(params: {
  readonly speakerId: string;
  readonly kokoroVoiceId: string;
  readonly piperVoiceId: string;
  readonly emotion: SoundboardEmotion;
  readonly mood?: SoundboardHumorMood;
  readonly speed: number;
  readonly noiseScale?: number;
  readonly noiseW?: number;
  readonly pitchSemitones?: number;
  readonly preTurnPauseMs?: number;
  readonly postLinePauseMs?: number;
}): ComedicVoiceDirectiveV2 {
  const kokoroSpeed = round3(clamp(params.speed, 0.5, 2.0));
  const vitsLengthScale = round3(clamp(1 / kokoroSpeed, 0.5, 2.0));
  const vitsNoiseScale = round3(clamp(params.noiseScale ?? 0.62, 0.35, 0.78));
  const vitsNoiseW = round3(clamp(params.noiseW ?? 0.72, 0.40, 0.90));

  const isTonalMandarin =
    params.kokoroVoiceId.startsWith('zf_') || params.kokoroVoiceId.startsWith('zm_');
  const pitchSemitones = isTonalMandarin
    ? 0
    : Math.round(clamp(params.pitchSemitones ?? 0, -6, 6));

  return {
    schemaVersion: '2.0',
    speakerId: params.speakerId,
    kokoroVoiceId: params.kokoroVoiceId,
    piperVoiceId: params.piperVoiceId,
    ...(params.mood ? { mood: params.mood } : {}),
    emotion: params.emotion,
    prosody: {
      kokoroSpeed,
      vitsLengthScale,
      vitsNoiseScale,
      vitsNoiseW,
      pitchSemitones,
    },
    timingEnvelope: {
      setupRateMultiplier: 1.04,
      preTurnPauseMs: Math.round(clamp(params.preTurnPauseMs ?? 240, 0, 2500)),
      punchlineRateMultiplier: 0.92,
      postLinePauseMs: Math.round(clamp(params.postLinePauseMs ?? 380, 0, 3000)),
    },
  };
}

function inferEmotionFromText(text: string, frameType: string): SoundboardEmotion {
  const lower = `${frameType} ${text}`.toLowerCase();
  if (/\b(betray|ambush|danger|threat|terror|trap|panic)\b/.test(lower)) return 'fear';
  if (/\b(fury|rage|strike|attack|clash|accuse|confront)\b/.test(lower)) return 'anger';
  if (/\b(loss|grief|mourn|farewell|regret|lost|alone)\b/.test(lower)) return 'sadness';
  if (/\b(reveal|twist|shock|sudden|unexpected|cliffhanger)\b/.test(lower)) return 'surprise';
  if (/\b(celebrate|victory|triumph|launch|delight|welcome)\b/.test(lower)) return 'joy';
  if (/\b(mock|cynic|corrupt|bribe|fraud)\b/.test(lower)) return 'contempt';
  return 'neutral';
}

function extractFrameSpokenTurns(
  frame: MinimalSubgraphFrame,
): Array<{ speaker: string; line: string }> {
  const content = (frame.content ?? {}) as Record<string, unknown>;

  // 1. Screenplay `dialogueBlocks` (`character`, `dialogue` / `text` / `line`)
  if (Array.isArray(content.dialogueBlocks) && content.dialogueBlocks.length > 0) {
    const turns: Array<{ speaker: string; line: string }> = [];
    for (const blk of content.dialogueBlocks) {
      if (blk && typeof blk === 'object') {
        const rec = blk as Record<string, unknown>;
        const speakerRaw =
          typeof rec.character === 'string'
            ? rec.character
            : typeof rec.speaker === 'string'
              ? rec.speaker
              : 'NARRATOR';
        const lineRaw =
          typeof rec.dialogue === 'string'
            ? rec.dialogue
            : typeof rec.line === 'string'
              ? rec.line
              : typeof rec.text === 'string'
                ? rec.text
                : '';
        const cleanLine = stripInvisibleAndControls(lineRaw).replace(/\s+/g, ' ').trim();
        if (cleanLine) {
          turns.push({
            speaker: clampSingleLineC2(speakerRaw.toUpperCase(), 32, 'SPEAKER'),
            line: cleanLine,
          });
        }
      }
    }
    if (turns.length > 0) return turns;
  }

  // 2. RPG `playerVisibleText` + `involvedCharacters[0]`
  if (typeof content.playerVisibleText === 'string' && content.playerVisibleText.trim().length > 0) {
    const chars = Array.isArray(content.involvedCharacters) ? content.involvedCharacters : [];
    const firstChar = typeof chars[0] === 'string' && chars[0].trim().length > 0 ? chars[0] : 'NARRATOR';
    return [
      {
        speaker: clampSingleLineC2(firstChar.toUpperCase(), 32, 'NARRATOR'),
        line: stripInvisibleAndControls(content.playerVisibleText).replace(/\s+/g, ' ').trim(),
      },
    ];
  }

  // 3. Cinematic `audioNotes` / `dialogue` or Marketing `coreMessage` / `cta`
  const altLine =
    (typeof content.dialogue === 'string' && content.dialogue.trim()) ||
    (typeof content.coreMessage === 'string' && content.coreMessage.trim()) ||
    (typeof content.visualDescription === 'string' && content.visualDescription.trim()) ||
    frame.summary ||
    frame.title;

  return [
    {
      speaker: 'NARRATOR',
      line: stripInvisibleAndControls(String(altLine)).replace(/\s+/g, ' ').trim(),
    },
  ];
}

export function generateDramaturgTableRead(
  subgraph: InspectedSubgraphInput,
  options?: {
    readonly castOverrides?: Readonly<Record<string, string>>;
    readonly baseTempoBpm?: number;
    readonly energyMultiplier?: number;
  },
): DramaturgTableReadOutput {
  const baseTempo = Math.round(clamp(options?.baseTempoBpm ?? 96, 40, 200));
  const energy = clamp(options?.energyMultiplier ?? 1.0, 0.6, 1.6);

  const castMap = new Map<string, VoiceCastingPair>();
  let poolCursor = 0;

  function assignVoice(speaker: string): VoiceCastingPair {
    const existing = castMap.get(speaker);
    if (existing) return existing;

    const overrideVoice = options?.castOverrides?.[speaker];
    const basePair = ENSEMBLE_VOICE_POOL[poolCursor % ENSEMBLE_VOICE_POOL.length];
    poolCursor += 1;

    const pair: VoiceCastingPair = overrideVoice
      ? {
          kokoroVoiceId: overrideVoice,
          piperVoiceId: basePair.piperVoiceId,
          pitchSemitones: basePair.pitchSemitones,
        }
      : basePair;

    castMap.set(speaker, pair);
    return pair;
  }

  const cues: TableReadBeatCue[] = [];
  const totalFrames = Math.max(1, subgraph.frames.length);

  subgraph.frames.forEach((annotated, frameIdx) => {
    const frame = annotated.frame;
    const turns = extractFrameSpokenTurns(frame);
    const progress = frameIdx / Math.max(1, totalFrames - 1);

    const dynamicMarking: MusicalVoiceDirective['dynamicMarking'] =
      frame.type === 'set_piece' || frame.type === 'encounter' || progress > 0.75
        ? 'f'
        : progress > 0.45
          ? 'mf'
          : 'mp';
    const cadenceContour: MusicalVoiceDirective['cadenceContour'] =
      frameIdx === totalFrames - 1
        ? 'resolving_cadence'
        : frame.type === 'act_break' || frame.type === 'choice'
          ? 'abrupt_cut'
          : progress > 0.35
            ? 'rising_tension'
            : 'sustained_pedal';

    for (const turn of turns) {
      const voicePair = assignVoice(turn.speaker);
      const emotion = inferEmotionFromText(turn.line, frame.type);
      const pauseMs = frame.type === 'reveal' || frame.type === 'choice' ? 360 : 220;
      const speed =
        (emotion === 'fear' || emotion === 'anger' ? 1.08 : emotion === 'sadness' ? 0.92 : 1.0) *
        energy;

      const voiceDirective = buildComedicVoiceDirectiveV2({
        speakerId: turn.speaker,
        kokoroVoiceId: voicePair.kokoroVoiceId,
        piperVoiceId: voicePair.piperVoiceId,
        emotion,
        mood: subgraph.domainId === 'marketing' ? 'dry' : undefined,
        speed,
        noiseScale: emotion === 'anger' || emotion === 'joy' ? 0.68 : 0.58,
        noiseW: 0.72,
        pitchSemitones: voicePair.pitchSemitones,
        preTurnPauseMs: pauseMs,
        postLinePauseMs: 360,
      });

      // Insert linear-time SSML-lite pre-turn break before the last clause when comma/dash exists
      const commaIdx = turn.line.lastIndexOf(',');
      const bodyWithBreak =
        commaIdx > 8 && commaIdx < turn.line.length - 6
          ? `${turn.line.slice(0, commaIdx + 1)} <break time="${pauseMs}ms"/>${turn.line.slice(commaIdx + 1)}`
          : turn.line;
      const annotatedLine = `{${emotion}}${bodyWithBreak}{/${emotion}}`;

      const musicalDirective: MusicalVoiceDirective = {
        schemaVersion: '1.0',
        frameId: frame.id,
        tempoBpm: Math.round(clamp(baseTempo * (progress > 0.6 ? 1.08 : 1.0), 40, 200)),
        dynamicMarking,
        cadenceContour,
        motifCueTag: `cue-${subgraph.domainId}-${frame.type}`,
        syncOffsetMs: cues.length * 1200,
      };

      cues.push({
        cueIndex: cues.length,
        frameId: frame.id,
        speaker: turn.speaker,
        plainText: turn.line,
        annotatedLine,
        voiceDirective,
        musicalDirective,
      });
    }
  });

  const cast: Record<string, string> = {};
  for (const [speaker, pair] of castMap) {
    cast[speaker] = pair.kokoroVoiceId;
  }

  const dialogueScript = cues.map(c => `${c.speaker}: ${c.plainText}`).join('\n');

  return {
    canonicalBoardDigest: subgraph.canonicalBoardDigest,
    cast,
    dialogueScript,
    cues,
  };
}
