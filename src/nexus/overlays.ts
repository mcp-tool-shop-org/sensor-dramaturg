// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/overlays.ts ───────────────────
//
// Twelve `PersonaNexusOverlay` configurations (3 per Storyboard OS vertical):
//   - Pre-filters BOTH `forbiddenSources` AND `allowedVisibilityTiers` in SQL
//     `WHERE` before BM25 / vector ranking so unreleased RPG author notes,
//     internal screenplay drafts, and NDA VFX specs never leak into public
//     Marketing campaign or Trailer queries, nor distort RRF rank denominators.
//
// ─────────────────────────────────────────────────────────────────────────────

import { normalizePersonaId } from '../personas/profiles.js';
import type {
  ConfidentialTagKey,
  NexusDomain,
  NexusVisibilityTier,
  PersonaNexusOverlay,
} from './contracts.js';

function boosts(
  map: Partial<Record<NexusDomain, number>>,
): Readonly<Record<NexusDomain, number>> {
  return Object.freeze({
    rpg: map.rpg ?? 1.0,
    marketing: map.marketing ?? 1.0,
    cinematic: map.cinematic ?? 1.0,
    screenplay: map.screenplay ?? 1.0,
    'world-forge': map['world-forge'] ?? 1.0,
    canon: map.canon ?? 1.1,
  });
}

const MARKETING_SPOILER_SEAWALL: readonly ConfidentialTagKey[] = Object.freeze([
  'cinematic:unreleasedSpoiler',
  'rpg:authorOnlyNotes',
  'screenplay:ndaLocked',
]);

const TIERS_PUBLIC_ONLY: readonly NexusVisibilityTier[] = Object.freeze([
  'public_safe',
]);

const TIERS_TRAILER: readonly NexusVisibilityTier[] = Object.freeze([
  'public_safe',
  'internal_production',
]);

const TIERS_NARRATIVE: readonly NexusVisibilityTier[] = Object.freeze([
  'public_safe',
  'internal_production',
  'spoiler_author_only',
]);

const TIERS_FULL_PRODUCTION: readonly NexusVisibilityTier[] = Object.freeze([
  'public_safe',
  'internal_production',
  'spoiler_author_only',
  'nda_confidential',
]);

