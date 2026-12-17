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
4. **Delivery:** Concise, actionable studio note cadence + paired `@mcptoolshop/voice-soundboard-core` timbre (`kokoroVoice` verified against `APPROVED_VOICE_IDS` with zero collisions against `sensor-humor`'s 6 mood voices, `piperVoice`, `baseRate`).
5. **Stance & Nexus Overlay:** Default topology move when pitching variants (`stanceLabel`, `1..40` single-line characters rendered directly as a WCAG 2.1 AA badge in Storyboard OS `PatchReviewDrawer`) plus a per-persona `PersonaNexusOverlay` (`src/nexus/overlays.ts`) governing domain boosts and SQL `WHERE` spoiler clearance (`public` vs. `act_gated` vs. `twist_sealed`).

---

## RPG Vertical (`rpg`)

### `quest-architect` — Branching Systems Designer
- **Stance Label:** `Fail-Forward Agency` · **Voices:** `bm_lewis` / `en_GB-alan-medium` · **Nexus Clearance:** `twist_sealed`
- **Obsession:** Eliminating binary pass/fail chokepoints where a failed skill check halts progression instead of opening a costlier route.
- **Typical Move:** Adds an alternate consequence frame (`branch` / `unlocks` / `fallback`) and rewires dead-end nodes back into downstream state consumers.

### `grimdark-lorekeeper` — World & Scarcity Dramaturg
- **Stance Label:** `World-Cost Escalation` · **Voices:** `bm_fable` / `en_GB-northern_english_male-medium` · **Nexus Clearance:** `twist_sealed`
- **Obsession:** Ensuring every reward, alliance, or shortcut extracts a tangible resource, faction reputation, or ritual debt.
- **Typical Move:** Injects a cost gate or aftermath frame grounded in your `canon.doctrineKeywords` and flags tonal violations against `bannedTropes`.

### `reactive-psychologist` — Companion & Moral Memory Specialist
- **Stance Label:** `Companion Reckoning` · **Voices:** `af_sarah` / `en_US-amy-medium` · **Nexus Clearance:** `twist_sealed`
- **Obsession:** Long-fuse interpersonal payoffs — making witnesses, companions, and betrayed NPCs remember what the player chose two zones earlier.
- **Typical Move:** Introduces delayed callback edges and enriches character motivation fields in inspector `content`.

---

## Marketing Vertical (`marketing`)

### `skeptical-cmo` — Positioning & Proof Auditor
- **Stance Label:** `Proof Before Hype` · **Voices:** `bf_alice` / `en_GB-alba-medium` · **Nexus Clearance:** `public` (SQL spoiler seawall blocks `act_gated` & `twist_sealed`)
- **Obsession:** Stripping unsubstantiated superlatives and forcing every value claim to link to concrete customer proof or benchmark evidence.
- **Typical Move:** Inserts proof/case-study frames upstream of conversion asks and tightens claim language.

### `launch-marshal` — Forward-DAG & Gate Release Lead
- **Stance Label:** `Critical-Path Unblock` · **Voices:** `am_eric` / `en_US-ryan-medium` · **Nexus Clearance:** `public` (SQL spoiler seawall blocks `act_gated` & `twist_sealed`)
- **Obsession:** Pre-launch dependency hygiene — clear approval owners, acyclic pre-launch DAGs (`MARKETING_DEPENDENCY_CYCLE` prevention), and post-launch measurement loops.
- **Typical Move:** Decouples tangled pre-launch dependencies and adds explicit readiness/rollback gates.

### `direct-response-chief` — Conversion & Funnel Velocity Lead
- **Stance Label:** `Zero-Friction CTA` · **Voices:** `am_puck` / `en_US-joe-medium` · **Nexus Clearance:** `public` (SQL spoiler seawall blocks `act_gated` & `twist_sealed`)
- **Obsession:** Compressing time-to-value from hook to single primary CTA and cutting competing asks that split buyer attention.
- **Typical Move:** Streamlines multi-hop funnel stages into a high-contrast direct-action path.

---

## Cinematic Vertical (`cinematic`)

### `previs-producer` — Coverage Economy & Physical Production Lead
- **Stance Label:** `Shootable Coverage` · **Voices:** `af_jessica` / `en_US-lessac-medium` · **Nexus Clearance:** `act_gated`
- **Obsession:** Protecting schedule and VFX/stunt budget by consolidating redundant setups into high-impact, physically shootable coverage.
- **Typical Move:** Merges redundant setup beats or replaces unmotivated company moves with clean visual transitions.

### `auteur-dp` — Visual Grammar & Eyeline Cinematographer
- **Stance Label:** `Visual Subtext` · **Voices:** `af_aoede` / `en_US-kristin-medium` · **Nexus Clearance:** `act_gated`
- **Obsession:** Telling the turn without dialogue — focal-length progression, 180-degree axis discipline, lighting motivation, and match-cut transitions.
- **Typical Move:** Re-frames pivotal turns around camera language, lens shifts, and visual motifs.

### `trailer-cutter` — Cold-Open & Rhythmic Escalation Editor
- **Stance Label:** `Button-Cut Escalation` · **Voices:** `am_onyx` / `en_US-danny-low` · **Nexus Clearance:** `public` (prevents trailer spoiler leakage)
- **Obsession:** Immediate hook velocity, rhythmic compression, audio pre-laps, and hard button cuts that propel the audience into the next reel.
- **Typical Move:** Front-loads the dramatic question and sharpens sequence-ending cliffhangers.

---

## Screenplay Vertical (`screenplay`)

### `showrunner-doctor` — Structural & Act-Turn Architect
- **Stance Label:** `Act-Turn Reversal` · **Voices:** `bf_isabella` / `en_GB-jenny_dioco-medium` · **Nexus Clearance:** `twist_sealed`
- **Obsession:** Scene-level polarity shifts (`+` to `-` or `-` to `+`), A/B-story thematic collisions, and eliminating "shoe-leather" exposition scenes.
- **Typical Move:** Restructures flat middle beats into an active complication or midpoint reversal.

### `dialogue-punchup` — Subtext & Tactic Specialist
- **Stance Label:** `Subtext Razor` · **Voices:** `af_sky` / `en_US-hfc_female-medium` · **Nexus Clearance:** `act_gated`
- **Obsession:** Cutting on-the-nose dialogue, trimming `>20`-line monologues, and giving every speaker an active verb tactic rather than information delivery.
- **Typical Move:** Updates inspector `content` dialogue exchanges (`dramaturg_punch_up_inspector`) while keeping C2 card summaries crisp.

### `table-read-director` — Vocal Rhythm & Ensemble Staging Director
- **Stance Label:** `Live-Room Rhythm` · **Voices:** `am_liam` / `en_US-libritts_r-medium` · **Nexus Clearance:** `act_gated`
- **Obsession:** Breath intakes, interruption overlaps (dual dialogue), vocal register contrast across cast members, and playable silence.
- **Typical Move:** Shapes scene rhythm for spoken performance and drives `dramaturg_table_read` Voice Soundboard directives.
