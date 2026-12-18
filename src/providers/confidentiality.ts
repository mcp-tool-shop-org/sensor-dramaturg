// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/providers/confidentiality.ts ────────
//
// Two-stage Confidentiality & Spoiler Protection Gate:
//   1. `scrubSubgraphForPersonas`: removes `forbiddenSources` keys from frame
//      `content` across *all* providers (local and cloud) so Marketing personas
//      never see author-only spoilers or NDA screenplay notes.
//   2. `checkOutboundConfidentiality`: O(N) linear single-pass scanner (zero
//      polynomial / backtracking regexes) executed before opening ANY `neon` or
//      `colab` request. Blocks cloud egress with `'confidentiality-blocked'`
//      whenever confidential tags, embargo markers, API secret prefixes, or PII
//      appear unless `SENSOR_DRAMATURG_ALLOW_CONFIDENTIAL_CLOUD=true`.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { InspectedSubgraphInput } from '../contracts/boundary.js';
import { CONFIDENTIAL_TAG_KEYS, type ConfidentialTagKey } from '../nexus/contracts.js';
import { getPersonaNexusOverlay } from '../nexus/overlays.js';
import {
  foldTextForConfidentialityLinear,
  inspectStructuredProvenanceLinear,
  matchFoldedConfidentialMarkers,
  type ConfidentialityCode,
} from './confidentialityNormalizer.js';

export type { ConfidentialityCode };

export interface ConfidentialityVerdict {
  readonly allowed: boolean;
  readonly triggers: readonly string[];
  readonly confidentialityCode?: ConfidentialityCode;
  readonly codes?: readonly ConfidentialityCode[];
  readonly elapsedMs?: number;
}

export function isConfidentialCloudOverrideEnabled(): boolean {
  return process.env.SENSOR_DRAMATURG_ALLOW_CONFIDENTIAL_CLOUD === 'true';
}

/** Strip persona-forbidden confidential fields from a subgraph copy across all providers. */
export function scrubSubgraphForPersonas(
  subgraph: InspectedSubgraphInput,
  personaIds: readonly string[],
): InspectedSubgraphInput {
  const forbidden = new Set<ConfidentialTagKey>();
  for (const pid of personaIds) {
    const overlay = getPersonaNexusOverlay(pid);
    if (overlay) {
      for (const src of overlay.forbiddenSources) {
        forbidden.add(src);
      }
    }
  }
  if (forbidden.size === 0) return subgraph;

  const forbiddenFieldKeys = new Set<string>();
  for (const fk of forbidden) {
    forbiddenFieldKeys.add(fk);
    for (const part of fk.split(':')) {
      forbiddenFieldKeys.add(part);
    }
  }

  return {
    ...subgraph,
    frames: subgraph.frames
      .filter(entry => {
        const content = (entry.frame.content ?? {}) as Record<string, unknown>;
        for (const key of forbidden) {
          if (content.confidentiality === key || content.sourceTag === key) {
            return false;
          }
        }
        return true;
      })
      .map(entry => {
        if (!entry.frame.content) return entry;
        const cleanedContent: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(entry.frame.content)) {
          if (forbiddenFieldKeys.has(k)) continue;
          cleanedContent[k] = v;
        }
        return {
          ...entry,
          frame: {
            ...entry.frame,
            content: cleanedContent,
          },
        };
      }),
  };
}

function isEmailChar(code: number): boolean {
  return (
    (code >= 97 && code <= 122) || // a-z
    (code >= 65 && code <= 90) || // A-Z
    (code >= 48 && code <= 57) || // 0-9
    code === 46 || // .
    code === 45 || // -
    code === 95 || // _
    code === 43 // +
  );
}

/** Linear O(N) email detector without regular expressions (SIMD `indexOf('@')` jump). */
export function containsEmailAddressLinear(text: string): boolean {
  const len = text.length;
  let i = text.indexOf('@', 1);
  while (i !== -1 && i < len - 3) {
    let left = i - 1;
    while (left >= 0 && isEmailChar(text.charCodeAt(left))) {
      left -= 1;
    }
    const localLen = i - 1 - left;
    if (localLen >= 1 && localLen <= 64) {
      let right = i + 1;
      let dotPos = -1;
      while (right < len && isEmailChar(text.charCodeAt(right))) {
        if (text.charCodeAt(right) === 46) dotPos = right;
        right += 1;
      }
      const domainLen = right - (i + 1);
      if (domainLen >= 4 && dotPos > i + 1 && right - 1 - dotPos >= 2) {
        return true;
      }
      i = text.indexOf('@', right);
    } else {
      i = text.indexOf('@', i + 1);
    }
  }
  return false;
}