const RAW_OVERLAYS: readonly PersonaNexusOverlay[] = [
  // ── 1. RPG Personas ─────────────────────────────────────────────────────────
  {
    personaId: 'quest-architect',
    primaryDomain: 'rpg',
    domainBoosts: boosts({ rpg: 1.5, 'world-forge': 1.4, canon: 1.25 }),
    preferredPredicates: ['ANCHORS_BEAT_IN_ZONE', 'CONTINUITY_DEPENDS_ON', 'GOVERNED_BY_CANON_RULE'],
    forbiddenSources: ['marketing:embargoed'],
    allowedVisibilityTiers: TIERS_NARRATIVE,
  },
  {
    personaId: 'grimdark-lorekeeper',
    primaryDomain: 'rpg',
    domainBoosts: boosts({ rpg: 1.45, canon: 1.6, 'world-forge': 1.35 }),
    preferredPredicates: ['GOVERNED_BY_CANON_RULE', 'ANCHORS_BEAT_IN_ZONE', 'BINDS_SPEAKER_ENTITY'],
    forbiddenSources: ['marketing:embargoed'],
    allowedVisibilityTiers: TIERS_NARRATIVE,
  },
  {
    personaId: 'reactive-psychologist',
    primaryDomain: 'rpg',
    domainBoosts: boosts({ rpg: 1.45, screenplay: 1.3, canon: 1.2 }),
    preferredPredicates: ['BINDS_SPEAKER_ENTITY', 'CONTINUITY_DEPENDS_ON', 'ADAPTS_BEAT_TO_SHOT'],
    forbiddenSources: ['marketing:embargoed'],
    allowedVisibilityTiers: TIERS_NARRATIVE,
  },

  // ── 2. Marketing Personas (Strict `public_safe` Spoiler Seawall!) ───────────
  {
    personaId: 'skeptical-cmo',
    primaryDomain: 'marketing',
    domainBoosts: boosts({ marketing: 1.6, canon: 1.3, rpg: 0.9, cinematic: 0.95 }),
    preferredPredicates: ['BACKS_CLAIM_WITH_EVIDENCE', 'PROMOTES_BEAT_IN_TOUCHPOINT'],
    forbiddenSources: MARKETING_SPOILER_SEAWALL,
    allowedVisibilityTiers: TIERS_PUBLIC_ONLY,
  },
  {
    personaId: 'launch-marshal',
    primaryDomain: 'marketing',
    domainBoosts: boosts({ marketing: 1.55, cinematic: 1.15, rpg: 1.0 }),
    preferredPredicates: ['PROMOTES_BEAT_IN_TOUCHPOINT', 'CONTINUITY_DEPENDS_ON', 'BACKS_CLAIM_WITH_EVIDENCE'],
    forbiddenSources: MARKETING_SPOILER_SEAWALL,
    allowedVisibilityTiers: TIERS_PUBLIC_ONLY,
  },
  {
    personaId: 'direct-response-chief',
    primaryDomain: 'marketing',
    domainBoosts: boosts({ marketing: 1.65, cinematic: 1.1, rpg: 0.95 }),
    preferredPredicates: ['PROMOTES_BEAT_IN_TOUCHPOINT', 'BACKS_CLAIM_WITH_EVIDENCE'],
    forbiddenSources: MARKETING_SPOILER_SEAWALL,
    allowedVisibilityTiers: TIERS_PUBLIC_ONLY,
  },

  // ── 3. Cinematic Personas ───────────────────────────────────────────────────
  {
    personaId: 'previs-producer',
    primaryDomain: 'cinematic',
    domainBoosts: boosts({ cinematic: 1.55, 'world-forge': 1.3, screenplay: 1.25 }),
    preferredPredicates: ['ADAPTS_BEAT_TO_SHOT', 'ANCHORS_BEAT_IN_ZONE', 'CONTINUITY_DEPENDS_ON'],
    forbiddenSources: ['marketing:embargoed'],
    allowedVisibilityTiers: TIERS_FULL_PRODUCTION,
  },
  {
    personaId: 'auteur-dp',
    primaryDomain: 'cinematic',
    domainBoosts: boosts({ cinematic: 1.6, screenplay: 1.3, canon: 1.25 }),
    preferredPredicates: ['ADAPTS_BEAT_TO_SHOT', 'CONTINUITY_DEPENDS_ON', 'GOVERNED_BY_CANON_RULE'],
    forbiddenSources: ['marketing:embargoed'],
    allowedVisibilityTiers: TIERS_FULL_PRODUCTION,
  },
  {
    personaId: 'trailer-cutter',
    primaryDomain: 'cinematic',
    domainBoosts: boosts({ cinematic: 1.55, marketing: 1.3, screenplay: 1.15 }),
    preferredPredicates: ['ADAPTS_BEAT_TO_SHOT', 'PROMOTES_BEAT_IN_TOUCHPOINT'],
    forbiddenSources: ['rpg:authorOnlyNotes', 'screenplay:ndaLocked'],
    allowedVisibilityTiers: TIERS_TRAILER,
  },

  // ── 4. Screenplay Personas ──────────────────────────────────────────────────
  {
    personaId: 'showrunner-doctor',
    primaryDomain: 'screenplay',
    domainBoosts: boosts({ screenplay: 1.55, canon: 1.4, rpg: 1.2 }),
    preferredPredicates: ['CONTINUITY_DEPENDS_ON', 'GOVERNED_BY_CANON_RULE', 'ADAPTS_BEAT_TO_SHOT'],
    forbiddenSources: ['marketing:embargoed'],
    allowedVisibilityTiers: TIERS_FULL_PRODUCTION,
  },
  {
    personaId: 'dialogue-punchup',
    primaryDomain: 'screenplay',
    domainBoosts: boosts({ screenplay: 1.6, rpg: 1.25, cinematic: 1.15 }),
    preferredPredicates: ['BINDS_SPEAKER_ENTITY', 'ADAPTS_BEAT_TO_SHOT'],
    forbiddenSources: ['marketing:embargoed'],
    allowedVisibilityTiers: TIERS_NARRATIVE,
  },
  {
    personaId: 'table-read-director',
    primaryDomain: 'screenplay',
    domainBoosts: boosts({ screenplay: 1.55, cinematic: 1.35, rpg: 1.15 }),
    preferredPredicates: ['BINDS_SPEAKER_ENTITY', 'ADAPTS_BEAT_TO_SHOT', 'CONTINUITY_DEPENDS_ON'],
    forbiddenSources: ['marketing:embargoed'],
    allowedVisibilityTiers: TIERS_NARRATIVE,
  },
];

export const PERSONA_NEXUS_OVERLAYS: Readonly<Record<string, PersonaNexusOverlay>> = Object.freeze(
  Object.fromEntries(RAW_OVERLAYS.map(o => [o.personaId, Object.freeze(o)])),
);

export function getPersonaNexusOverlay(personaId?: string | null): PersonaNexusOverlay | null {
  if (!personaId) return null;
  return PERSONA_NEXUS_OVERLAYS[normalizePersonaId(personaId)] ?? null;
}
