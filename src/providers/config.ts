// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/providers/config.ts ─────────────────
//
// Zero-hijack 4-provider & embedder configuration resolvers:
//   - `SENSOR_DRAMATURG_PROVIDER`: 'deterministic' | 'ollama' | 'neon' | 'colab'
//     (aliases 'gemini' | 'google' normalize to 'neon').
//   - When unset: auto-selects 'neon' ONLY if `SENSOR_DRAMATURG_MODEL` starts
//     with `gemini-`; otherwise defaults to 'deterministic' (preserving v0.1.x
//     zero-socket default). An ambient `GEMINI_API_KEY` or `GOOGLE_API_KEY` in
//     the shell never hijacks local execution.
//   - Auto-upgrades deprecated legacy Gemini model tags (`gemini-4-argon`,
//     `gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`) to `gemini-4-hydrogen`
//     with a structured advisory warning.
//
// ─────────────────────────────────────────────────────────────────────────────

export const PROVIDER_KINDS = ['deterministic', 'ollama', 'neon', 'colab'] as const;
export type ProviderKind = (typeof PROVIDER_KINDS)[number];

export const EMBEDDER_KINDS = ['auto', 'ollama', 'npu', 'neon', 'none'] as const;
export type EmbedderKind = (typeof EMBEDDER_KINDS)[number];

export const DEGRADED_REASONS = [
  'auth',
  'rate-limit',
  'model-not-found',
  'timeout',
  'server',
  'connection',
  'validation',
  'confidentiality-blocked',
] as const;
export type DegradedReason = (typeof DEGRADED_REASONS)[number];

export const DEFAULT_OLLAMA_MODEL = 'qwen2.5:7b';
export const DEFAULT_NEON_MODEL = 'gemini-4-neon';
export const DEFAULT_COLAB_MODEL = 'qwen2.5:14b';
export const FALLBACK_MODERN_GEMINI_MODEL = 'gemini-4-hydrogen';

export function isDeprecatedGeminiModel(model: string): boolean {
  const lower = model.trim().toLowerCase().replace(/^models\//, '');
  return (
    lower === 'gemini-4-argon' ||
    lower.startsWith('gemini-2.5-') ||
    lower.startsWith('gemini-2.0-') ||
    lower.startsWith('gemini-1.5-') ||
    lower === 'gemini-pro'
  );
}

export function getProvider(forceLocalOnly = false): ProviderKind {
  const raw = process.env.SENSOR_DRAMATURG_PROVIDER?.trim().toLowerCase();
  let resolved: ProviderKind = 'deterministic';

  if (raw) {
    if (raw === 'gemini' || raw === 'google') {
      resolved = 'neon';
    } else if ((PROVIDER_KINDS as readonly string[]).includes(raw)) {
      resolved = raw as ProviderKind;
    }
  } else {
    const modelEnv = process.env.SENSOR_DRAMATURG_MODEL?.trim().toLowerCase();
    if (modelEnv && (modelEnv.startsWith('gemini-') || modelEnv.startsWith('models/gemini-'))) {
      resolved = 'neon';
    }
  }

  if (forceLocalOnly && (resolved === 'neon' || resolved === 'colab')) {
    return 'deterministic';
  }
  return resolved;
}

export function resolveModelConfig(provider = getProvider()): {
  readonly model: string;
  readonly substitutedFrom?: string;
} {
  const defaultForProvider =
    provider === 'neon'
      ? DEFAULT_NEON_MODEL
      : provider === 'colab'
        ? DEFAULT_COLAB_MODEL
        : DEFAULT_OLLAMA_MODEL;

  const raw = process.env.SENSOR_DRAMATURG_MODEL?.trim();
  if (!raw) {
    return { model: defaultForProvider };
  }

  if (provider === 'neon' && isDeprecatedGeminiModel(raw)) {
    return {
      model: FALLBACK_MODERN_GEMINI_MODEL,
      substitutedFrom: raw,
    };
  }

  // If provider is neon/colab/ollama, ensure model fits provider when user didn't override for another family
  if (provider !== 'neon' && raw.toLowerCase().startsWith('gemini-')) {
    return { model: defaultForProvider };
  }

  return { model: raw };
}

export function getModel(provider = getProvider()): string {
  return resolveModelConfig(provider).model;
}

export function getEmbedderKind(): EmbedderKind {
  const raw = process.env.SENSOR_DRAMATURG_EMBEDDER?.trim().toLowerCase();
  if (raw && (EMBEDDER_KINDS as readonly string[]).includes(raw)) {
    return raw as EmbedderKind;
  }
  return 'auto';
}

export function isCloudGenerationActive(forceLocalOnly = false): boolean {
  const p = getProvider(forceLocalOnly);
  return p === 'neon' || p === 'colab';
}

export function isCloudEmbeddingActive(forceLocalOnly = false): boolean {
  if (forceLocalOnly) return false;
  const emb = getEmbedderKind();
  if (emb === 'neon') return true;
  if (emb === 'auto' && getProvider(false) === 'neon') return true;
  return false;
}