function isTokenChar(code: number): boolean {
  return (
    (code >= 97 && code <= 122) ||
    (code >= 65 && code <= 90) ||
    (code >= 48 && code <= 57) ||
    code === 45 ||
    code === 95
  );
}

/** Linear O(N) API key prefix scanner (`AIza...`, `sk-...`, `ghp_...`, `github_pat_...`). */
export function containsSecretPrefixLinear(text: string): string | null {
  const prefixes: ReadonlyArray<{ prefix: string; minTail: number; label: string }> = [
    { prefix: 'AIza', minTail: 20, label: 'secret:google_api_key' },
    { prefix: 'sk-', minTail: 16, label: 'secret:sk_token' },
    { prefix: 'ghp_', minTail: 16, label: 'secret:github_pat' },
    { prefix: 'github_pat_', minTail: 16, label: 'secret:github_pat' },
  ];

  for (const item of prefixes) {
    let idx = text.indexOf(item.prefix);
    while (idx !== -1) {
      const prevOk = idx === 0 || !isTokenChar(text.charCodeAt(idx - 1));
      if (prevOk) {
        let cursor = idx + item.prefix.length;
        let tailLen = 0;
        while (cursor < text.length && isTokenChar(text.charCodeAt(cursor))) {
          tailLen += 1;
          cursor += 1;
        }
        if (tailLen >= item.minTail) {
          return item.label;
        }
      }
      idx = text.indexOf(item.prefix, idx + item.prefix.length);
    }
  }
  return null;
}

/**
 * Inspect an outbound payload (string or structured object) in linear O(N) time
 * (6-stage zero-width/bidi strip, Cyrillic/Greek confusable LUT fold, context-bounded
 * leetspeak token fold, metadata provenance walk, secret prefix scan, and PII check)
 * before sending any bytes to Google Gemini (`neon`) or Google Colab (`colab`).
 */
export function checkOutboundConfidentiality(payload: unknown): ConfidentialityVerdict {
  const t0 = performance.now();
  if (isConfidentialCloudOverrideEnabled()) {
    return {
      allowed: true,
      triggers: [],
      codes: [],
      elapsedMs: Number((performance.now() - t0).toFixed(3)),
    };
  }

  const prov = inspectStructuredProvenanceLinear(payload);
  const triggers: string[] = [...prov.triggers];
  const codeList: ConfidentialityCode[] = [...prov.codes];

  const addCode = (c: ConfidentialityCode): void => {
    if (!codeList.includes(c)) codeList.push(c);
  };
  const addTrigger = (t: string): void => {
    if (!triggers.includes(t)) triggers.push(t);
  };

  const combinedRaw = prov.textLeaves.join('\n');

  for (const tag of CONFIDENTIAL_TAG_KEYS) {
    if (combinedRaw.includes(tag)) {
      addTrigger(`tag:${tag}`);
      addCode('CONFIDENTIAL_SPOILER_FIELD');
    }
  }

  const folded = foldTextForConfidentialityLinear(combinedRaw);
  const markerHits = matchFoldedConfidentialMarkers(folded);
  for (const t of markerHits.triggers) {
    addTrigger(t);
  }
  for (const c of markerHits.matchedCodes) {
    addCode(c);
  }

  const secretHit = containsSecretPrefixLinear(combinedRaw);
  if (secretHit) {
    addTrigger(secretHit);
    addCode('SECRET_DETECTED');
  }

  if (containsEmailAddressLinear(combinedRaw)) {
    addTrigger('pii:email_address');
    addCode('PII_DETECTED');
  }

  // Prioritize HOMOGLYPH_CONFIDENTIAL_MATCH when obfuscation was detected on a marker
  const primaryCode: ConfidentialityCode | undefined = codeList.includes(
    'HOMOGLYPH_CONFIDENTIAL_MATCH',
  )
    ? 'HOMOGLYPH_CONFIDENTIAL_MATCH'
    : codeList[0];

  return {
    allowed: triggers.length === 0,
    triggers,
    ...(primaryCode ? { confidentialityCode: primaryCode } : {}),
    codes: codeList,
    elapsedMs: Number((performance.now() - t0).toFixed(3)),
  };
}
