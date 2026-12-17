// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/personas/schema.ts ──────────────────
//
// Five-layer Dramaturg Character Voice Profile contract (`dramaturg-voice/v1.0`):
//   1. Psyche   — worldview, structural rigor, risk appetite, empathy, self-edit filter
//   2. Theme    — core dramatic / operational tension, conceals, targets
//   3. Rhetoric — construction dimensions + weighted signature dramaturgical devices
//   4. Delivery — affect, tempo, pause, register, diction, prosody + TTS voice pairing
//   5. Stance   — vertical affinity, critique direction (up/inward/down), relationship
//
// Modeled directly on `@mcptoolshop/sensor-humor`'s 5-layer `CharacterVoiceProfile`.
//
// ─────────────────────────────────────────────────────────────────────────────

import { z } from 'zod';

export const DRAMATURG_VOICE_SCHEMA = 'dramaturg-voice/v1.0' as const;

export interface ContinuumDimension {
  readonly low: string;
  readonly high: string;
  readonly position: number;
  readonly note?: string;
}

export const ContinuumDimensionSchema = z
  .object({
    low: z.string().min(1),
    high: z.string().min(1),
    position: z.number().min(0).max(1),
    note: z.string().min(1).optional(),
  })
  .strict();

export const DimensionLayerSchema = z.record(z.string(), ContinuumDimensionSchema);

export const DramaturgDeviceSchema = z
  .object({
    name: z.string().min(1),
    weight: z.number().min(0).max(1),
    note: z.string().min(1).optional(),
  })
  .strict();

export const ThemeLayerSchema = z
  .object({
    intensity: z.number().min(0).max(1),
    conceals: z.string().min(1),
    targets: z.array(z.string().min(1)).min(1),
  })
  .strict();

export const RhetoricLayerSchema = z
  .object({
    dimensions: DimensionLayerSchema,
    devices: z.array(DramaturgDeviceSchema).min(1),
  })
  .strict();

export const StanceLayerSchema = z
  .object({
    subject: z.array(z.string().min(1)).min(1),
    direction: z
      .object({
        up: z.number().min(0).max(1),
        inward: z.number().min(0).max(1),
        down: z.number().min(0).max(1),
      })
      .strict(),
    relationship: z.string().min(1),
  })
  .strict();

export const PersonaVoiceCastingSchema = z
  .object({
    kokoroVoiceId: z.string().min(1),
    piperVoiceId: z.string().min(1),
    defaultEmotion: z.enum([
      'neutral',
      'joy',
      'sadness',
      'anger',
      'fear',
      'surprise',
      'disgust',
      'contempt',
    ]),
    defaultMood: z.enum(['dry', 'roast', 'chaotic', 'cheeky', 'cynic', 'zoomer']).optional(),
    baseSpeed: z.number().min(0.5).max(2.0),
    pitchSemitones: z.number().min(-6).max(6),
  })
  .strict();

export const DramaturgPersonaProfileSchema = z
  .object({
    schema: z.literal(DRAMATURG_VOICE_SCHEMA),
    /** C3-compliant kebab-case ID: `^[a-z0-9]+(?:-[a-z0-9]+)*$` */
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64),
    domain: z.enum(['rpg', 'marketing', 'cinematic', 'screenplay']),
    label: z.string().min(1).max(64),
    defaultStanceLabel: z.string().min(1).max(40),
    coreAttitude: z.string().min(1),
    layers: z
      .object({
        psyche: DimensionLayerSchema,
        theme: ThemeLayerSchema,
        rhetoric: RhetoricLayerSchema,
        delivery: DimensionLayerSchema,
        stance: StanceLayerSchema,
      })
      .strict(),
    voiceCasting: PersonaVoiceCastingSchema,
  })
  .strict();

export type DramaturgPersonaProfile = z.infer<typeof DramaturgPersonaProfileSchema>;
