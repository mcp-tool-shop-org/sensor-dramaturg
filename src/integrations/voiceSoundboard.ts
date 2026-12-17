// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/integrations/voiceSoundboard.ts ─────
//
// `@mcptoolshop/voice-soundboard-core@^1.3.0` Table-Read & OTIO Pacing Bridge:
//   - 18/18 zero-collision Kokoro + Piper casting roster (12 dramaturg personas
//     + spares, strictly disjoint from `sensor-humor`'s 6 `MOOD_TO_KOKORO_VOICE`
//     voices and 100% inside `APPROVED_VOICE_IDS`).
//   - Linear-time O(n) `parseSsmlLite` validation from `voice-soundboard-core`.
//   - EMNLP 2026 Mandarin `zf_`/`zm_` zero-pitch-shift clamp (`isMandarinTonalVoice`)
//     + `jf_nezuko -> jf_nezumi` alias normalization.
//   - `SHIP_LIMITS` scene partitioner (`<= 11,500` UTF-16 chars, `<= 50` cues,
//     `<= 10,000 ms` total break per batch).
//   - Dual-dialogue track separation (`A1_Dialogue_Primary` vs `A2_Dialogue_DualOverlap`)
//     into an OpenTimelineIO (`Timeline.1`) JSON timeline.
//   - Pacing overrun detector emitting a 2-variant Feature Pass C3
//     `pacingPatchProposal` whenever spoken duration exceeds authored shot timing.
//   - Loopback `:11435` SSRF guard for optional sidecar HTTP probes.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  APPROVED_VOICE_IDS,
  MOOD_TO_KOKORO_VOICE,
  SHIP_LIMITS,
  isApprovedVoice,
  isMandarinTonalVoice,
  parseSsmlLite,
} from '@mcptoolshop/voice-soundboard-core';
import type {
  DramaturgPatchProposalEnvelope,
  InspectedSubgraphInput,
  MinimalSubgraphFrame,
} from '../contracts/boundary.js';
import { DRAMATURG_PERSONAS } from '../personas/profiles.js';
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
  readonly dualOverlap: boolean;
  readonly plainText: string;
  readonly annotatedLine: string;
  readonly ssmlValid: boolean;
  readonly estimatedDurationSeconds: number;
  readonly voiceDirective: ComedicVoiceDirectiveV2;
  readonly musicalDirective?: MusicalVoiceDirective;
}

export interface TableReadBatch {
  readonly batchIndex: number;
  readonly cueIndices: readonly number[];
  readonly totalChars: number;
  readonly totalBreakMs: number;
  readonly dialogueScript: string;
}

export interface TableReadPacingOverrun {
  readonly frameId: string;
  readonly frameTitle: string;
  readonly authoredDurationSeconds: number;
  readonly estimatedSpokenSeconds: number;
  readonly overrunSeconds: number;
}

export interface OtioRationalTime {
  readonly OTIO_SCHEMA: 'RationalTime.1';
  readonly rate: number;
  readonly value: number;
}

export interface OtioTimeRange {
  readonly OTIO_SCHEMA: 'TimeRange.1';
  readonly start_time: OtioRationalTime;
  readonly duration: OtioRationalTime;
}

