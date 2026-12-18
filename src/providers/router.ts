// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/providers/router.ts ─────────────────
//
// Unified 4-Provider Inference & Embedding Router + Circuit Breaker:
//   - Dispatches across `neon` (Google Gemini 4 Interactions API), `colab`
//     (`@mcptoolshop/colab-compute`), `ollama` (local loopback only), and
//     `deterministic` fallback.
//   - Enforces the Outbound Confidentiality Gate BEFORE opening any `neon` or
//     `colab` socket; `'confidentiality-blocked'` degrades cleanly without
//     tripping the host circuit breaker.
//   - Provides 3-backend 768-dim L2-normalized `NexusVectorEmbedder` (`npu`
//     `127.0.0.1:11491`, `ollama` `:11434`, and `neon` `gemini-embedding-2`).
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  normalizeVector768,
  type NexusVectorEmbedder,
} from '../nexus/store.js';
import {
  assertLocalOnlyOllamaConfig,
  getOllamaHost,
  tryLocalOllamaJson,
} from '../ollama.js';
import {
  ColabBackendError,
  chatColab,
  getColabStatusSnapshot,
  probeColab,
} from './colab.js';
import {
  checkOutboundConfidentiality,
  type ConfidentialityCode,
} from './confidentiality.js';
import {
  getEmbedderKind,
  getProvider,
  resolveModelConfig,
  type DegradedReason,
  type ProviderKind,
} from './config.js';
import {
  GEMINI_EMBEDDING_2_ID,
  NeonBackendError,
  chatNeon,
  embedBatchGemini2,
  getDecisionModel,
  getGeminiBaseUrl,
  getGeminiStore,
  hasGeminiApiKey,
  isDecisionsApiEnabled,
  probeNeon,
  type NeonToolBudgetKey,
} from './neon.js';

export type InferenceBackendLabel =
  | 'neon-gemini'
  | 'colab-ollama'
  | 'ollama-local'
  | 'deterministic-fallback';

export interface CircuitBreakerState {
  consecutiveFailures: number;
  openUntilEpochMs: number;
}

const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_DURATION_MS = 30_000;

const _circuits: Record<'neon' | 'colab' | 'ollama', CircuitBreakerState> = {
  neon: { consecutiveFailures: 0, openUntilEpochMs: 0 },
  colab: { consecutiveFailures: 0, openUntilEpochMs: 0 },
  ollama: { consecutiveFailures: 0, openUntilEpochMs: 0 },
};

export function resetProviderCircuitsForTest(): void {
  for (const key of ['neon', 'colab', 'ollama'] as const) {
    _circuits[key].consecutiveFailures = 0;
    _circuits[key].openUntilEpochMs = 0;
  }
}

function isCircuitOpen(key: 'neon' | 'colab' | 'ollama'): boolean {
  return Date.now() < _circuits[key].openUntilEpochMs;
}

function recordCircuitSuccess(key: 'neon' | 'colab' | 'ollama'): void {
  _circuits[key].consecutiveFailures = 0;
  _circuits[key].openUntilEpochMs = 0;
}

function recordCircuitFailure(
  key: 'neon' | 'colab' | 'ollama',
  reason: DegradedReason,
): void {
  // Confidentiality blocks and JSON validation mismatches are request-scoped, not host outages.
  if (reason === 'confidentiality-blocked' || reason === 'validation') {
    return;
  }
  const st = _circuits[key];
  st.consecutiveFailures += 1;
  if (st.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    st.openUntilEpochMs = Date.now() + CIRCUIT_OPEN_DURATION_MS;
  }
}

export interface StructuredPromptOutcome<T> {
  readonly ok: boolean;
  readonly value: T | null;
  readonly backend: InferenceBackendLabel;
  readonly provider: ProviderKind;
  readonly model: string;
  readonly degraded: boolean;
  readonly degradedReason?: DegradedReason;
  readonly confidentialityCode?: ConfidentialityCode;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly thoughtTokens: number;
  readonly advisories: readonly string[];
}

