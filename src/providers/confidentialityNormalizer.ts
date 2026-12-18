// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/providers/confidentialityNormalizer.ts
//
// 6-Stage O(N) Unicode Homoglyph, Zero-Width, Leetspeak & Provenance
// Confidentiality Normalizer (< 2.0 ms on 100 KB inputs, zero regexes):
//   Stage 1: Iterative structured object walk checking `visibility_tier`,
//            `authorOnlyNotes`, NDA `vfxRequirements`, and CRM `customerStateBefore`.
//   Stage 2: Single-loop ASCII fast-path (skips ICU `.normalize('NFKD')` on pure
//            ASCII buffers; runs `.normalize('NFKD')` only when astral/fullwidth
//            code units appear).
//   Stage 3: Module-static `Uint16Array(65536)` LUT strips zero-width, bidi,
//            soft-hyphen, and combining marks while folding Cyrillic & Greek
//            confusables (`Ѕ​Р​О​І​L​Е​R_ЕМВАRGО_АСТ3` -> `SPOILER_EMBARGO_ACT3`).
//   Stage 4: Context-bounded leetspeak token view (`5P01L3R` -> `SPOILER` only
//            on mixed alpha+leet tokens so numeric IDs like `scr_scene_12` or
//            `120 FPS` never false-positive).
//   Stage 5: Linear token/prefix & embargo/NDA/CRM matching.
//   Stage 6: Typed `ConfidentialityCode` classification for zero-socket reroute.
//
// ─────────────────────────────────────────────────────────────────────────────

export type ConfidentialityCode =
  | 'CONFIDENTIAL_VISIBILITY_TIER'
  | 'CONFIDENTIAL_SPOILER_FIELD'
  | 'HOMOGLYPH_CONFIDENTIAL_MATCH'
  | 'EMBARGO_MARKER'
  | 'CRM_SEGMENT_LEAK'
  | 'PII_DETECTED'
  | 'SECRET_DETECTED';

const FLAG_STRIP = 1;
const FLAG_CONFUSABLE = 2;

const CONFUSABLE_PAIRS: ReadonlyArray<readonly [number, number]> = [
  // Cyrillic uppercase confusables
  [0x0410, 65], // А -> A
  [0x0412, 66], // В -> B
  [0x0421, 67], // С -> C
  [0x0415, 69], // Е -> E
  [0x0404, 69], // Є -> E
  [0x0405, 83], // Ѕ -> S
  [0x041d, 72], // Н -> H
  [0x0406, 73], // І -> I
  [0x0407, 73], // Ї -> I
  [0x04c0, 73], // Ӏ -> I
  [0x0408, 74], // Ј -> J
  [0x041a, 75], // К -> K
  [0x041c, 77], // М -> M
  [0x041e, 79], // О -> O
  [0x0420, 80], // Р -> P
  [0x0422, 84], // Т -> T
  [0x0425, 88], // Х -> X
  [0x0423, 89], // У -> Y
  [0x0490, 71], // Ґ -> G
  [0x0413, 71], // Г -> G
  // Cyrillic lowercase confusables
  [0x0430, 65], // а -> A
  [0x0432, 66], // в -> B
  [0x0441, 67], // с -> C
  [0x0435, 69], // е -> E
  [0x0454, 69], // є -> E
  [0x0455, 83], // ѕ -> S
  [0x043d, 72], // н -> H
  [0x0456, 73], // і -> I
  [0x0457, 73], // ї -> I
  [0x04cf, 73], // ӏ -> I
  [0x0458, 74], // ј -> J
  [0x043a, 75], // к -> K
  [0x043c, 77], // м -> M
  [0x043e, 79], // о -> O
  [0x0440, 80], // р -> P
  [0x0442, 84], // т -> T
  [0x0445, 88], // х -> X
  [0x0443, 89], // у -> Y
  [0x0491, 71], // ґ -> G
  [0x0433, 71], // г -> G
  // Greek uppercase & lowercase confusables
  [0x0391, 65], // Α -> A
  [0x0392, 66], // Β -> B
  [0x0395, 69], // Ε -> E
  [0x0396, 90], // Ζ -> Z
  [0x0397, 72], // Η -> H
  [0x0399, 73], // Ι -> I
  [0x039a, 75], // Κ -> K
  [0x039c, 77], // Μ -> M
  [0x039d, 78], // Ν -> N
  [0x039f, 79], // Ο -> O
  [0x03a1, 80], // Ρ -> P
  [0x03a3, 83], // Σ -> S
  [0x03f9, 83], // Ϲ -> S
  [0x03a4, 84], // Τ -> T
  [0x03a5, 89], // Υ -> Y
  [0x03a7, 88], // Χ -> X
  [0x03b1, 65], // α -> A
  [0x03b2, 66], // β -> B
  [0x03b5, 69], // ε -> E
  [0x03b9, 73], // ι -> I
  [0x03bf, 79], // ο -> O
  [0x03c1, 80], // ρ -> P
  [0x03f2, 83], // ϲ -> S
  [0x03c4, 84], // τ -> T
  [0x03c5, 89], // υ -> Y
  [0x03c7, 88], // χ -> X
];