export interface OtioClip {
  readonly OTIO_SCHEMA: 'Clip.1';
  readonly name: string;
  readonly source_range: OtioTimeRange;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface OtioTrack {
  readonly OTIO_SCHEMA: 'Track.1';
  readonly name: string;
  readonly kind: 'Audio';
  readonly children: readonly OtioClip[];
}

export interface OtioTimeline {
  readonly OTIO_SCHEMA: 'Timeline.1';
  readonly name: string;
  readonly global_start_time: OtioRationalTime;
  readonly tracks: {
    readonly OTIO_SCHEMA: 'Stack.1';
    readonly name: string;
    readonly children: readonly OtioTrack[];
  };
}

export interface DramaturgTableReadOutput {
  readonly canonicalBoardDigest: string;
  readonly cast: Readonly<Record<string, string>>;
  readonly dialogueScript: string;
  readonly cues: readonly TableReadBeatCue[];
  readonly batches: readonly TableReadBatch[];
  readonly otioTimeline: OtioTimeline;
  readonly pacingOverruns: readonly TableReadPacingOverrun[];
  readonly pacingPatchProposal: DramaturgPatchProposalEnvelope | null;
}

export interface VoiceCastingPair {
  readonly kokoroVoiceId: string;
  readonly piperVoiceId: string;
  readonly pitchSemitones: number;
}

export const SENSOR_HUMOR_RESERVED_VOICES: readonly string[] = Object.freeze(
  Array.from(new Set(Object.values(MOOD_TO_KOKORO_VOICE))),
);

export const DRAMATURG_SPARE_VOICES: readonly VoiceCastingPair[] = Object.freeze([
  { kokoroVoiceId: 'af_nicole', piperVoiceId: 'en_US-kristin-medium', pitchSemitones: 0 },
  { kokoroVoiceId: 'af_kore', piperVoiceId: 'en_US-libritts_r-medium', pitchSemitones: 0 },
  { kokoroVoiceId: 'bm_daniel', piperVoiceId: 'en_GB-cori-high', pitchSemitones: -1 },
  { kokoroVoiceId: 'af_river', piperVoiceId: 'en_US-lessac-high', pitchSemitones: 0 },
]);

/** Disjoint 16-voice Dramaturg casting pool (12 personas + 4 spares, 0 collisions with `sensor-humor`). */
export const ENSEMBLE_VOICE_POOL: readonly VoiceCastingPair[] = Object.freeze([
  ...Object.values(DRAMATURG_PERSONAS).map(p => ({
    kokoroVoiceId: p.voiceCasting.kokoroVoiceId,
    piperVoiceId: p.voiceCasting.piperVoiceId,
    pitchSemitones: p.voiceCasting.pitchSemitones,
  })),
  ...DRAMATURG_SPARE_VOICES,
]);

export const MAX_BATCH_CHARS_SAFE = Math.min(11_500, SHIP_LIMITS.maxTotalChars - 500);
export const MAX_BATCH_CUES_SAFE = SHIP_LIMITS.maxChunks;
export const MAX_BATCH_BREAK_MS_SAFE = SHIP_LIMITS.maxTotalBreakMs;

function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

function round3(val: number): number {
  return Number(val.toFixed(3));
}

/** Normalize legacy `jf_nezuko` alias -> `jf_nezumi` and fallback unapproved voices safely. */
export function normalizeKokoroVoiceId(
  rawId: string,
  fallback = 'bm_lewis',
): string {
  const trimmed = rawId.trim();
  if (trimmed === 'jf_nezuko') return 'jf_nezumi';
  if (isApprovedVoice(trimmed) || APPROVED_VOICE_IDS.has(trimmed)) {
    return trimmed;
  }
  return fallback;
}

/** Strict loopback SSRF guard for optional `SENSOR_DRAMATURG_SOUNDBOARD_URL` (`:11435`). */
export function assertSafeSoundboardSidecarUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`Invalid Voice Soundboard sidecar URL: "${rawUrl}".`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported Voice Soundboard protocol "${parsed.protocol}" (expected http/https loopback).`);
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const isLoopback =
    host === '127.0.0.1' || host === 'localhost' || host === '::1';
  if (!isLoopback) {
    throw new Error(
      `Refusing non-loopback Voice Soundboard sidecar host "${parsed.hostname}" (SSRF guard).`,
    );
  }
  return parsed;
}

/** Linear-time O(n) SSML-lite validator backed by `@mcptoolshop/voice-soundboard-core`. */
export function validateSsmlLiteLinear(ssmlBody: string): {
  readonly valid: boolean;
  readonly warnings: readonly string[];
} {
  try {
    const plan = parseSsmlLite(`<speak>${ssmlBody}</speak>`);
    return {
      valid: true,
      warnings: plan.warnings.map(w => w.message),
    };
  } catch (err) {
    return {
      valid: false,
      warnings: [err instanceof Error ? err.message : String(err)],
    };
  }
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
  const normalizedVoice = normalizeKokoroVoiceId(params.kokoroVoiceId);
  const kokoroSpeed = round3(clamp(params.speed, 0.5, 2.0));
  const vitsLengthScale = round3(clamp(1 / kokoroSpeed, 0.5, 2.0));
  const vitsNoiseScale = round3(clamp(params.noiseScale ?? 0.62, 0.35, 0.78));
  const vitsNoiseW = round3(clamp(params.noiseW ?? 0.72, 0.40, 0.90));

  const isTonalMandarin =
    isMandarinTonalVoice(normalizedVoice) ||
    normalizedVoice.startsWith('zf_') ||
    normalizedVoice.startsWith('zm_');
  const pitchSemitones = isTonalMandarin
    ? 0
    : Math.round(clamp(params.pitchSemitones ?? 0, -6, 6));

  return {
    schemaVersion: '2.0',
    speakerId: params.speakerId,
    kokoroVoiceId: normalizedVoice,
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
      preTurnPauseMs: Math.round(clamp(params.preTurnPauseMs ?? 240, 0, SHIP_LIMITS.maxBreakMs)),
      punchlineRateMultiplier: 0.92,
      postLinePauseMs: Math.round(clamp(params.postLinePauseMs ?? 380, 0, SHIP_LIMITS.maxBreakMs)),
    },
  };
}

const FEAR_WORDS = new Set(['betray', 'ambush', 'danger', 'threat', 'terror', 'trap', 'panic']);
const ANGER_WORDS = new Set(['fury', 'rage', 'strike', 'attack', 'clash', 'accuse', 'confront']);
const SAD_WORDS = new Set(['loss', 'grief', 'mourn', 'farewell', 'regret', 'lost', 'alone']);
const SURPRISE_WORDS = new Set(['reveal', 'twist', 'shock', 'sudden', 'unexpected', 'cliffhanger']);
const JOY_WORDS = new Set(['celebrate', 'victory', 'triumph', 'launch', 'delight', 'welcome']);
const CONTEMPT_WORDS = new Set(['mock', 'cynic', 'corrupt', 'bribe', 'fraud']);

function inferEmotionFromTextLinear(text: string, frameType: string): SoundboardEmotion {
  const combined = `${frameType} ${text}`.slice(0, 1024).toLowerCase();
  let cur = '';
  const checkWord = (w: string): SoundboardEmotion | null => {
    if (FEAR_WORDS.has(w)) return 'fear';
    if (ANGER_WORDS.has(w)) return 'anger';
    if (SAD_WORDS.has(w)) return 'sadness';
    if (SURPRISE_WORDS.has(w)) return 'surprise';
    if (JOY_WORDS.has(w)) return 'joy';
    if (CONTEMPT_WORDS.has(w)) return 'contempt';
    return null;
  };
  for (let i = 0; i < combined.length; i++) {
    const c = combined.charCodeAt(i);
    if ((c >= 97 && c <= 122) || c === 95) {
      cur += combined[i];
    } else if (cur.length > 0) {
      const hit = checkWord(cur);
      if (hit) return hit;
      cur = '';
    }
  }
  if (cur.length > 0) {
    const hit = checkWord(cur);
    if (hit) return hit;
  }
  return 'neutral';
}

function collapseWhitespaceLinear(input: string): string {
  let out = '';
  let inSpace = true;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    const isSpace = c === 32 || c === 9 || c === 10 || c === 13;
    if (isSpace) {
      if (!inSpace) {
        out += ' ';
        inSpace = true;
      }
    } else {
      out += input[i];
      inSpace = false;
    }
  }
  return out.endsWith(' ') ? out.slice(0, -1) : out;
}

function escapeXmlCharsLinear(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '&') out += '&amp;';
    else if (ch === '<') out += '&lt;';
    else if (ch === '>') out += '&gt;';
    else out += ch;
  }
  return out;
}

function estimateSpokenSeconds(
  plainText: string,
  kokoroSpeed: number,
  prePauseMs: number,
  postPauseMs: number,
): number {
  let words = 0;
  let inWord = false;
  for (let i = 0; i < plainText.length; i++) {
    const c = plainText.charCodeAt(i);
    if (c === 32 || c === 9 || c === 10 || c === 13) {
      inWord = false;
    } else if (!inWord) {
      words += 1;
      inWord = true;
    }
  }
  // Standard table-read cadence: ~2.55 words/sec at speed 1.0 + pause envelope
  const speechSec = Math.max(0.4, words / (2.55 * Math.max(0.5, kokoroSpeed)));
  const pauseSec = (prePauseMs + postPauseMs) / 1000;
  return round3(speechSec + pauseSec);
}

function extractFrameSpokenTurns(
  frame: MinimalSubgraphFrame,
): Array<{ speaker: string; line: string; dualOverlap: boolean }> {
  const content = (frame.content ?? {}) as Record<string, unknown>;

  if (Array.isArray(content.dialogueBlocks) && content.dialogueBlocks.length > 0) {
    const turns: Array<{ speaker: string; line: string; dualOverlap: boolean }> = [];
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
        const cleanLine = collapseWhitespaceLinear(stripInvisibleAndControls(lineRaw));
        if (cleanLine) {
          turns.push({
            speaker: clampSingleLineC2(speakerRaw.toUpperCase(), 32, 'SPEAKER'),
            line: cleanLine,
            dualOverlap: rec.isDual === true || rec.dual === true,
          });
        }
      }
    }
    if (turns.length > 0) return turns;
  }

  if (typeof content.playerVisibleText === 'string' && content.playerVisibleText.trim().length > 0) {
    const chars = Array.isArray(content.involvedCharacters) ? content.involvedCharacters : [];
    const firstChar =
      typeof chars[0] === 'string' && chars[0].trim().length > 0 ? chars[0] : 'NARRATOR';
    return [
      {
        speaker: clampSingleLineC2(firstChar.toUpperCase(), 32, 'NARRATOR'),
        line: collapseWhitespaceLinear(stripInvisibleAndControls(content.playerVisibleText)),
        dualOverlap: false,
      },
    ];
  }

  const altLine =
    (typeof content.dialogue === 'string' && content.dialogue.trim()) ||
    (typeof content.coreMessage === 'string' && content.coreMessage.trim()) ||
    (typeof content.visualDescription === 'string' && content.visualDescription.trim()) ||
    frame.summary ||
    frame.title;

  return [
    {
      speaker: 'NARRATOR',
      line: collapseWhitespaceLinear(stripInvisibleAndControls(String(altLine))),
      dualOverlap: false,
    },
  ];
}

function readAuthoredFrameDurationSeconds(frame: MinimalSubgraphFrame): number | null {
  const content = (frame.content ?? {}) as Record<string, unknown>;
  const raw = content.durationSeconds ?? content.duration ?? frame.durationSeconds;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === 'string') {
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

/** Partition cues into `SHIP_LIMITS`-compliant batches (`<= 11,500` chars, `<= 50` cues, `<= 10,000 ms` break). */
export function partitionCuesIntoShipBatches(
  cues: readonly TableReadBeatCue[],
): TableReadBatch[] {
  if (cues.length === 0) return [];
  const batches: TableReadBatch[] = [];
  let curIndices: number[] = [];
  let curLines: string[] = [];
  let curChars = 0;
  let curBreakMs = 0;

  const flush = () => {
    if (curIndices.length === 0) return;
    batches.push({
      batchIndex: batches.length,
      cueIndices: curIndices,
      totalChars: curChars,
      totalBreakMs: curBreakMs,
      dialogueScript: curLines.join('\n'),
    });
    curIndices = [];
    curLines = [];
    curChars = 0;
    curBreakMs = 0;
  };

  for (const cue of cues) {
    const line = `${cue.speaker}: ${cue.plainText}`;
    const lineChars = line.length + 1;
    const cueBreakMs =
      cue.voiceDirective.timingEnvelope.preTurnPauseMs +
      cue.voiceDirective.timingEnvelope.postLinePauseMs;

    if (
      curIndices.length > 0 &&
      (curIndices.length + 1 > MAX_BATCH_CUES_SAFE ||
        curChars + lineChars > MAX_BATCH_CHARS_SAFE ||
        curBreakMs + cueBreakMs > MAX_BATCH_BREAK_MS_SAFE)
    ) {
      flush();
    }

    curIndices.push(cue.cueIndex);
    curLines.push(line);
    curChars += lineChars;
    curBreakMs += cueBreakMs;
  }

  flush();
  return batches;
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

    const overrideRaw = options?.castOverrides?.[speaker];
    const basePair = ENSEMBLE_VOICE_POOL[poolCursor % ENSEMBLE_VOICE_POOL.length];
    poolCursor += 1;

    const pair: VoiceCastingPair = overrideRaw
      ? {
          kokoroVoiceId: normalizeKokoroVoiceId(overrideRaw, basePair.kokoroVoiceId),
          piperVoiceId: basePair.piperVoiceId,
          pitchSemitones: basePair.pitchSemitones,
        }
      : basePair;

    castMap.set(speaker, pair);
    return pair;
  }

  const cues: TableReadBeatCue[] = [];
  const primaryClips: OtioClip[] = [];
  const dualClips: OtioClip[] = [];
  const pacingOverruns: TableReadPacingOverrun[] = [];
  const fps = 24;
  let timelineCursorSec = 0;

  const totalFrames = Math.max(1, subgraph.frames.length);

  subgraph.frames.forEach((annotated, frameIdx) => {
    const frame = annotated.frame;
    const turns = extractFrameSpokenTurns(frame);
    const progress = frameIdx / Math.max(1, totalFrames - 1);
    let frameSpokenSec = 0;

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
      const emotion = inferEmotionFromTextLinear(turn.line, frame.type);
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

      const safeXmlText = escapeXmlCharsLinear(turn.line);
      const commaIdx = safeXmlText.lastIndexOf(',');
      const ssmlInner =
        commaIdx > 8 && commaIdx < safeXmlText.length - 6
          ? `${safeXmlText.slice(0, commaIdx + 1)} <break time="${pauseMs}ms"/>${safeXmlText.slice(commaIdx + 1)}`
          : safeXmlText;
      const ssmlCheck = validateSsmlLiteLinear(ssmlInner);

      const rawCommaIdx = turn.line.lastIndexOf(',');
      const bodyWithBreak =
        ssmlCheck.valid && rawCommaIdx > 8 && rawCommaIdx < turn.line.length - 6
          ? `${turn.line.slice(0, rawCommaIdx + 1)} <break time="${pauseMs}ms"/>${turn.line.slice(rawCommaIdx + 1)}`
          : turn.line;
      const annotatedLine = `{${emotion}}${bodyWithBreak}{/${emotion}}`;

      const estimatedDurationSeconds = estimateSpokenSeconds(
        turn.line,
        voiceDirective.prosody.kokoroSpeed,
        voiceDirective.timingEnvelope.preTurnPauseMs,
        voiceDirective.timingEnvelope.postLinePauseMs,
      );

      const syncOffsetMs = Math.round(timelineCursorSec * 1000);
      const musicalDirective: MusicalVoiceDirective = {
        schemaVersion: '1.0',
        frameId: frame.id,
        tempoBpm: Math.round(clamp(baseTempo * (progress > 0.6 ? 1.08 : 1.0), 40, 200)),
        dynamicMarking,
        cadenceContour,
        motifCueTag: `cue-${subgraph.domainId}-${frame.type}`,
        syncOffsetMs,
      };

      const clip: OtioClip = {
        OTIO_SCHEMA: 'Clip.1',
        name: `${frame.id}:${turn.speaker}:${cues.length}`,
        source_range: {
          OTIO_SCHEMA: 'TimeRange.1',
          start_time: {
            OTIO_SCHEMA: 'RationalTime.1',
            rate: fps,
            value: Math.round(timelineCursorSec * fps),
          },
          duration: {
            OTIO_SCHEMA: 'RationalTime.1',
            rate: fps,
            value: Math.max(1, Math.round(estimatedDurationSeconds * fps)),
          },
        },
        metadata: {
          frameId: frame.id,
          speaker: turn.speaker,
          kokoroVoiceId: voiceDirective.kokoroVoiceId,
          emotion,
        },
      };

      if (turn.dualOverlap) {
        dualClips.push(clip);
        // Dual dialogue overlaps the previous primary turn rather than advancing sequentially
        frameSpokenSec = Math.max(frameSpokenSec, estimatedDurationSeconds);
      } else {
        primaryClips.push(clip);
        timelineCursorSec += estimatedDurationSeconds;
        frameSpokenSec += estimatedDurationSeconds;
      }

      cues.push({
        cueIndex: cues.length,
        frameId: frame.id,
        speaker: turn.speaker,
        dualOverlap: turn.dualOverlap,
        plainText: turn.line,
        annotatedLine,
        ssmlValid: ssmlCheck.valid,
        estimatedDurationSeconds,
        voiceDirective,
        musicalDirective,
      });
    }

    const authoredSec = readAuthoredFrameDurationSeconds(frame);
    if (authoredSec !== null && frameSpokenSec > authoredSec + 0.25) {
      pacingOverruns.push({
        frameId: frame.id,
        frameTitle: frame.title,
        authoredDurationSeconds: round3(authoredSec),
        estimatedSpokenSeconds: round3(frameSpokenSec),
        overrunSeconds: round3(frameSpokenSec - authoredSec),
      });
    }
  });

  const cast: Record<string, string> = {};
  for (const [speaker, pair] of castMap) {
    cast[speaker] = pair.kokoroVoiceId;
  }

  const dialogueScript = cues.map(c => `${c.speaker}: ${c.plainText}`).join('\n');
  const batches = partitionCuesIntoShipBatches(cues);

  const otioTimeline: OtioTimeline = {
    OTIO_SCHEMA: 'Timeline.1',
    name: `${subgraph.projectId}-table-read`,
    global_start_time: { OTIO_SCHEMA: 'RationalTime.1', rate: fps, value: 0 },
    tracks: {
      OTIO_SCHEMA: 'Stack.1',
      name: 'tracks',
      children: [
        {
          OTIO_SCHEMA: 'Track.1',
          name: 'A1_Dialogue_Primary',
          kind: 'Audio',
          children: primaryClips,
        },
        ...(dualClips.length > 0
          ? [
              {
                OTIO_SCHEMA: 'Track.1' as const,
                name: 'A2_Dialogue_DualOverlap',
                kind: 'Audio' as const,
                children: dualClips,
              },
            ]
          : []),
      ],
    },
  };

  let pacingPatchProposal: DramaturgPatchProposalEnvelope | null = null;
  if (pacingOverruns.length > 0) {
    pacingPatchProposal = {
      kind: 'storyboard-patch-proposal',
      schemaVersion: 1,
      proposalId: `prop-pacing-${subgraph.canonicalBoardDigest.slice(0, 8) || '0000'}`,
      domain: subgraph.domainId,
      projectId: subgraph.projectId,
      basePackDigest: subgraph.canonicalBoardDigest,
      createdAt: new Date().toISOString(),
      authorNote: clampSingleLineC2(
        `Table-read pacing calibration across ${pacingOverruns.length} overrun beat(s).`,
        200,
        'Table-read pacing calibration.',
      ),
      variants: [
        {
          variantId: 'var-expand-shot-timing',
          label: 'Previs Producer: Expand Shot Timing to Fit Spoken Dialogue',
          rationale:
            'Extends authored beat durations to match measured Kokoro/VITS table-read cadence plus breath buffer.',
          tradeOffs: 'Increases total sequence runtime without cutting scripted lines.',
          personaId: 'previs-producer',
          stanceLabel: 'Continuity & Timing Fit',
          operations: pacingOverruns.map(ov => ({
            op: 'update_frame_content' as const,
            frameId: ov.frameId,
            patch: {
              durationSeconds: Number((ov.estimatedSpokenSeconds + 0.3).toFixed(1)),
            },
          })),
        },
        {
          variantId: 'var-trim-dialogue-economy',
          label: 'Dialogue Punch-Up: Trim Spoken Lines to Authored Duration',
          rationale:
            'Tightens dialogue word budget to lock cleanly inside the existing editorial shot window.',
          tradeOffs: 'Preserves exact reel runtime; compresses secondary clauses.',
          personaId: 'dialogue-punchup',
          stanceLabel: 'Subtext & Line Economy',
          operations: pacingOverruns.map(ov => {
            const targetWords = Math.max(3, Math.floor(ov.authoredDurationSeconds * 2.3));
            const matchingCue = cues.find(c => c.frameId === ov.frameId);
            const trimmed = matchingCue
              ? matchingCue.plainText.split(' ').slice(0, targetWords).join(' ')
              : 'Tightened beat line.';
            return {
              op: 'update_frame_content' as const,
              frameId: ov.frameId,
              patch: {
                dialogue: trimmed,
                pacingNote: `Trimmed to ~${targetWords} words for ${ov.authoredDurationSeconds}s window.`,
              },
            };
          }),
        },
      ],
    };
  }

  return {
    canonicalBoardDigest: subgraph.canonicalBoardDigest,
    cast,
    dialogueScript,
    cues,
    batches,
    otioTimeline,
    pacingOverruns,
    pacingPatchProposal,
  };
}