export async function runStructuredDramaturgPrompt<T>(params: {
  readonly toolKey: NeonToolBudgetKey;
  readonly system: string;
  readonly prompt: string;
  readonly jsonSchema: Record<string, unknown>;
  readonly parse: (raw: unknown) => T | null;
  readonly confidentialityPayload?: unknown;
  readonly forceLocalOnly?: boolean;
  readonly timeoutMs?: number;
}): Promise<StructuredPromptOutcome<T>> {
  const provider = getProvider(Boolean(params.forceLocalOnly));
  const modelCfg = resolveModelConfig(provider);
  const advisories: string[] = [];
  if (modelCfg.substitutedFrom) {
    advisories.push(
      `DEPRECATED_GEMINI_MODEL_SUBSTITUTED:${modelCfg.substitutedFrom}->${modelCfg.model}`,
    );
  }

  if (provider === 'deterministic') {
    return {
      ok: false,
      value: null,
      backend: 'deterministic-fallback',
      provider,
      model: modelCfg.model,
      degraded: false,
      tokensIn: 0,
      tokensOut: 0,
      thoughtTokens: 0,
      advisories,
    };
  }

  // Outbound Confidentiality Gate before ANY cloud socket (`neon` or `colab`)
  if (provider === 'neon' || provider === 'colab') {
    const verdict = checkOutboundConfidentiality(
      params.confidentialityPayload ?? params.prompt,
    );
    if (!verdict.allowed) {
      advisories.push(`CONFIDENTIALITY_BLOCKED:${verdict.triggers.join(',')}`);
      if (verdict.confidentialityCode) {
        advisories.push(`CONFIDENTIALITY_CODE:${verdict.confidentialityCode}`);
      }
      return {
        ok: false,
        value: null,
        backend: 'deterministic-fallback',
        provider,
        model: modelCfg.model,
        degraded: true,
        degradedReason: 'confidentiality-blocked',
        ...(verdict.confidentialityCode
          ? { confidentialityCode: verdict.confidentialityCode }
          : {}),
        tokensIn: 0,
        tokensOut: 0,
        thoughtTokens: 0,
        advisories,
      };
    }
  }

  if (provider === 'neon') {
    if (isCircuitOpen('neon')) {
      return {
        ok: false,
        value: null,
        backend: 'deterministic-fallback',
        provider,
        model: modelCfg.model,
        degraded: true,
        degradedReason: 'connection',
        tokensIn: 0,
        tokensOut: 0,
        thoughtTokens: 0,
        advisories: [...advisories, 'CIRCUIT_OPEN:neon'],
      };
    }
    try {
      const res = await chatNeon({
        model: modelCfg.model,
        toolKey: params.toolKey,
        systemPrompt: params.system,
        userPrompt: params.prompt,
        jsonSchema: params.jsonSchema,
        timeoutMs: params.timeoutMs,
      });
      const parsed = JSON.parse(res.content) as unknown;
      const validated = params.parse(parsed);
      if (validated === null) {
        return {
          ok: false,
          value: null,
          backend: 'deterministic-fallback',
          provider,
          model: modelCfg.model,
          degraded: true,
          degradedReason: 'validation',
          tokensIn: res.tokensIn,
          tokensOut: res.tokensOut,
          thoughtTokens: res.thoughtTokens,
          advisories,
        };
      }
      recordCircuitSuccess('neon');
      return {
        ok: true,
        value: validated,
        backend: 'neon-gemini',
        provider,
        model: modelCfg.model,
        degraded: false,
        tokensIn: res.tokensIn,
        tokensOut: res.tokensOut,
        thoughtTokens: res.thoughtTokens,
        advisories,
      };
    } catch (err) {
      const reason: DegradedReason =
        err instanceof NeonBackendError ? err.reason : 'validation';
      recordCircuitFailure('neon', reason);
      return {
        ok: false,
        value: null,
        backend: 'deterministic-fallback',
        provider,
        model: modelCfg.model,
        degraded: true,
        degradedReason: reason,
        tokensIn: 0,
        tokensOut: 0,
        thoughtTokens: 0,
        advisories,
      };
    }
  }

  if (provider === 'colab') {
    if (isCircuitOpen('colab')) {
      return {
        ok: false,
        value: null,
        backend: 'deterministic-fallback',
        provider,
        model: modelCfg.model,
        degraded: true,
        degradedReason: 'connection',
        tokensIn: 0,
        tokensOut: 0,
        thoughtTokens: 0,
        advisories: [...advisories, 'CIRCUIT_OPEN:colab'],
      };
    }
    try {
      const res = await chatColab({
        model: modelCfg.model,
        systemPrompt: params.system,
        userPrompt: params.prompt,
        jsonSchema: params.jsonSchema,
        timeoutMs: params.timeoutMs,
      });
      const parsed = JSON.parse(res.content) as unknown;
      const validated = params.parse(parsed);
      if (validated === null) {
        return {
          ok: false,
          value: null,
          backend: 'deterministic-fallback',
          provider,
          model: modelCfg.model,
          degraded: true,
          degradedReason: 'validation',
          tokensIn: res.tokensIn,
          tokensOut: res.tokensOut,
          thoughtTokens: 0,
          advisories,
        };
      }
      recordCircuitSuccess('colab');
      return {
        ok: true,
        value: validated,
        backend: 'colab-ollama',
        provider,
        model: modelCfg.model,
        degraded: false,
        tokensIn: res.tokensIn,
        tokensOut: res.tokensOut,
        thoughtTokens: 0,
        advisories,
      };
    } catch (err) {
      const reason: DegradedReason =
        err instanceof ColabBackendError ? err.reason : 'validation';
      recordCircuitFailure('colab', reason);
      return {
        ok: false,
        value: null,
        backend: 'deterministic-fallback',
        provider,
        model: modelCfg.model,
        degraded: true,
        degradedReason: reason,
        tokensIn: 0,
        tokensOut: 0,
        thoughtTokens: 0,
        advisories,
      };
    }
  }

  // Local loopback `ollama` provider
  if (isCircuitOpen('ollama')) {
    return {
      ok: false,
      value: null,
      backend: 'deterministic-fallback',
      provider,
      model: modelCfg.model,
      degraded: true,
      degradedReason: 'connection',
      tokensIn: 0,
      tokensOut: 0,
      thoughtTokens: 0,
      advisories: [...advisories, 'CIRCUIT_OPEN:ollama'],
    };
  }

  const localRes = await tryLocalOllamaJson({
    system: params.system,
    prompt: params.prompt,
    parse: params.parse,
    timeoutMs: params.timeoutMs,
  });

  if (localRes.ok) {
    recordCircuitSuccess('ollama');
    return {
      ok: true,
      value: localRes.value,
      backend: 'ollama-local',
      provider,
      model: modelCfg.model,
      degraded: false,
      tokensIn: 0,
      tokensOut: 0,
      thoughtTokens: 0,
      advisories,
    };
  }

  const reason: DegradedReason =
    localRes.reason === 'schema-mismatch'
      ? 'validation'
      : localRes.reason.includes('timeout')
        ? 'timeout'
        : 'connection';
  recordCircuitFailure('ollama', reason);
  return {
    ok: false,
    value: null,
    backend: 'deterministic-fallback',
    provider,
    model: modelCfg.model,
    degraded: true,
    degradedReason: reason,
    tokensIn: 0,
    tokensOut: 0,
    thoughtTokens: 0,
    advisories,
  };
}

