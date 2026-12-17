// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/session.ts ──────────────────────────
//
// In-memory writers-room session state (`AUTONOMY` 0..3, active vertical,
// selected persona ensemble, optional canon doctrine bundle, and turn counter).
// Zero ambient disk writes by default (`openWorldHint: false`).
//
// ─────────────────────────────────────────────────────────────────────────────

import type { AutonomyLevel, DramaturgDomain } from './contracts/boundary.js';
import type { TasteCanonBundle } from './integrations/tasteEngine.js';
import {
  DRAMATURG_PERSONAS,
  getPersonaProfile,
  listPersonasForDomain,
  normalizePersonaId,
} from './personas/profiles.js';

export interface DramaturgSessionState {
  domainId: DramaturgDomain;
  personaIds: string[];
  autonomy: AutonomyLevel;
  canonBundle: TasteCanonBundle | null;
  forceLocalOnly: boolean;
  turnCount: number;
}

const DEFAULT_DOMAIN: DramaturgDomain = 'screenplay';

function createDefaultSession(): DramaturgSessionState {
  return {
    domainId: DEFAULT_DOMAIN,
    personaIds: listPersonasForDomain(DEFAULT_DOMAIN).map(p => p.id),
    autonomy: 2,
    canonBundle: null,
    forceLocalOnly: false,
    turnCount: 0,
  };
}

let activeSession: DramaturgSessionState = createDefaultSession();

export function getDramaturgSession(): Readonly<DramaturgSessionState> {
  return {
    ...activeSession,
    personaIds: [...activeSession.personaIds],
  };
}

export function resetDramaturgSession(): Readonly<DramaturgSessionState> {
  activeSession = createDefaultSession();
  return getDramaturgSession();
}

export interface UpdateDramaturgModeInput {
  readonly domainId?: DramaturgDomain;
  readonly personaIds?: readonly string[];
  readonly autonomy?: AutonomyLevel;
  readonly canonBundle?: TasteCanonBundle | null;
  readonly forceLocalOnly?: boolean;
}

export function updateDramaturgMode(input: UpdateDramaturgModeInput): Readonly<DramaturgSessionState> {
  const nextDomain = input.domainId ?? activeSession.domainId;

  let nextPersonas: string[];
  if (input.personaIds && input.personaIds.length > 0) {
    const resolved: string[] = [];
    for (const raw of input.personaIds) {
      const norm = normalizePersonaId(raw);
      if (!DRAMATURG_PERSONAS[norm]) {
        throw new Error(
          `Unknown personaId "${raw}". Valid personas: ${Object.keys(DRAMATURG_PERSONAS).join(', ')}`,
        );
      }
      if (!resolved.includes(norm)) resolved.push(norm);
    }
    nextPersonas = resolved.slice(0, 4);
  } else if (input.domainId && input.domainId !== activeSession.domainId) {
    nextPersonas = listPersonasForDomain(nextDomain).map(p => p.id);
  } else {
    nextPersonas = activeSession.personaIds;
  }

  const nextAutonomy: AutonomyLevel =
    input.autonomy !== undefined ? input.autonomy : activeSession.autonomy;

  activeSession = {
    domainId: nextDomain,
    personaIds: nextPersonas,
    autonomy: nextAutonomy,
    canonBundle:
      input.canonBundle !== undefined ? input.canonBundle : activeSession.canonBundle,
    forceLocalOnly:
      input.forceLocalOnly !== undefined ? input.forceLocalOnly : activeSession.forceLocalOnly,
    turnCount: activeSession.turnCount + 1,
  };

  return getDramaturgSession();
}

/**
 * Resolve active personas for a specific subgraph call: explicit override wins,
 * else session personas matching `domainId`, else the vertical's 3 default personas.
 */
export function resolveActivePersonas(
  domainId: DramaturgDomain,
  overrideIds?: readonly string[],
) {
  if (overrideIds && overrideIds.length > 0) {
    const matched = overrideIds
      .map(id => getPersonaProfile(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    if (matched.length > 0) return matched.slice(0, 4);
  }
  const sessionMatches = activeSession.personaIds
    .map(id => getPersonaProfile(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.domain === domainId);
  if (sessionMatches.length > 0) return sessionMatches;
  return [...listPersonasForDomain(domainId)];
}
