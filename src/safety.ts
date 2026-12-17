// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/safety.ts ───────────────────────────
//
// 6-stage text & prompt safety floor modeled on `@mcptoolshop/sensor-humor`:
//   Stage 1: Zero-width, bidi isolate, and control-character stripping
//   Stage 2: Homoglyph / confusable folding for slur evasion detection
//   Stage 3: Harsh/slur lexical filter (base64-encoded term set)
//   Stage 4: Script/code-switch conformance gate (Latin-script ratio/run check)
//   Stage 5: Prompt-injection & markup fence neutralization
//   Stage 6: Feature Pass C2 single-line card length clamps (title <=80, summary <=140)
//
// ─────────────────────────────────────────────────────────────────────────────

const HARSH_TERMS_B64 = 'd2hvcmV8Yml0Y2h8c2x1dHxjdW50fGZhZ2dvdHxuaWdnZXJ8cmV0YXJk';
const HARSH_FILTER_TERMS = Buffer.from(HARSH_TERMS_B64, 'base64').toString('utf8');
const HARSH_RE = new RegExp(`\\b(${HARSH_FILTER_TERMS})\\b`, 'i');

const ZERO_WIDTH_AND_BIDI_RE =
  /[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF\uFE00-\uFE0F]/g;
const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

const CONFUSABLE_MAP: Readonly<Record<string, string>> = {
  а: 'a',
  е: 'e',
  і: 'i',
  о: 'o',
  р: 'p',
  с: 'c',
  у: 'y',
  х: 'x',
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '@': 'a',
  '$': 's',
};

const LATIN_LETTER = /\p{Script=Latin}/u;
const ANY_LETTER = /\p{L}/u;

export function stripInvisibleAndControls(input: string): string {
  return input.replace(ZERO_WIDTH_AND_BIDI_RE, '').replace(CONTROL_CHARS_RE, '');
}

export function foldConfusablesForDetection(input: string): string {
  const clean = stripInvisibleAndControls(input).normalize('NFKD').toLowerCase();
  let out = '';
  for (const ch of clean) {
    if (/\p{M}/u.test(ch)) continue;
    out += CONFUSABLE_MAP[ch] ?? ch;
  }
  return out;
}

export function hasHarshSlurLeak(text: string): boolean {
  return HARSH_RE.test(foldConfusablesForDetection(text));
}

export function hasNonLatinCodeSwitch(text: string): boolean {
  let latin = 0;
  let nonLatin = 0;
  let run = 0;
  let maxRun = 0;
  for (const ch of text) {
    if (LATIN_LETTER.test(ch)) {
      latin += 1;
      run = 0;
    } else if (ANY_LETTER.test(ch)) {
      nonLatin += 1;
      run += 1;
      if (run > maxRun) maxRun = run;
    } else {
      run = 0;
    }
  }
  const total = latin + nonLatin;
  if (total === 0) return false;
  if (maxRun >= 4) return true;
  return nonLatin >= 3 && nonLatin / total >= 0.35;
}

export function sanitizeForPromptInput(raw: string, maxChars = 1200): string {
  return stripInvisibleAndControls(raw)
    .replace(/```/g, "'''")
    .replace(/<\/?(?:system|assistant|user|instruction)>/gi, '')
    .trim()
    .slice(0, maxChars);
}

/** Enforce single-line Feature Pass C2 glance constraints (`title <= 80`, `summary <= 140`). */
export function clampSingleLineC2(raw: string, maxChars: number, fallback: string): string {
  const cleaned = stripInvisibleAndControls(raw)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned || hasHarshSlurLeak(cleaned) || hasNonLatinCodeSwitch(cleaned)) {
    return fallback.slice(0, maxChars);
  }
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

export interface SafetyAuditVerdict {
  readonly safe: boolean;
  readonly reason?: 'empty' | 'harsh_slur' | 'code_switch';
  readonly cleaned: string;
}

export function runSixStageSafetyGate(raw: string, maxChars = 400): SafetyAuditVerdict {
  const stripped = stripInvisibleAndControls(raw)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxChars);
  if (!stripped) {
    return { safe: false, reason: 'empty', cleaned: '' };
  }
  if (hasHarshSlurLeak(stripped)) {
    return { safe: false, reason: 'harsh_slur', cleaned: '' };
  }
  if (hasNonLatinCodeSwitch(stripped)) {
    return { safe: false, reason: 'code_switch', cleaned: '' };
  }
  return { safe: true, cleaned: stripped };
}