// ─── 2. 3-Backend 768-d L2-Normalized Nexus Embedder Chain ────────────────────

export const DEFAULT_NPU_EMBED_URL = 'http://127.0.0.1:11491';
export const DEFAULT_NPU_EMBED_MODEL = 'bge-base-en-v1.5';
export const DEFAULT_OLLAMA_EMBED_MODEL = 'nomic-embed-text';

async function embedViaOpenAiLoopback(
  baseUrl: string,
  model: string,
  texts: readonly string[],
  timeoutMs = 8_000,
): Promise<readonly Float32Array[] | null> {
  assertLocalOnlyOllamaConfig(baseUrl, model);
  const controller = new AbortController();
  const handle = setTimeout(() => controller.abort(), timeoutMs);
  handle.unref?.();
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: texts }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      data?: Array<{ embedding?: number[]; index?: number }>;
    };
    if (!Array.isArray(body.data) || body.data.length !== texts.length) return null;
    const sorted = [...body.data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const out: Float32Array[] = [];
    for (const item of sorted) {
      const v = item.embedding ? normalizeVector768(item.embedding) : null;
      if (!v) return null;
      out.push(v);
    }
    return out;
  } catch {
    return null;
  } finally {
    clearTimeout(handle);
  }
}

async function embedViaLocalOllama(
  host: string,
  model: string,
  texts: readonly string[],
  timeoutMs = 8_000,
): Promise<readonly Float32Array[] | null> {
  assertLocalOnlyOllamaConfig(host, model);
  const controller = new AbortController();
  const handle = setTimeout(() => controller.abort(), timeoutMs);
  handle.unref?.();
  try {
    const res = await fetch(`${host.replace(/\/+$/, '')}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: texts }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { embeddings?: number[][] };
    if (!Array.isArray(body.embeddings) || body.embeddings.length !== texts.length) {
      return null;
    }
    const out: Float32Array[] = [];
    for (const arr of body.embeddings) {
      const v = normalizeVector768(arr);
      if (!v) return null;
      out.push(v);
    }
    return out;
  } catch {
    return null;
  } finally {
    clearTimeout(handle);
  }
}

export function createConfiguredNexusEmbedder(options?: {
  readonly forceLocalOnly?: boolean;
}): NexusVectorEmbedder | null {
  const kind = getEmbedderKind();
  if (kind === 'none') return null;

  const forceLocal = Boolean(options?.forceLocalOnly);
  const activeProvider = getProvider(forceLocal);
  const useNeon =
    !forceLocal &&
    (kind === 'neon' || (kind === 'auto' && activeProvider === 'neon' && hasGeminiApiKey()));

  if (useNeon) {
    return {
      embedderId: GEMINI_EMBEDDING_2_ID,
      async embedBatch(texts) {
        const verdict = checkOutboundConfidentiality(texts);
        if (!verdict.allowed) return null;
        return embedBatchGemini2(texts).catch(() => null);
      },
    };
  }

  if (kind === 'npu') {
    const url = process.env.SENSOR_DRAMATURG_NPU_URL?.trim() || DEFAULT_NPU_EMBED_URL;
    return {
      embedderId: `${DEFAULT_NPU_EMBED_MODEL}:768`,
      embedBatch: texts => embedViaOpenAiLoopback(url, DEFAULT_NPU_EMBED_MODEL, texts),
    };
  }

  const host = getOllamaHost();
  return {
    embedderId: `${DEFAULT_OLLAMA_EMBED_MODEL}:768`,
    embedBatch: texts => embedViaLocalOllama(host, DEFAULT_OLLAMA_EMBED_MODEL, texts),
  };
}

// ─── 3. Provider Status Snapshot (`dramaturg_status`) ─────────────────────────

export async function inspectDramaturgProviderStatus(options?: {
  readonly probeLive?: boolean;
  readonly forceLocalOnly?: boolean;
}): Promise<Record<string, unknown>> {
  const forceLocal = Boolean(options?.forceLocalOnly);
  const provider = getProvider(forceLocal);
  const modelCfg = resolveModelConfig(provider);
  const embedderKind = getEmbedderKind();

  const status: Record<string, unknown> = {
    provider,
    model: modelCfg.model,
    ...(modelCfg.substitutedFrom ? { substitutedFrom: modelCfg.substitutedFrom } : {}),
    forceLocalOnly: forceLocal,
    embedder: embedderKind,
    circuits: {
      neonOpen: isCircuitOpen('neon'),
      colabOpen: isCircuitOpen('colab'),
      ollamaOpen: isCircuitOpen('ollama'),
    },
    neon: {
      apiKeyConfigured: hasGeminiApiKey(),
      baseUrl: getGeminiBaseUrl(),
      storeInteractions: getGeminiStore(),
      decisionsApiEnabled: isDecisionsApiEnabled(),
      decisionModel: getDecisionModel(),
    },
    colab: getColabStatusSnapshot(),
    ollama: {
      host: getOllamaHost(),
    },
  };

  if (options?.probeLive) {
    if (provider === 'neon') {
      status.liveProbe = await probeNeon(modelCfg.model, 3_000);
    } else if (provider === 'colab') {
      status.liveProbe = await probeColab(modelCfg.model, 8_000);
    }
  }

  return status;
}