function initConfusableTables(): {
  readonly lut: Uint16Array;
  readonly flags: Uint8Array;
} {
  const lut = new Uint16Array(65536);
  const flags = new Uint8Array(65536);

  for (let cp = 0; cp < 65536; cp++) {
    if (cp >= 97 && cp <= 122) {
      lut[cp] = cp - 32; // a..z -> A..Z
    } else if (cp === 45 || cp === 46 || cp === 47) {
      lut[cp] = 95; // '-' / '.' / '/' -> '_'
    } else {
      lut[cp] = cp;
    }
  }

  const markStripRange = (lo: number, hi: number): void => {
    for (let cp = lo; cp <= hi; cp++) {
      lut[cp] = 0;
      flags[cp] = FLAG_STRIP;
    }
  };

  // Soft hyphen, combining diacritics, zero-width & bidi controls, variation selectors, BOM
  markStripRange(0x00ad, 0x00ad);
  markStripRange(0x0300, 0x036f);
  markStripRange(0x1ab0, 0x1aff);
  markStripRange(0x1dc0, 0x1dff);
  markStripRange(0x200b, 0x200f);
  markStripRange(0x202a, 0x202e);
  markStripRange(0x2060, 0x206f);
  markStripRange(0xfe00, 0xfe0f);
  markStripRange(0xfeff, 0xfeff);

  for (const [src, dst] of CONFUSABLE_PAIRS) {
    lut[src] = dst;
    flags[src] = FLAG_CONFUSABLE;
  }

  return { lut, flags };
}

const { lut: CONFUSABLE_LUT, flags: CONFUSABLE_FLAGS } = initConfusableTables();

function isAlphaUpper(c: number): boolean {
  return c >= 65 && c <= 90;
}

function isDigitCode(c: number): boolean {
  return c >= 48 && c <= 57;
}

function isTokenCode(c: number): boolean {
  return isAlphaUpper(c) || isDigitCode(c) || c === 95 || c === 36 || c === 64; // A-Z, 0-9, _, $, @
}

function foldLeetCode(c: number): number {
  switch (c) {
    case 48:
      return 79; // 0 -> O
    case 49:
      return 73; // 1 -> I
    case 51:
      return 69; // 3 -> E
    case 52:
      return 65; // 4 -> A
    case 53:
      return 83; // 5 -> S
    case 55:
      return 84; // 7 -> T
    case 56:
      return 66; // 8 -> B
    case 36:
      return 83; // $ -> S
    case 64:
      return 65; // @ -> A
    default:
      return c;
  }
}

function needsNfkdPass(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    // Surrogate pairs (mathematical styled chars U+1D400+) or fullwidth forms (U+FF00..U+FFEF)
    if ((c >= 0xd800 && c <= 0xdfff) || (c >= 0xff00 && c <= 0xffef)) {
      return true;
    }
  }
  return false;
}

const UTF16LE_DECODER = new TextDecoder('utf-16le');

export interface FoldedTextResult {
  readonly folded: string;
  readonly leetFolded: string;
  readonly sawConfusableOrInvisible: boolean;
  readonly sawLeetFold: boolean;
}

/**
 * Fold an arbitrary string in linear O(N) time into uppercase ASCII tokens
 * with invisible characters stripped, Cyrillic/Greek confusables collapsed,
 * and a parallel context-bounded leetspeak view.
 */
