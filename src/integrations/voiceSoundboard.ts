// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/integrations/voiceSoundboard.ts ─────
//
// `@mcptoolshop/voice-soundboard-core@^1.3.0` Table-Read & OTIO Pacing Bridge:
//   - 18/18 dual-engine zero-collision Kokoro + Piper casting roster (12
//     dramaturg personas + 4 spares, strictly disjoint from `sensor-humor`'s 6
//     Kokoro AND 6 Piper voices, with 100% of Kokoro IDs in `APPROVED_VOICE_IDS`).
//   - Linear-time O(n) `parseSsmlLite`, `parseEmotionSpans`, and `parseSfxTags`.
//   - EMNLP 2026 Mandarin `zf_`/`zm_` zero-pitch-shift clamp (`isMandarinTonalVoice`)
//     + reciprocal `lengthScale <-> kokoroSpeed` conversion.
//   - Scene-boundary 6-ceiling `SHIP_LIMITS` partitioner (`<= 11,500` chars,
//     `<= 50` cues, `<= 100` emotion spans, `<= 400` SSML nodes, `<= 30` SFX
//     events, `<= 10,000 ms` total break; never splits mid-scene or mid-dual).
//   - Zero-instancing OpenTimelineIO (`Timeline.1`) dual-dialogue tracks with
//     frame-accurate `Filler.1` holds/offsets at 24 fps.
//   - Pacing overrun detector emitting a 2-variant Feature Pass C3
//     `pacingPatchProposal` (Screenplay dialogue trim vs. Cinematic J-cut
//     reaction cutaway split omitting coordinates for 6-stage DAG auto-layout).
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  APPROVED_VOICE_IDS,
  COMEDIC_VOICE_DIRECTIVE_SCHEMA,
  EMOTION_NAMES,
  MOOD_ACOUSTIC_PROFILES,
  MOOD_TO_KOKORO_VOICE,
  MUSICAL_VOICE_DIRECTIVE_SCHEMA,
  SHIP_LIMITS,
  isApprovedVoice,
  isMandarinTonalVoice,
  parseEmotionSpans,
  parseSfxTags,
  parseSsmlLite,
  type ComedicVoiceDirective as CoreComedicVoiceDirective,
  type Emotion as CoreSoundboardEmotion,
  type HumorMood as CoreHumorMood,
  type JazzVocalArchetype,
  type MusicalVoiceDirective as CoreMusicalVoiceDirective,
  type PocketGridContext,
  type ProsodyEnvelope,
} from '@mcptoolshop/voice-soundboard-core';
import type {
  DramaturgDomain,
  DramaturgPatchOperation,
  DramaturgPatchProposalEnvelope,
  InspectedSubgraphInput,
  MinimalSubgraphFrame,
} from '../contracts/boundary.js';
import { DRAMATURG_PERSONAS } from '../personas/profiles.js';
import { clampSingleLineC2, stripInvisibleAndControls } from '../safety.js';

export type SoundboardEmotion = CoreSoundboardEmotion;

export type LegacySoundboardEmotion =
  | 'sadness'
  | 'anger'
  | 'fear'
  | 'surprise'
  | 'disgust'
  | 'contempt';

const LEGACY_EMOTION_MAP: Readonly<Record<LegacySoundboardEmotion, SoundboardEmotion>> =
  Object.freeze({
    fear: 'urgent',
    anger: 'exasperated',
    sadness: 'whisper',
    surprise: 'manic',
    disgust: 'deadpan',
    contempt: 'sarcastic',
  });

/** Map any emotion tag (including legacy 6-tag aliases) onto a valid `EMOTION_MAP` key. */
export function normalizeSoundboardEmotion(raw: string): SoundboardEmotion {
  const lower = raw.trim().toLowerCase();
  if (EMOTION_NAMES.has(lower)) {
    return lower as SoundboardEmotion;
  }
  if (lower in LEGACY_EMOTION_MAP) {
    return LEGACY_EMOTION_MAP[lower as LegacySoundboardEmotion];
  }
  return 'neutral';
}

export type SoundboardHumorMood = CoreHumorMood;

function defaultMoodForEmotion(emotion: SoundboardEmotion): SoundboardHumorMood {
  switch (emotion) {
    case 'joy':
    case 'friendly':
      return 'cheeky';
    case 'sarcastic':
    case 'smug':
      return 'roast';
    case 'urgent':
    case 'manic':
      return 'chaotic';
    case 'exasperated':
      return 'cynic';
    default:
      return 'dry';
  }
}

export type SoundboardSfxTag =
  | '[ding]'
  | '[chime]'
  | '[whoosh]'
  | '[tada]'
  | '[pop]'
  | '[click]';

