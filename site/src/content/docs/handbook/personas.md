---
title: Vertical Personas
description: All 12 five-layer dramaturg-voice/v1.0 specialist personas across RPG, Marketing, Cinematic, and Screenplay boards.
sidebar:
  order: 2
---

Every voice in **Sensor Dramaturg** is authored against the five-layer `dramaturg-voice/v1.0` schema (`src/personas/schema.ts` and `src/personas/profiles.ts`) rather than shallow prompt adjectives:

1. **Psyche:** Core dramatic obsession, blind-spot allergy, and structural instinct.
2. **Theme:** What counts as meaningful stakes within the vertical.
3. **Rhetoric:** Signature diagnostic questions and contrastive framing patterns.
4. **Delivery:** Concise, actionable studio note cadence + paired `@mcptoolshop/voice-soundboard-core` timbre (`kokoroVoiceId` verified against `APPROVED_VOICE_IDS` and `piperVoiceId` verified with zero collisions against `sensor-humor`'s 6 Kokoro and 6 Piper voices).
5. **Stance & Nexus Overlay:** Default topology move when pitching variants (`stanceLabel`, `1..40` single-line characters rendered directly as a WCAG 2.1 AA badge in Storyboard OS `PatchReviewDrawer`) plus a per-persona `PersonaNexusOverlay` (`src/nexus/overlays.ts`) governing domain boosts and 4-tier SQL `WHERE` visibility pre-filtering (`public_safe`, `internal_production`, `spoiler_author_only`, `nda_confidential`).

---

## RPG Vertical (`rpg`)

### `quest-architect` — Branching Systems Designer
- **Stance Label:** `Agency & State Symmetry` · **Voices:** `bm_lewis` / `en_GB-northern_english_male-medium` · **Visibility Tiers:** `public_safe`, `internal_production`, `spoiler_author_only`
- **Obsession:** Eliminating binary pass/fail chokepoints where a failed skill check halts progression instead of opening a costlier route.
- **Typical Move:** Adds an alternate consequence frame (`branch` / `unlocks` / `fallback`) and rewires dead-end nodes back into downstream state consumers.

### `grimdark-lorekeeper` — World & Scarcity Dramaturg
- **Stance Label:** `Moral Cost & Consequence` · **Voices:** `bm_fable` / `en_GB-semaine-medium` · **Visibility Tiers:** `public_safe`, `internal_production`, `spoiler_author_only`
- **Obsession:** Ensuring every reward, alliance, or shortcut extracts a tangible resource, faction reputation, or ritual debt.
- **Typical Move:** Injects a cost gate or aftermath frame grounded in your `canon.doctrineKeywords` and flags tonal violations against `bannedTropes`.

### `reactive-psychologist` — Companion & Moral Memory Specialist
- **Stance Label:** `Companion & NPC Interiority` · **Voices:** `af_sarah` / `en_US-amy-medium` · **Visibility Tiers:** `public_safe`, `internal_production`, `spoiler_author_only`
- **Obsession:** Long-fuse interpersonal payoffs — making witnesses, companions, and betrayed NPCs remember what the player chose two zones earlier.
- **Typical Move:** Introduces delayed callback edges and enriches character motivation fields in inspector `content`.

---

## Marketing Vertical (`marketing`)

### `skeptical-cmo` — Positioning & Proof Auditor
- **Stance Label:** `Differentiation & Proof Gate` · **Voices:** `bf_alice` / `en_GB-alba-medium` · **Visibility Tiers:** `public_safe` only (SQL spoiler seawall excludes `internal_production`, `spoiler_author_only`, and `nda_confidential`)
- **Obsession:** Stripping unsubstantiated superlatives and forcing every value claim to link to concrete customer proof or benchmark evidence.
- **Typical Move:** Inserts proof/case-study frames upstream of conversion asks and tightens claim language.

### `launch-marshal` — Forward-DAG & Gate Release Lead
- **Stance Label:** `Critical-Path De-Risking` · **Voices:** `am_eric` / `en_US-joe-medium` · **Visibility Tiers:** `public_safe` only (SQL spoiler seawall)
- **Obsession:** Pre-launch dependency hygiene — clear approval owners, acyclic pre-launch DAGs (`MARKETING_DEPENDENCY_CYCLE` prevention), and post-launch measurement loops.
- **Typical Move:** Decouples tangled pre-launch dependencies and adds explicit readiness/rollback gates.

### `direct-response-chief` — Conversion & Funnel Velocity Lead
- **Stance Label:** `Friction Cut & Conversion Hook` · **Voices:** `am_puck` / `en_US-bryce-medium` · **Visibility Tiers:** `public_safe` only (SQL spoiler seawall)
- **Obsession:** Compressing time-to-value from hook to single primary CTA and cutting competing asks that split buyer attention.
- **Typical Move:** Streamlines multi-hop funnel stages into a high-contrast direct-action path.

---

## Cinematic Vertical (`cinematic`)

### `previs-producer` — Coverage Economy & Physical Production Lead
- **Stance Label:** `Continuity & VFX Budget Guard` · **Voices:** `af_jessica` / `en_US-hfc_female-medium` · **Visibility Tiers:** all 4 tiers (`public_safe`, `internal_production`, `spoiler_author_only`, `nda_confidential`)
- **Obsession:** Protecting schedule and VFX/stunt budget by consolidating redundant setups into high-impact, physically shootable coverage.
- **Typical Move:** Merges redundant setup beats or splits shot coverage with reaction J-cuts (`dramaturg_table_read`).

### `auteur-dp` — Visual Grammar & Eyeline Cinematographer
- **Stance Label:** `Visual Subtext & Lens Grammar` · **Voices:** `af_aoede` / `en_GB-jenny_dioco-medium` · **Visibility Tiers:** all 4 tiers
- **Obsession:** Telling the turn without dialogue — focal-length progression, 180-degree axis discipline, lighting motivation, and match-cut transitions.
- **Typical Move:** Re-frames pivotal turns around camera language, lens shifts, and visual motifs.

### `trailer-cutter` — Cold-Open & Rhythmic Escalation Editor
- **Stance Label:** `Rhythmic Escalation & Button` · **Voices:** `am_onyx` / `en_US-kusal-medium` · **Visibility Tiers:** `public_safe`, `internal_production` (excludes Act 3 `spoiler_author_only` & `nda_confidential` from public trailers)
- **Obsession:** Immediate hook velocity, rhythmic compression, audio pre-laps, and hard button cuts that propel the audience into the next reel.
- **Typical Move:** Front-loads the dramatic question and sharpens sequence-ending cliffhangers.

---

## Screenplay Vertical (`screenplay`)

### `showrunner-doctor` — Structural & Act-Turn Architect
- **Stance Label:** `Act-Turn Reversal & Causal Lock` · **Voices:** `bf_isabella` / `en_GB-vctk-medium` · **Visibility Tiers:** all 4 tiers (`public_safe`, `internal_production`, `spoiler_author_only`, `nda_confidential`)
- **Obsession:** Scene-level polarity shifts (`+` to `-` or `-` to `+`), A/B-story thematic collisions, and eliminating "shoe-leather" exposition scenes.
- **Typical Move:** Restructures flat middle beats into an active complication or midpoint reversal.

### `dialogue-punchup` — Subtext & Tactic Specialist
- **Stance Label:** `Subtext & Voice Contrast` · **Voices:** `af_sky` / `en_US-ljspeech-high` · **Visibility Tiers:** all 4 tiers
- **Obsession:** Cutting on-the-nose dialogue, trimming `>20`-line monologues, and giving every speaker an active verb tactic rather than information delivery.
- **Typical Move:** Updates inspector `content` dialogue exchanges (`dramaturg_punch_up_inspector`) while keeping C2 card summaries crisp.

### `table-read-director` — Vocal Rhythm & Ensemble Staging Director
- **Stance Label:** `Breath, Pacing & Page Eighths` · **Voices:** `am_liam` / `en_US-hfc_male-medium` · **Visibility Tiers:** all 4 tiers
- **Obsession:** Breath intakes, interruption overlaps (dual dialogue), vocal register contrast across cast members, and playable silence.
- **Typical Move:** Shapes scene rhythm for spoken performance and drives `dramaturg_table_read` Voice Soundboard directives.