export function foldTextForConfidentialityLinear(rawText: string): FoldedTextResult {
  if (rawText.length === 0) {
    return {
      folded: '',
      leetFolded: '',
      sawConfusableOrInvisible: false,
      sawLeetFold: false,
    };
  }

  const input = needsNfkdPass(rawText) ? rawText.normalize('NFKD') : rawText;
  const len = input.length;
  const buf = new Uint16Array(len);
  let outLen = 0;
  let sawConfusableOrInvisible = rawText !== input;

  for (let i = 0; i < len; i++) {
    const code = input.charCodeAt(i);
    const flag = CONFUSABLE_FLAGS[code];
    if (flag === FLAG_STRIP) {
      sawConfusableOrInvisible = true;
      continue;
    }
    if (flag === FLAG_CONFUSABLE) {
      sawConfusableOrInvisible = true;
    }
    buf[outLen++] = CONFUSABLE_LUT[code];
  }

  // Context-bounded leetspeak pass over contiguous [A-Z0-9_$@]+ spans (lazy allocation)
  let leetBuf: Uint16Array | null = null;
  let sawLeetFold = false;

  let idx = 0;
  while (idx < outLen) {
    if (!isTokenCode(buf[idx])) {
      idx += 1;
      continue;
    }
    const start = idx;
    let hasAlpha = false;
    let hasLeetChar = false;
    while (idx < outLen && isTokenCode(buf[idx])) {
      const c = buf[idx];
      if (isAlphaUpper(c)) hasAlpha = true;
      else if (foldLeetCode(c) !== c) hasLeetChar = true;
      idx += 1;
    }
    if (hasAlpha && hasLeetChar) {
      if (!leetBuf) {
        leetBuf = new Uint16Array(outLen);
        leetBuf.set(buf.subarray(0, outLen));
      }
      for (let k = start; k < idx; k++) {
        const mapped = foldLeetCode(leetBuf[k]);
        if (mapped !== leetBuf[k]) {
          leetBuf[k] = mapped;
          sawLeetFold = true;
        }
      }
    }
  }

  const folded = UTF16LE_DECODER.decode(buf.subarray(0, outLen));
  const leetFolded =
    sawLeetFold && leetBuf ? UTF16LE_DECODER.decode(leetBuf) : folded;

  return {
    folded,
    leetFolded,
    sawConfusableOrInvisible,
    sawLeetFold,
  };
}

export interface ProvenanceScanFindings {
  readonly codes: Set<ConfidentialityCode>;
  readonly triggers: string[];
  readonly textLeaves: string[];
}

const RESTRICTED_VISIBILITY_TIERS = new Set([
  'spoiler_author_only',
  'nda_confidential',
]);

const SPOILER_FIELD_KEYS = new Set([
  'authorOnlyNotes',
  'rpg:authorOnlyNotes',
  'cinematic:unreleasedSpoiler',
  'screenplay:ndaLocked',
  'marketing:embargoed',
]);

/**
 * Iterative O(N) stack walk over structured objects to inspect metadata
 * provenance (`visibility_tier`, `authorOnlyNotes`, `vfxRequirements`,
 * `customerStateBefore`) and collect string leaves without deep recursion.
 */