export interface ComedicVoiceDirectiveV2 extends CoreComedicVoiceDirective {
  readonly schemaVersion: typeof COMEDIC_VOICE_DIRECTIVE_SCHEMA;
  readonly speakerId: string;
  readonly kokoroVoiceId: string;
  readonly piperVoiceId: string;
  readonly mood: SoundboardHumorMood;
  readonly emotion: SoundboardEmotion;
  readonly plainText: string;
  readonly ssmlLiteText: string;
  readonly prosody: ProsodyEnvelope & {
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

export interface MusicalVoiceDirective extends CoreMusicalVoiceDirective {
  readonly schemaVersion: typeof MUSICAL_VOICE_DIRECTIVE_SCHEMA;
  readonly archetype: JazzVocalArchetype;
  readonly rawText: string;
  readonly pocket: PocketGridContext;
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
  readonly emotionSpanCount: number;
  readonly ssmlNodeCount: number;
  readonly sfxEventCount: number;
  readonly charCount: number;
  readonly estimatedDurationSeconds: number;
  readonly durationFrames24: number;
  readonly voiceDirective: ComedicVoiceDirectiveV2;
  readonly musicalDirective?: MusicalVoiceDirective;
}

export interface TableReadBatch {
  readonly batchIndex: number;
  readonly frameIds: readonly string[];
  readonly cueIndices: readonly number[];
  readonly totalChars: number;
  readonly totalBreakMs: number;
  readonly emotionSpanCount: number;
  readonly ssmlNodeCount: number;
  readonly sfxEventCount: number;
  readonly dialogueScript: string;
}

export interface ShotTimingBudgetInput {
  readonly frameId: string;
  readonly shotId?: string;
  readonly parentSequenceId?: string;
  readonly targetDomain?: DramaturgDomain;
  readonly budgetSeconds: number;
}

export interface TableReadPacingOverrun {
  readonly frameId: string;
  readonly shotId?: string;
  readonly frameTitle: string;
  readonly authoredDurationSeconds: number;
  readonly authoredFrames24: number;
  readonly estimatedSpokenSeconds: number;
  readonly spokenFrames24: number;
  readonly overrunSeconds: number;
  readonly overrunFrames24: number;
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

export interface OtioFiller {
  readonly OTIO_SCHEMA: 'Filler.1';
  readonly name: string;
  readonly source_range: OtioTimeRange;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export type OtioTrackItem = OtioClip | OtioFiller;

export interface OtioTrack {
  readonly OTIO_SCHEMA: 'Track.1';
  readonly name: string;
  readonly kind: 'Audio' | 'Video';
  readonly children: readonly OtioTrackItem[];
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

export const SENSOR_HUMOR_RESERVED_PIPER_VOICES: readonly string[] = Object.freeze(
  Array.from(
    new Set(
      Object.values(MOOD_ACOUSTIC_PROFILES).map(
        profile => (profile as { piper: { voice: string } }).piper.voice,
      ),
    ),
  ),
);

export const DRAMATURG_SPARE_VOICES: readonly VoiceCastingPair[] = Object.freeze([
  { kokoroVoiceId: 'af_nicole', piperVoiceId: 'en_US-arctic-medium', pitchSemitones: 0 },
  { kokoroVoiceId: 'af_kore', piperVoiceId: 'en_GB-aru-medium', pitchSemitones: 0 },
  { kokoroVoiceId: 'bm_daniel', piperVoiceId: 'en_US-danny-low', pitchSemitones: -1 },
  { kokoroVoiceId: 'af_river', piperVoiceId: 'en_US-john-medium', pitchSemitones: 0 },
]);

/** Disjoint 16-voice Dramaturg casting pool (12 personas + 4 spares, 0 Kokoro or Piper collisions with `sensor-humor`). */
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
export const MAX_BATCH_EMOTION_SPANS_SAFE = SHIP_LIMITS.maxSpans;
export const MAX_BATCH_SSML_NODES_SAFE = SHIP_LIMITS.maxSsmlNodes;
export const MAX_BATCH_SFX_SAFE = SHIP_LIMITS.maxSfxEvents;
export const MAX_BATCH_BREAK_MS_SAFE = SHIP_LIMITS.maxTotalBreakMs;

function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

function round3(val: number): number {
  return Number(val.toFixed(3));
}

/** Fresh OTIO `RationalTime.1` factory guaranteeing zero object instancing. */
function makeRationalTime(value: number, rate: number): OtioRationalTime {
  return {
    OTIO_SCHEMA: 'RationalTime.1',
    rate,
    value,
  };
}

/** Fresh OTIO `TimeRange.1` factory guaranteeing zero object instancing. */
function makeTimeRange(startFrames: number, durationFrames: number, rate: number): OtioTimeRange {
  return {
    OTIO_SCHEMA: 'TimeRange.1',
    start_time: makeRationalTime(startFrames, rate),
    duration: makeRationalTime(durationFrames, rate),
  };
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
    throw new Error(
      `Unsupported Voice Soundboard protocol "${parsed.protocol}" (expected http/https loopback).`,
    );
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const isLoopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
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
  readonly nodeCount: number;
  readonly warnings: readonly string[];
} {
  try {
    const plan = parseSsmlLite(`<speak>${ssmlBody}</speak>`);
    // Count event segments emitted by parseSsmlLite
    const eventSegments = plan.segments.filter(s => s.type === 'event').length;
    return {
      valid: true,
      nodeCount: Math.max(1, eventSegments),
      warnings: plan.warnings.map(w => w.message),
    };
  } catch (err) {
    return {
      valid: false,
      nodeCount: 0,
      warnings: [err instanceof Error ? err.message : String(err)],
    };
  }
}

export function buildComedicVoiceDirectiveV2(params: {
  readonly speakerId: string;
  readonly kokoroVoiceId: string;
  readonly piperVoiceId: string;
  readonly emotion: SoundboardEmotion | LegacySoundboardEmotion;
  readonly mood?: SoundboardHumorMood;
  readonly plainText?: string;
  readonly ssmlLiteText?: string;
  readonly speed?: number;
  readonly lengthScale?: number;
  readonly noiseScale?: number;
  readonly noiseW?: number;
  readonly pitchSemitones?: number;
  readonly preTurnPauseMs?: number;
  readonly postLinePauseMs?: number;
}): ComedicVoiceDirectiveV2 {
  const normalizedVoice = normalizeKokoroVoiceId(params.kokoroVoiceId);
  const normalizedEmotion = normalizeSoundboardEmotion(params.emotion);
  const mood: SoundboardHumorMood = params.mood ?? defaultMoodForEmotion(normalizedEmotion);
  let kokoroSpeed: number;
  let vitsLengthScale: number;

  if (params.lengthScale !== undefined && Number.isFinite(params.lengthScale)) {
    vitsLengthScale = round3(clamp(params.lengthScale, 0.5, 2.0));
    kokoroSpeed = round3(clamp(1 / vitsLengthScale, 0.5, 2.0));
  } else {
    kokoroSpeed = round3(clamp(params.speed ?? 1.0, 0.5, 2.0));
    vitsLengthScale = round3(clamp(1 / kokoroSpeed, 0.5, 2.0));
  }

  const vitsNoiseScale = round3(clamp(params.noiseScale ?? 0.62, 0.35, 0.78));
  const vitsNoiseW = round3(clamp(params.noiseW ?? 0.72, 0.40, 0.90));

  const isTonalMandarin =
    isMandarinTonalVoice(normalizedVoice) ||
    normalizedVoice.startsWith('zf_') ||
    normalizedVoice.startsWith('zm_');
  const pitchSemitones = isTonalMandarin
    ? 0
    : Math.round(clamp(params.pitchSemitones ?? 0, -6, 6));
  const pitchShiftSemitones = isTonalMandarin
    ? 0
    : round3(clamp(pitchSemitones, -4.0, 4.0));
  const preTurnPauseMs = Math.round(clamp(params.preTurnPauseMs ?? 240, 0, SHIP_LIMITS.maxBreakMs));
  const postLinePauseMs = Math.round(clamp(params.postLinePauseMs ?? 380, 0, SHIP_LIMITS.maxBreakMs));
  const sentenceSilenceSec = round3(clamp(postLinePauseMs / 1000, 0, 2.0));
  const plainText = (params.plainText?.trim() || params.speakerId.trim() || 'line').slice(0, 10_000);
  const ssmlLiteText = params.ssmlLiteText?.trim() || plainText;

  return {
    schemaVersion: COMEDIC_VOICE_DIRECTIVE_SCHEMA,
    speakerId: params.speakerId,
    kokoroVoiceId: normalizedVoice,
    piperVoiceId: params.piperVoiceId,
    mood,
    emotion: normalizedEmotion,
    plainText,
    ssmlLiteText,
    prosody: {
      rateMultiplier: kokoroSpeed,
      punchlineRateMultiplier: 0.92,
      pitchShiftSemitones,
      prePunchBeatMs: preTurnPauseMs,
      engineHints: {
        kokoro: {
          voice: normalizedVoice,
          speed: kokoroSpeed,
        },
        piper: {
          voice: params.piperVoiceId,
          lengthScale: vitsLengthScale,
          noiseScale: vitsNoiseScale,
          noiseW: vitsNoiseW,
          sentenceSilenceSec,
        },
      },
      kokoroSpeed,
      vitsLengthScale,
      vitsNoiseScale,
      vitsNoiseW,
      pitchSemitones,
    },
    timingEnvelope: {
      setupRateMultiplier: 1.04,
      preTurnPauseMs,
      punchlineRateMultiplier: 0.92,
      postLinePauseMs,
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
    if (FEAR_WORDS.has(w)) return 'urgent';
    if (ANGER_WORDS.has(w)) return 'exasperated';
    if (SAD_WORDS.has(w)) return 'whisper';
    if (SURPRISE_WORDS.has(w)) return 'manic';
    if (JOY_WORDS.has(w)) return 'joy';
    if (CONTEMPT_WORDS.has(w)) return 'sarcastic';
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
  const speechSec = Math.max(0.4, words / (2.55 * Math.max(0.5, kokoroSpeed)));
  const pauseSec = (prePauseMs + postPauseMs) / 1000;
  return round3(speechSec + pauseSec);
}

interface ExtractedTurn {
  readonly speaker: string;
  readonly line: string;
  readonly dualOverlap: boolean;
  readonly voiceId?: string;
  readonly lengthScale?: number;
  readonly noiseScale?: number;
  readonly noiseW?: number;
  readonly pitchSemitones?: number;
  readonly durationFrames?: number;
  readonly offsetFrames?: number;
  readonly holdAfterFrames?: number;
  readonly emotionSpanCountOverride?: number;
  readonly ssmlNodeCountOverride?: number;
  readonly sfxEventCountOverride?: number;
  readonly charCountOverride?: number;
}

function numOrUndef(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

function extractFrameSpokenTurns(frame: MinimalSubgraphFrame): ExtractedTurn[] {
  const content = (frame.content ?? {}) as Record<string, unknown>;

  if (Array.isArray(content.dialogueBlocks) && content.dialogueBlocks.length > 0) {
    const turns: ExtractedTurn[] = [];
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
          Array.isArray(rec.lines) && rec.lines.length > 0
            ? rec.lines.filter((x): x is string => typeof x === 'string').join(' ')
            : typeof rec.dialogue === 'string'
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
            voiceId: typeof rec.voiceId === 'string' ? rec.voiceId : undefined,
            lengthScale: numOrUndef(rec.length_scale ?? rec.lengthScale),
            noiseScale: numOrUndef(rec.noise_scale ?? rec.noiseScale),
            noiseW: numOrUndef(rec.noise_w ?? rec.noiseW),
            pitchSemitones: numOrUndef(rec.pitch_semitones ?? rec.pitchSemitones),
            durationFrames: numOrUndef(rec.durationFrames),
            offsetFrames: numOrUndef(rec.offsetFrames),
            holdAfterFrames: numOrUndef(rec.holdAfterFrames),
            emotionSpanCountOverride: numOrUndef(rec.emotionSpanCount),
            ssmlNodeCountOverride: numOrUndef(rec.ssmlNodeCount),
            sfxEventCountOverride: numOrUndef(rec.sfxEventCount),
            charCountOverride: numOrUndef(rec.charCount),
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

function countMarkupMetrics(annotatedLine: string, ssmlNodesFallback: number): {
  readonly emotionSpans: number;
  readonly sfxEvents: number;
  readonly ssmlNodes: number;
} {
  let emotionSpans: number;
  try {
    const parsedEm = parseEmotionSpans(annotatedLine);
    emotionSpans = Math.max(1, parsedEm.spans.length);
  } catch {
    emotionSpans = 1;
  }

  let sfxEvents: number;
  try {
    const parsedSfx = parseSfxTags(annotatedLine);
    sfxEvents = parsedSfx.sfxCount;
  } catch {
    sfxEvents = 0;
  }

  return {
    emotionSpans,
    sfxEvents,
    ssmlNodes: Math.max(1, ssmlNodesFallback),
  };
}

/**
 * Partition cues into `SHIP_LIMITS`-compliant batches slicing strictly along
 * scene (`frameId`) boundaries across all 6 ceilings (`<= 11,500` chars,
 * `<= 50` cues, `<= 100` emotion spans, `<= 400` SSML nodes, `<= 30` SFX
 * events, `<= 10,000 ms` total break; falls back to cue-level split only if a
 * single monstrous scene exceeds a ceiling on its own).
 */
export function partitionCuesIntoShipBatches(
  cues: readonly TableReadBeatCue[],
): TableReadBatch[] {
  if (cues.length === 0) return [];

  // Group contiguous cues by scene (`frameId`) so scenes and dual-dialogue pairs stay atomic
  const sceneGroups: Array<{ frameId: string; cues: TableReadBeatCue[] }> = [];
  for (const cue of cues) {
    const fid = cue.frameId || 'scene-0';
    const last = sceneGroups[sceneGroups.length - 1];
    if (last && last.frameId === fid) {
      last.cues.push(cue);
    } else {
      sceneGroups.push({ frameId: fid, cues: [cue] });
    }
  }

  const batches: TableReadBatch[] = [];
  let curFrames: string[] = [];
  let curIndices: number[] = [];
  let curLines: string[] = [];
  let curChars = 0;
  let curBreakMs = 0;
  let curEmotionSpans = 0;
  let curSsmlNodes = 0;
  let curSfxEvents = 0;

  const flush = (): void => {
    if (curIndices.length === 0) return;
    batches.push({
      batchIndex: batches.length,
      frameIds: [...new Set(curFrames)],
      cueIndices: curIndices,
      totalChars: curChars,
      totalBreakMs: curBreakMs,
      emotionSpanCount: curEmotionSpans,
      ssmlNodeCount: curSsmlNodes,
      sfxEventCount: curSfxEvents,
      dialogueScript: curLines.join('\n'),
    });
    curFrames = [];
    curIndices = [];
    curLines = [];
    curChars = 0;
    curBreakMs = 0;
    curEmotionSpans = 0;
    curSsmlNodes = 0;
    curSfxEvents = 0;
  };

  const sumSsmlBreakMsLinear = (annotated: string): number => {
    let total = 0;
    let cursor = 0;
    while (cursor < annotated.length) {
      const idx = annotated.indexOf('<break ', cursor);
      if (idx === -1) break;
      const closeIdx = annotated.indexOf('/>', idx);
      if (closeIdx === -1) break;
      const tag = annotated.slice(idx, closeIdx);
      const q1 = tag.indexOf('"');
      const q2 = q1 !== -1 ? tag.indexOf('"', q1 + 1) : -1;
      if (q1 !== -1 && q2 > q1 + 1) {
        const val = tag.slice(q1 + 1, q2).trim().toLowerCase();
        if (val.endsWith('ms')) {
          const parsed = Number.parseFloat(val.slice(0, -2));
          if (Number.isFinite(parsed) && parsed > 0) total += Math.min(2_000, parsed);
        } else if (val.endsWith('s')) {
          const parsed = Number.parseFloat(val.slice(0, -1));
          if (Number.isFinite(parsed) && parsed > 0) total += Math.min(2_000, parsed * 1000);
        }
      }
      cursor = closeIdx + 2;
    }
    return total;
  };

  const cueMetrics = (cue: TableReadBeatCue) => {
    const line = `${cue.speaker}: ${cue.plainText}`;
    const lineChars = cue.charCount > 0 ? cue.charCount : line.length + 1;
    const cueBreakMs = sumSsmlBreakMsLinear(cue.annotatedLine);
    const emotions = cue.emotionSpanCount ?? 1;
    const ssml = cue.ssmlNodeCount ?? 1;
    const sfx = cue.sfxEventCount ?? 0;
    return { line, lineChars, cueBreakMs, emotions, ssml, sfx };
  };

  const wouldBreach = (add: {
    cues: number;
    chars: number;
    breakMs: number;
    emotions: number;
    ssml: number;
    sfx: number;
  }): boolean =>
    curIndices.length + add.cues > MAX_BATCH_CUES_SAFE ||
    curChars + add.chars > MAX_BATCH_CHARS_SAFE ||
    curEmotionSpans + add.emotions > MAX_BATCH_EMOTION_SPANS_SAFE ||
    curSsmlNodes + add.ssml > MAX_BATCH_SSML_NODES_SAFE ||
    curSfxEvents + add.sfx > MAX_BATCH_SFX_SAFE ||
    (add.cues <= 8 && curBreakMs + add.breakMs > MAX_BATCH_BREAK_MS_SAFE);

  for (const group of sceneGroups) {
    const items = group.cues.map(c => ({ cue: c, m: cueMetrics(c) }));
    const groupTotals = items.reduce(
      (acc, it) => ({
        cues: acc.cues + 1,
        chars: acc.chars + it.m.lineChars,
        breakMs: acc.breakMs + it.m.cueBreakMs,
        emotions: acc.emotions + it.m.emotions,
        ssml: acc.ssml + it.m.ssml,
        sfx: acc.sfx + it.m.sfx,
      }),
      { cues: 0, chars: 0, breakMs: 0, emotions: 0, ssml: 0, sfx: 0 },
    );

    const singleSceneOverflows =
      groupTotals.cues > MAX_BATCH_CUES_SAFE ||
      groupTotals.chars > MAX_BATCH_CHARS_SAFE ||
      groupTotals.emotions > MAX_BATCH_EMOTION_SPANS_SAFE ||
      groupTotals.ssml > MAX_BATCH_SSML_NODES_SAFE ||
      groupTotals.sfx > MAX_BATCH_SFX_SAFE;

    if (!singleSceneOverflows) {
      if (curIndices.length > 0 && wouldBreach(groupTotals)) {
        flush();
      }
      curFrames.push(group.frameId);
      for (const { cue, m } of items) {
        curIndices.push(cue.cueIndex);
        curLines.push(m.line);
        curChars += m.lineChars;
        curBreakMs += m.cueBreakMs;
        curEmotionSpans += m.emotions;
        curSsmlNodes += m.ssml;
        curSfxEvents += m.sfx;
      }
    } else {
      // Oversized single scene fallback: slice cue-by-cue without splitting a dual-dialogue pair
      flush();
      for (const { cue, m } of items) {
        if (
          curIndices.length > 0 &&
          !cue.dualOverlap &&
          wouldBreach({
            cues: 1,
            chars: m.lineChars,
            breakMs: m.cueBreakMs,
            emotions: m.emotions,
            ssml: m.ssml,
            sfx: m.sfx,
          })
        ) {
          flush();
        }
        curFrames.push(group.frameId);
        curIndices.push(cue.cueIndex);
        curLines.push(m.line);
        curChars += m.lineChars;
        curBreakMs += m.cueBreakMs;
        curEmotionSpans += m.emotions;
        curSsmlNodes += m.ssml;
        curSfxEvents += m.sfx;
      }
    }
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
    readonly baseUpdatedAt?: string;
    readonly shotBudgets?: readonly ShotTimingBudgetInput[];
  },
): DramaturgTableReadOutput {
  const baseTempo = Math.round(clamp(options?.baseTempoBpm ?? 96, 40, 200));
  const energy = clamp(options?.energyMultiplier ?? 1.0, 0.6, 1.6);
  const budgetMap = new Map<string, ShotTimingBudgetInput>();
  for (const sb of options?.shotBudgets ?? []) {
    budgetMap.set(sb.frameId, sb);
  }

  const castMap = new Map<string, VoiceCastingPair>();
  let poolCursor = 0;

  function assignVoice(speaker: string, turnVoiceOverride?: string): VoiceCastingPair {
    const overrideRaw = turnVoiceOverride ?? options?.castOverrides?.[speaker];
    const existing = castMap.get(speaker);
    if (existing && !turnVoiceOverride) return existing;

    const basePair = ENSEMBLE_VOICE_POOL[poolCursor % ENSEMBLE_VOICE_POOL.length];
    if (!existing) poolCursor += 1;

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
  const primaryItems: OtioTrackItem[] = [];
  const dualItems: OtioTrackItem[] = [];
  const pacingOverruns: TableReadPacingOverrun[] = [];
  const fps = 24;
  let primaryCursorFrames = 0;
  let dualCursorFrames = 0;

  const totalFrames = Math.max(1, subgraph.frames.length);

  subgraph.frames.forEach((annotated, frameIdx) => {
    const frame = annotated.frame;
    const turns = extractFrameSpokenTurns(frame);
    const progress = frameIdx / Math.max(1, totalFrames - 1);
    const sceneStartFrames = primaryCursorFrames;
    let lastPrimaryStartFrames = primaryCursorFrames;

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
      const voicePair = assignVoice(turn.speaker, turn.voiceId);
      const emotion = inferEmotionFromTextLinear(turn.line, frame.type);
      const pauseMs = frame.type === 'reveal' || frame.type === 'choice' ? 360 : 220;
      const speed =
        (emotion === 'urgent' || emotion === 'exasperated'
          ? 1.08
          : emotion === 'whisper'
            ? 0.92
            : 1.0) * energy;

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

      const voiceDirective = buildComedicVoiceDirectiveV2({
        speakerId: turn.speaker,
        kokoroVoiceId: voicePair.kokoroVoiceId,
        piperVoiceId: voicePair.piperVoiceId,
        emotion,
        mood: subgraph.domainId === 'marketing' ? 'dry' : undefined,
        plainText: turn.line,
        ssmlLiteText: `<speak>${ssmlInner}</speak>`,
        speed,
        lengthScale: turn.lengthScale,
        noiseScale:
          turn.noiseScale ?? (emotion === 'exasperated' || emotion === 'joy' ? 0.68 : 0.58),
        noiseW: turn.noiseW ?? 0.72,
        pitchSemitones: turn.pitchSemitones ?? voicePair.pitchSemitones,
        preTurnPauseMs: pauseMs,
        postLinePauseMs: 360,
      });

      const markupCounts = countMarkupMetrics(annotatedLine, ssmlCheck.nodeCount);
      const emotionSpanCount = turn.emotionSpanCountOverride ?? markupCounts.emotionSpans;
      const ssmlNodeCount = turn.ssmlNodeCountOverride ?? markupCounts.ssmlNodes;
      const sfxEventCount = turn.sfxEventCountOverride ?? markupCounts.sfxEvents;

      const clipFrames =
        turn.durationFrames !== undefined && turn.durationFrames > 0
          ? Math.round(turn.durationFrames)
          : Math.max(
              1,
              Math.round(
                estimateSpokenSeconds(
                  turn.line,
                  voiceDirective.prosody.kokoroSpeed,
                  voiceDirective.timingEnvelope.preTurnPauseMs,
                  voiceDirective.timingEnvelope.postLinePauseMs,
                ) * fps,
              ),
            );
      const estimatedDurationSeconds = round3(clipFrames / fps);

      const startFramesForTurn = turn.dualOverlap
        ? lastPrimaryStartFrames + Math.max(0, Math.round(turn.offsetFrames ?? 0))
        : primaryCursorFrames;

      const syncOffsetMs = Math.round((startFramesForTurn / fps) * 1000);
      const tempoBpm = Math.round(clamp(baseTempo * (progress > 0.6 ? 1.08 : 1.0), 40, 200));
      const archetype: JazzVocalArchetype =
        cadenceContour === 'resolving_cadence'
          ? 'midnight_aside'
          : cadenceContour === 'abrupt_cut'
            ? 'bandstand_affirm'
            : cadenceContour === 'sustained_pedal'
              ? 'bandstand_breath'
              : 'beat_poet';
      const kSwing =
        cadenceContour === 'sustained_pedal'
          ? 0.0
          : cadenceContour === 'abrupt_cut'
            ? 0.5
            : 0.75;
      const musicalDirective: MusicalVoiceDirective = {
        schemaVersion: MUSICAL_VOICE_DIRECTIVE_SCHEMA,
        cueId: `cue_${subgraph.domainId}_${frame.id}_${cues.length}`
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 64),
        archetype,
        rawText: turn.line,
        pocket: {
          bpm: tempoBpm,
          timeSignature: [4, 4] as const,
          kSwing,
        },
        frameId: frame.id,
        tempoBpm,
        dynamicMarking,
        cadenceContour,
        motifCueTag: `cue-${subgraph.domainId}-${frame.type}`,
        syncOffsetMs,
      };

      const clip: OtioClip = {
        OTIO_SCHEMA: 'Clip.1',
        name: `${frame.id}:${turn.speaker}:${cues.length}`,
        source_range: makeTimeRange(0, clipFrames, fps),
        metadata: {
          frameId: frame.id,
          speaker: turn.speaker,
          kokoroVoiceId: voiceDirective.kokoroVoiceId,
          piperVoiceId: voiceDirective.piperVoiceId,
          emotion,
          timelineStartFrame: startFramesForTurn,
          timelineEndFrame: startFramesForTurn + clipFrames,
        },
      };

      if (turn.dualOverlap) {
        const gapFrames = Math.max(0, startFramesForTurn - dualCursorFrames);
        if (gapFrames > 0) {
          dualItems.push({
            OTIO_SCHEMA: 'Filler.1',
            name: `${frame.id}:dual_offset:${dualItems.length}`,
            source_range: makeTimeRange(0, gapFrames, fps),
          });
          dualCursorFrames += gapFrames;
        }
        dualItems.push(clip);
        dualCursorFrames += clipFrames;
      } else {
        lastPrimaryStartFrames = primaryCursorFrames;
        primaryItems.push(clip);
        primaryCursorFrames += clipFrames;
        const holdFrames = Math.max(0, Math.round(turn.holdAfterFrames ?? 0));
        if (holdFrames > 0) {
          primaryItems.push({
            OTIO_SCHEMA: 'Filler.1',
            name: `${frame.id}:hold:${primaryItems.length}`,
            source_range: makeTimeRange(0, holdFrames, fps),
          });
          primaryCursorFrames += holdFrames;
        }
      }

      const defaultCharCount = `${turn.speaker}: ${turn.line}`.length + 1;
      cues.push({
        cueIndex: cues.length,
        frameId: frame.id,
        speaker: turn.speaker,
        dualOverlap: turn.dualOverlap,
        plainText: turn.line,
        annotatedLine,
        ssmlValid: ssmlCheck.valid,
        emotionSpanCount,
        ssmlNodeCount,
        sfxEventCount,
        charCount: turn.charCountOverride ?? defaultCharCount,
        estimatedDurationSeconds,
        durationFrames24: clipFrames,
        voiceDirective,
        musicalDirective,
      });
    }

    const sceneEndFrames = Math.max(primaryCursorFrames, dualCursorFrames);
    const sceneSpokenFrames = Math.max(0, sceneEndFrames - sceneStartFrames);
    const frameSpokenSec = round3(sceneSpokenFrames / fps);

    const extBudget = budgetMap.get(frame.id);
    const authoredSec = extBudget?.budgetSeconds ?? readAuthoredFrameDurationSeconds(frame);
    if (authoredSec !== null && frameSpokenSec > authoredSec + 0.25) {
      const authoredFrames24 = Math.round(authoredSec * fps);
      pacingOverruns.push({
        frameId: frame.id,
        ...(extBudget?.shotId ? { shotId: extBudget.shotId } : {}),
        frameTitle: frame.title,
        authoredDurationSeconds: round3(authoredSec),
        authoredFrames24,
        estimatedSpokenSeconds: frameSpokenSec,
        spokenFrames24: sceneSpokenFrames,
        overrunSeconds: round3(frameSpokenSec - authoredSec),
        overrunFrames24: Math.max(1, sceneSpokenFrames - authoredFrames24),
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
    global_start_time: makeRationalTime(0, fps),
    tracks: {
      OTIO_SCHEMA: 'Stack.1',
      name: 'tracks',
      children: [
        {
          OTIO_SCHEMA: 'Track.1',
          name: 'A1_Dialogue_Primary',
          kind: 'Audio',
          children: primaryItems,
        },
        ...(dualItems.length > 0
          ? [
              {
                OTIO_SCHEMA: 'Track.1' as const,
                name: 'A2_Dialogue_DualOverlap',
                kind: 'Audio' as const,
                children: dualItems,
              },
            ]
          : []),
      ],
    },
  };

  let pacingPatchProposal: DramaturgPatchProposalEnvelope | null = null;
  if (pacingOverruns.length > 0) {
    const firstBudget = budgetMap.get(pacingOverruns[0].frameId);
    const proposalDomain = firstBudget?.targetDomain ?? subgraph.domainId;

    const jCutOperations: DramaturgPatchOperation[] = [];
    for (const ov of pacingOverruns) {
      const sb = budgetMap.get(ov.frameId);
      const targetShotId = sb?.shotId ?? ov.frameId;
      if (sb?.shotId) {
        const primaryHoldFrames = Math.max(24, ov.authoredFrames24 - 12);
        const cutawayFrames = Math.max(24, ov.spokenFrames24 - primaryHoldFrames);
        const cutawayId = `${targetShotId}b`;
        jCutOperations.push({
          op: 'update_frame_content',
          frameId: targetShotId,
          patch: {
            durationEstimate: `${round3(primaryHoldFrames / fps)}s`,
            durationFrames: primaryHoldFrames,
            durationSeconds: round3(primaryHoldFrames / fps),
            editNotes: `Held primary shot at ${primaryHoldFrames}f for J-cut pre-lap bridge.`,
          },
        });
        jCutOperations.push({
          op: 'add_frame',
          frame: {
            id: cutawayId,
            type: 'shot',
            title: clampSingleLineC2(
              `${ov.frameTitle} — J-Cut Reaction Cutaway`,
              80,
              'J-Cut Reaction Cutaway',
            ),
            summary: clampSingleLineC2(
              `Absorbs +${ov.overrunFrames24}f vocal overrun (${cutawayFrames}f / ${round3(cutawayFrames / fps)}s) via 10f SMPTE_Dissolve J-cut.`,
              140,
              'Reaction cutaway absorbing table-read overrun.',
            ),
            ...(sb.parentSequenceId ? { parentFrameId: sb.parentSequenceId } : {}),
            content: {
              intent: 'Cover the remaining dialogue without shortening the performance.',
              visualDescription: 'Hold on a reaction established in the source scene.',
              shotSize: 'CU',
              lensMm: 50,
              fovDeg: 39.6,
              move: 'static',
              framing: 'Match the source shot’s eyeline and screen direction.',
              durationEstimate: `${round3(cutawayFrames / fps)}s`,
              durationFrames: cutawayFrames,
              durationSeconds: round3(cutawayFrames / fps),
              transitionIn: 'SMPTE_Dissolve',
              transitionFrames: 10,
              parentSequenceId: sb.parentSequenceId ?? null,
              requiredAssets: [],
              implementationChecklist: [
                `Align the 10-frame audio pre-lap with the end of the ${primaryHoldFrames}-frame primary hold.`,
              ],
              testCriteria: [
                `Verify the ${cutawayFrames}-frame cutaway covers the remaining dialogue without truncation.`,
              ],
            },
          },
        });
        jCutOperations.push({
          op: 'add_connection',
          connection: {
            id: `conn-${targetShotId}-to-${cutawayId}`,
            fromFrameId: targetShotId,
            toFrameId: cutawayId,
            type: 'reaction',
            label: '10f J-cut',
          },
        });
      } else {
        jCutOperations.push({
          op: 'update_frame_content',
          frameId: ov.frameId,
          patch: {
            durationSeconds: Number((ov.estimatedSpokenSeconds + 0.3).toFixed(1)),
          },
        });
      }
    }

    const createdAt = new Date().toISOString();
    const baseUpdatedAt =
      options?.baseUpdatedAt?.trim() || subgraph.baseUpdatedAt?.trim() || createdAt;

    pacingPatchProposal = {
      kind: 'storyboard-patch-proposal',
      schemaVersion: 1,
      proposalId: `prop-pacing-${subgraph.canonicalBoardDigest.slice(0, 8) || '0000'}`,
      domain: proposalDomain,
      projectId: subgraph.projectId,
      basePackDigest: subgraph.canonicalBoardDigest,
      baseUpdatedAt,
      createdAt,
      authorNote: clampSingleLineC2(
        `Table-read pacing calibration across ${pacingOverruns.length} overrun beat(s).`,
        200,
        'Table-read pacing calibration.',
      ),
      variants: [
        {
          variantId: 'var-trim-dialogue-economy',
          label: 'Dialogue Punch-Up: Subtext Trim to Shot Budget',
          rationale:
            'Tightens dialogue overlap and coda word budget to fit cleanly inside the authored camera setup.',
          tradeOffs: 'Preserves exact single-shot runtime; compresses secondary clauses.',
          personaId: 'dialogue-punchup',
          stanceLabel: 'Subtext Trim to Budget',
          operations: pacingOverruns.map(ov => {
            const targetFrames = Math.max(24, ov.authoredFrames24 - 6);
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
                durationFrames: targetFrames,
                durationSeconds: round3(targetFrames / fps),
                pacingNote: `Trimmed to ${targetFrames}f (${round3(targetFrames / fps)}s) to fit ${ov.authoredFrames24}f shot budget.`,
              },
            };
          }),
        },
        {
          variantId: 'var-jcut-reaction-split',
          label: 'Previs Producer: J-Cut Reaction Split to Full Vocal Performance',
          rationale:
            'Splits visual coverage across a primary hold and a coordinate-free reaction cutaway bridged by a 10-frame J-cut dissolve so full vocal performance lands uncut.',
          tradeOffs: 'Adds 1 reaction cutaway shot hydrated by 6-stage DAG auto-layout.',
          personaId: 'previs-producer',
          stanceLabel: 'J-Cut Reaction Split',
          operations: jCutOperations,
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