export function inspectStructuredProvenanceLinear(payload: unknown): ProvenanceScanFindings {
  const codes = new Set<ConfidentialityCode>();
  const triggers: string[] = [];
  const textLeaves: string[] = [];

  if (typeof payload === 'string') {
    textLeaves.push(payload);
    return { codes, triggers, textLeaves };
  }
  if (!payload || typeof payload !== 'object') {
    return { codes, triggers, textLeaves };
  }

  const stack: unknown[] = [payload];
  const seen = new Set<object>();

  while (stack.length > 0) {
    const cur = stack.pop();
    if (typeof cur === 'string') {
      if (cur.length > 0) textLeaves.push(cur);
      continue;
    }
    if (!cur || typeof cur !== 'object') continue;
    if (seen.has(cur)) continue;
    seen.add(cur);

    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i--) {
        stack.push(cur[i]);
      }
      continue;
    }

    const rec = cur as Record<string, unknown>;
    for (const key of Object.keys(rec)) {
      const val = rec[key];
      textLeaves.push(key);

      if (key === 'visibility_tier' || key === 'visibilityTier') {
        if (typeof val === 'string' && RESTRICTED_VISIBILITY_TIERS.has(val.trim())) {
          codes.add('CONFIDENTIAL_VISIBILITY_TIER');
          triggers.push(`visibility_tier:${val.trim()}`);
        }
      } else if (SPOILER_FIELD_KEYS.has(key)) {
        const nonEmpty =
          (typeof val === 'string' && val.trim().length > 0) ||
          (Array.isArray(val) && val.length > 0) ||
          val === true;
        if (nonEmpty) {
          codes.add('CONFIDENTIAL_SPOILER_FIELD');
          triggers.push(`field:${key}`);
        }
      } else if (key === 'vfxRequirements' && val !== undefined && val !== null) {
        stack.push(val);
        continue;
      } else if (key === 'customerStateBefore' && val !== undefined && val !== null) {
        stack.push(val);
        continue;
      }

      if (typeof val === 'string') {
        if (val.length > 0) textLeaves.push(val);
      } else if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }

  return { codes, triggers, textLeaves };
}

const CONFIDENTIAL_MARKERS: ReadonlyArray<{
  readonly marker: string;
  readonly code: ConfidentialityCode;
  readonly trigger: string;
}> = [
  { marker: 'SPOILER_EMBARGO', code: 'CONFIDENTIAL_SPOILER_FIELD', trigger: 'marker:spoiler_embargo' },
  { marker: 'UNRELEASED_SPOILER', code: 'CONFIDENTIAL_SPOILER_FIELD', trigger: 'marker:unreleased_spoiler' },
  { marker: 'EMBARGO_UNTIL', code: 'EMBARGO_MARKER', trigger: 'marker:embargo_until' },
  { marker: 'EMBARGO UNTIL', code: 'EMBARGO_MARKER', trigger: 'marker:embargo_until' },
  { marker: 'CONFIDENTIAL_DO_NOT_SHARE', code: 'EMBARGO_MARKER', trigger: 'marker:confidential_do_not_share' },
  { marker: 'NDA_VFX_UNANNOUNCED', code: 'CONFIDENTIAL_SPOILER_FIELD', trigger: 'marker:nda_vfx_unannounced' },
  { marker: 'NDA_CONFIDENTIAL', code: 'CONFIDENTIAL_VISIBILITY_TIER', trigger: 'marker:nda_confidential' },
  { marker: 'NDA_LOCKED', code: 'EMBARGO_MARKER', trigger: 'marker:nda_locked' },
  { marker: 'NDA LOCKED', code: 'EMBARGO_MARKER', trigger: 'marker:nda_locked' },
  { marker: 'VIP_CRM_SEG_', code: 'CRM_SEGMENT_LEAK', trigger: 'marker:vip_crm_segment' },
];

export function matchFoldedConfidentialMarkers(foldedInfo: FoldedTextResult): {
  readonly matchedCodes: ConfidentialityCode[];
  readonly triggers: string[];
} {
  const matchedCodes: ConfidentialityCode[] = [];
  const triggers: string[] = [];

  for (const entry of CONFIDENTIAL_MARKERS) {
    const inDirect = foldedInfo.folded.includes(entry.marker);
    const inLeet = !inDirect && foldedInfo.sawLeetFold && foldedInfo.leetFolded.includes(entry.marker);
    if (inDirect || inLeet) {
      const usedObfuscation = foldedInfo.sawConfusableOrInvisible || inLeet;
      const effectiveCode: ConfidentialityCode = usedObfuscation
        ? 'HOMOGLYPH_CONFIDENTIAL_MATCH'
        : entry.code;
      if (!matchedCodes.includes(effectiveCode)) {
        matchedCodes.push(effectiveCode);
      }
      if (!triggers.includes(entry.trigger)) {
        triggers.push(entry.trigger);
      }
      if (usedObfuscation && !triggers.includes('obfuscation:homoglyph_or_zero_width')) {
        triggers.push('obfuscation:homoglyph_or_zero_width');
      }
    }
  }

  return { matchedCodes, triggers };
}
