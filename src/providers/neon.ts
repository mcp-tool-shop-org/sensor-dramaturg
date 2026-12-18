// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/providers/neon.ts ───────────────────
//
// Google Gemini API provider ("Neon" writers'-room sidecar):
//   1. Interactions API (`POST /v1beta/interactions`) with native Node 22+
//      `fetch` + `AbortController` (0 extra runtime dependencies):
//        - `x-goog-api-key` from `GEMINI_API_KEY` or `GOOGLE_API_KEY` (never logged)
//        - `Api-Revision: 2026-05-20`
//        - `store: false` by default unless `SENSOR_DRAMATURG_GEMINI_STORE=true`
//        - Omits deprecated `temperature`/`top_p`/`top_k` sampling kwargs
//        - Per-tool `NEON_TOOL_BUDGETS` (`16_384` ceiling) + model-aware
//          `clampThinkingLevelForModel` + 1-shot step-down retry on `incomplete`
//   2. Decisions API (`POST /v1beta/decisions`, default `gemini-decision-1`)
//      for 0-output-token calibrated `noul`, `choice`, and `score` evaluations
//      in Active BWS and 4D Taste Engine canon checks.
//   3. Gemini Embedding 2 (`POST /v1beta/models/gemini-embedding-2:batchEmbedContents`,
//      `outputDimensionality: 768`, L2-normalized) for Dramaturg Nexus RRF.
//
// ─────────────────────────────────────────────────────────────────────────────

import { normalizeVector768 } from '../nexus/store.js';
import type { DegradedReason } from './config.js';

export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';
export const GEMINI_API_REVISION = '2026-05-20';
export const DEFAULT_DECISION_MODEL = 'gemini-decision-1';
export const GEMINI_EMBEDDING_2_MODEL = 'gemini-embedding-2';
export const GEMINI_EMBEDDING_2_ID = 'gemini-embedding-2:768';

export const THINKING_LEVELS = ['minimal', 'low', 'medium', 'high', 'xhigh'] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

export type NeonToolBudgetKey =
  | 'dramaturg_pitch_variants'
  | 'dramaturg_critique_subgraph'
  | 'dramaturg_canon_check'
  | 'dramaturg_motif_track'
  | 'dramaturg_nexus_query'
  | 'dramaturg_punch_up_inspector'
  | 'dramaturg_table_read';

export interface NeonToolBudget {
  readonly thinkingLevel: ThinkingLevel;
  readonly maxOutputTokens: number;
  readonly timeoutMs: number;
}

export const NEON_TOOL_BUDGETS: Readonly<Record<NeonToolBudgetKey, NeonToolBudget>> = Object.freeze({
  dramaturg_pitch_variants: { thinkingLevel: 'medium', maxOutputTokens: 16_384, timeoutMs: 45_000 },
  dramaturg_critique_subgraph: { thinkingLevel: 'medium', maxOutputTokens: 16_384, timeoutMs: 35_000 },
  dramaturg_canon_check: { thinkingLevel: 'medium', maxOutputTokens: 12_288, timeoutMs: 35_000 },
  dramaturg_motif_track: { thinkingLevel: 'medium', maxOutputTokens: 12_288, timeoutMs: 35_000 },
  dramaturg_nexus_query: { thinkingLevel: 'medium', maxOutputTokens: 12_288, timeoutMs: 35_000 },
  dramaturg_punch_up_inspector: { thinkingLevel: 'low', maxOutputTokens: 8_192, timeoutMs: 20_000 },
  dramaturg_table_read: { thinkingLevel: 'low', maxOutputTokens: 12_288, timeoutMs: 25_000 },
});

export class NeonBackendError extends Error {
  readonly reason: DegradedReason;
  readonly statusCode?: number;

  constructor(message: string, reason: DegradedReason, statusCode?: number) {
    super(message);
    this.name = 'NeonBackendError';
    this.reason = reason;
    this.statusCode = statusCode;
  }
}

export function getGeminiApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  return key && key.length > 0 ? key : undefined;
}

export function hasGeminiApiKey(): boolean {
  return getGeminiApiKey() !== undefined;
}

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h === '::1' || h === '0:0:0:0:0:0:0:1') return true;
  const parts = h.split('.');
  if (parts.length === 4 && parts[0] === '127') {
    return parts.every(p => {
      if (p.length === 0 || p.length > 3) return false;
      const n = Number(p);
      return Number.isInteger(n) && n >= 0 && n <= 255;
    });
  }
  return false;
}

export function getGeminiBaseUrl(): string {
  const raw = process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL?.trim();
  if (!raw) return DEFAULT_GEMINI_BASE_URL;
  try {
    const parsed = new URL(raw);
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return DEFAULT_GEMINI_BASE_URL;
  }
}

export function isInsecureNeonConfig(
  baseUrl = getGeminiBaseUrl(),
  hasKey = hasGeminiApiKey(),
): boolean {
  if (!hasKey || process.env.SENSOR_DRAMATURG_ALLOW_INSECURE_HTTP === 'true') return false;
  try {
    const parsed = new URL(baseUrl);
    return parsed.protocol === 'http:' && !isLoopbackHost(parsed.hostname);
  } catch {
    return true;
  }
}

export function getGeminiStore(): boolean {
  return process.env.SENSOR_DRAMATURG_GEMINI_STORE === 'true';
}

export function getDecisionModel(): string {
  return process.env.SENSOR_DRAMATURG_DECISION_MODEL?.trim() || DEFAULT_DECISION_MODEL;
}

export function isDecisionsApiEnabled(): boolean {
  const raw = process.env.SENSOR_DRAMATURG_DECISIONS?.trim().toLowerCase();
  return raw !== 'off' && raw !== 'false' && raw !== '0';
}

export function clampThinkingLevelForModel(
  model: string,
  requested: ThinkingLevel,
): ThinkingLevel {
  const clean = model.trim().toLowerCase().replace(/^models\//, '');
  if (clean.includes('gemini-4-carbon')) {
    if (requested === 'xhigh') return 'high';
    if (requested === 'minimal') return 'low';
    return requested;
  }
  if (clean.includes('gemini-4-neon') || clean.includes('gemini-4-hydrogen')) {
    if (requested === 'minimal') return 'low';
    return requested;
  }
  if (clean.includes('flash-lite')) {
    if (requested === 'xhigh') return 'high';
    return requested;
  }
  if (requested === 'minimal') return 'low';
  if (requested === 'xhigh') return 'high';
  return requested;
}

function stepDownThinkingLevel(level: ThinkingLevel): ThinkingLevel {
  switch (level) {
    case 'xhigh':
      return 'high';
    case 'high':
      return 'medium';
    case 'medium':
      return 'low';
    case 'low':
    case 'minimal':
      return 'low';
  }
}

export function resolveThinkingLevel(
  model: string,
  toolDefault: ThinkingLevel,
): ThinkingLevel {
  const envRaw = process.env.SENSOR_DRAMATURG_THINKING_LEVEL?.trim().toLowerCase();
  const base =
    envRaw && (THINKING_LEVELS as readonly string[]).includes(envRaw)
      ? (envRaw as ThinkingLevel)
      : toolDefault;
  return clampThinkingLevelForModel(model, base);
}

function classifyHttpStatus(status: number, bodyText: string): DegradedReason {
  if (status === 401 || status === 403) return 'auth';
  const lower = bodyText.toLowerCase();
  if (status === 404 || lower.includes('not found') || lower.includes('unknown model')) {
    return 'model-not-found';
  }
  if (status === 429) return 'rate-limit';
  if (status >= 500) return 'server';
  return 'validation';
}

interface InteractionContentBlock {
  type?: string;
  text?: string;
}

interface InteractionStep {
  type?: string;
  content?: InteractionContentBlock[];
}

interface InteractionResponse {
  id?: string;
  status?: string;
  output_text?: string;
  steps?: InteractionStep[];
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
    total_tokens?: number;
  };
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
  }>;
}

export function extractNeonOutputText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') {
    throw new NeonBackendError('Empty or non-object Gemini response', 'validation');
  }
  const resp = payload as InteractionResponse;
  if (resp.status === 'incomplete') {
    throw new NeonBackendError('Gemini interaction status incomplete', 'validation');
  }
  if (resp.status === 'failed' || resp.status === 'cancelled') {
    throw new NeonBackendError(`Gemini interaction ended with status "${resp.status}"`, 'server');
  }

  if (Array.isArray(resp.steps)) {
    for (let i = resp.steps.length - 1; i >= 0; i--) {
      const step = resp.steps[i];
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        const texts = step.content
          .filter(b => b?.type === 'text' && typeof b.text === 'string')
          .map(b => b.text as string);
        if (texts.length > 0) return texts.join('');
      }
    }
  }

  if (typeof resp.output_text === 'string' && resp.output_text.trim().length > 0) {
    return resp.output_text;
  }

  const parts = resp.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const texts = parts
      .filter(p => !p?.thought && typeof p?.text === 'string')
      .map(p => p.text as string);
    if (texts.length > 0) return texts.join('');
  }

  throw new NeonBackendError('No model_output text block found in Gemini response', 'validation');
}

function requireSafeApiKeyAndBaseUrl(): { apiKey: string; baseUrl: string } {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new NeonBackendError(
      'GEMINI_API_KEY (or GOOGLE_API_KEY) is not set for the Neon provider.',
      'auth',
    );
  }
  const baseUrl = getGeminiBaseUrl();
  if (isInsecureNeonConfig(baseUrl, true)) {
    throw new NeonBackendError(
      `Refusing to send GEMINI_API_KEY over unencrypted http:// to non-loopback host ${baseUrl}.`,
      'auth',
    );
  }
  return { apiKey, baseUrl };
}

export async function probeNeon(
  model: string,
  timeoutMs = 3_000,
): Promise<{
  reachable: boolean;
  model_available: boolean;
  model: string;
  reason?: DegradedReason;
}> {
  let creds: { apiKey: string; baseUrl: string };
  try {
    creds = requireSafeApiKeyAndBaseUrl();
  } catch (err) {
    return {
      reachable: false,
      model_available: false,
      model,
      reason: err instanceof NeonBackendError ? err.reason : 'auth',
    };
  }

  const controller = new AbortController();
  const handle = setTimeout(() => controller.abort(), timeoutMs);
  handle.unref?.();
  try {
    const cleanModel = model.replace(/^models\//, '');
    const res = await fetch(`${creds.baseUrl}/v1beta/models/${encodeURIComponent(cleanModel)}`, {
      method: 'GET',
      headers: {
        'x-goog-api-key': creds.apiKey,
        'Api-Revision': GEMINI_API_REVISION,
      },
      signal: controller.signal,
    });
    if (res.ok) {
      return { reachable: true, model_available: true, model };
    }
    const body = await res.text().catch(() => '');
    const reason = classifyHttpStatus(res.status, body);
    if (reason === 'model-not-found') {
      return { reachable: true, model_available: false, model, reason };
    }
    return { reachable: false, model_available: false, model, reason };
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    const reason: DegradedReason =
      msg.includes('abort') || msg.includes('timeout') ? 'timeout' : 'connection';
    return { reachable: false, model_available: false, model, reason };
  } finally {
    clearTimeout(handle);
  }
}

export interface NeonChatRequest {
  readonly model: string;
  readonly toolKey: NeonToolBudgetKey;
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly jsonSchema: Record<string, unknown>;
  readonly timeoutMs?: number;
}

export interface NeonChatResponse {
  readonly content: string;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly thoughtTokens: number;
  readonly retriedAfterIncomplete: boolean;
}

async function postInteractionOnce(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  jsonSchema: Record<string, unknown>;
  thinkingLevel: ThinkingLevel;
  maxOutputTokens: number;
  timeoutMs: number;
}): Promise<InteractionResponse> {
  const controller = new AbortController();
  const handle = setTimeout(() => controller.abort(), params.timeoutMs);
  handle.unref?.();
  try {
    const body: Record<string, unknown> = {
      model: params.model.replace(/^models\//, ''),
      system_instruction: params.systemPrompt,
      input: params.userPrompt,
      store: getGeminiStore(),
      generation_config: {
        thinking_level: params.thinkingLevel,
        max_output_tokens: params.maxOutputTokens,
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: params.jsonSchema,
      },
    };

    const res = await fetch(`${params.baseUrl}/v1beta/interactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
        'Api-Revision': GEMINI_API_REVISION,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new NeonBackendError(
        `Gemini Interactions API HTTP ${res.status}`,
        classifyHttpStatus(res.status, errText),
        res.status,
      );
    }

    return (await res.json()) as InteractionResponse;
  } catch (err) {
    if (err instanceof NeonBackendError) throw err;
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    const reason: DegradedReason =
      msg.includes('abort') || msg.includes('timeout') ? 'timeout' : 'connection';
    throw new NeonBackendError(`Gemini request failed (${reason})`, reason);
  } finally {
    clearTimeout(handle);
  }
}

export async function chatNeon(req: NeonChatRequest): Promise<NeonChatResponse> {
  const { apiKey, baseUrl } = requireSafeApiKeyAndBaseUrl();
  const budget = NEON_TOOL_BUDGETS[req.toolKey];
  const initialThinking = resolveThinkingLevel(req.model, budget.thinkingLevel);
  const timeoutMs = req.timeoutMs ?? budget.timeoutMs;

  let payload = await postInteractionOnce({
    baseUrl,
    apiKey,
    model: req.model,
    systemPrompt: req.systemPrompt,
    userPrompt: req.userPrompt,
    jsonSchema: req.jsonSchema,
    thinkingLevel: initialThinking,
    maxOutputTokens: budget.maxOutputTokens,
    timeoutMs,
  });

  let retriedAfterIncomplete = false;
  if (payload.status === 'incomplete') {
    retriedAfterIncomplete = true;
    const steppedThinking = clampThinkingLevelForModel(
      req.model,
      stepDownThinkingLevel(initialThinking),
    );
    payload = await postInteractionOnce({
      baseUrl,
      apiKey,
      model: req.model,
      systemPrompt: req.systemPrompt,
      userPrompt: req.userPrompt,
      jsonSchema: req.jsonSchema,
      thinkingLevel: steppedThinking,
      maxOutputTokens: 32_768,
      timeoutMs,
    });
  }

  const content = extractNeonOutputText(payload);
  return {
    content,
    tokensIn: payload.usage?.total_input_tokens ?? 0,
    tokensOut: payload.usage?.total_output_tokens ?? 0,
    thoughtTokens: payload.usage?.total_thought_tokens ?? 0,
    retriedAfterIncomplete,
  };
}

// ─── 2. Gemini Decisions API (`POST /v1beta/decisions`) ───────────────────────

export type DecisionQuestion =
  | {
      readonly type: 'noul';
      readonly instructions: string;
    }
  | {
      readonly type: 'choice';
      readonly instructions: string;
      readonly criteria: Readonly<Record<string, string>>;
    }
  | {
      readonly type: 'score';
      readonly instructions: string;
      readonly criteria: readonly string[];
    };

export type DecisionAnswer =
  | {
      readonly type: 'noul';
      readonly noul: number;
      readonly confidence: number;
    }
  | {
      readonly type: 'choice';
      readonly choice: string;
      readonly probabilities: Readonly<Record<string, number>>;
      readonly confidence: number;
    }
  | {
      readonly type: 'score';
      readonly score: number;
      readonly probabilities?: Readonly<Record<string, number>>;
      readonly confidence: number;
    };

export interface DecisionsApiResponse {
  readonly answers: Readonly<Record<string, DecisionAnswer>>;
  readonly tokensIn: number;
}

export async function evaluateDecisionsNeon(params: {
  readonly input: string;
  readonly questions: Readonly<Record<string, DecisionQuestion>>;
  readonly model?: string;
  readonly timeoutMs?: number;
}): Promise<DecisionsApiResponse> {
  const { apiKey, baseUrl } = requireSafeApiKeyAndBaseUrl();
  const model = (params.model ?? getDecisionModel()).replace(/^models\//, '');
  const controller = new AbortController();
  const handle = setTimeout(() => controller.abort(), params.timeoutMs ?? 15_000);
  handle.unref?.();

  try {
    const res = await fetch(`${baseUrl}/v1beta/decisions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'Api-Revision': GEMINI_API_REVISION,
      },
      body: JSON.stringify({
        model,
        input: params.input,
        questions: params.questions,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new NeonBackendError(
        `Gemini Decisions API HTTP ${res.status}`,
        classifyHttpStatus(res.status, errText),
        res.status,
      );
    }

    const data = (await res.json()) as {
      answers?: Record<string, DecisionAnswer>;
      usage?: { total_input_tokens?: number };
    };
    if (!data || typeof data.answers !== 'object' || !data.answers) {
      throw new NeonBackendError('Malformed Gemini Decisions API response', 'validation');
    }
    return {
      answers: data.answers,
      tokensIn: data.usage?.total_input_tokens ?? 0,
    };
  } catch (err) {
    if (err instanceof NeonBackendError) throw err;
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    const reason: DegradedReason =
      msg.includes('abort') || msg.includes('timeout') ? 'timeout' : 'connection';
    throw new NeonBackendError(`Gemini Decisions API failed (${reason})`, reason);
  } finally {
    clearTimeout(handle);
  }
}

// ─── 3. Gemini Embedding 2 (`gemini-embedding-2`, 768-dim L2-normalized) ──────

export async function embedBatchGemini2(
  texts: readonly string[],
  timeoutMs = 15_000,
): Promise<readonly Float32Array[]> {
  if (texts.length === 0) return [];
  const { apiKey, baseUrl } = requireSafeApiKeyAndBaseUrl();
  const controller = new AbortController();
  const handle = setTimeout(() => controller.abort(), timeoutMs);
  handle.unref?.();

  try {
    const res = await fetch(
      `${baseUrl}/v1beta/models/${GEMINI_EMBEDDING_2_MODEL}:batchEmbedContents`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': GEMINI_API_REVISION,
        },
        body: JSON.stringify({
          requests: texts.map(t => ({
            model: `models/${GEMINI_EMBEDDING_2_MODEL}`,
            content: { parts: [{ text: t }] },
            outputDimensionality: 768,
          })),
        }),
        signal: controller.signal,
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new NeonBackendError(
        `Gemini Embedding 2 HTTP ${res.status}`,
        classifyHttpStatus(res.status, errText),
        res.status,
      );
    }

    const payload = (await res.json()) as {
      embeddings?: Array<{ values?: number[] }>;
    };
    if (!Array.isArray(payload.embeddings) || payload.embeddings.length !== texts.length) {
      throw new NeonBackendError('Gemini Embedding 2 count mismatch', 'validation');
    }

    const result: Float32Array[] = [];
    for (const item of payload.embeddings) {
      const norm = item?.values ? normalizeVector768(item.values) : null;
      if (!norm) {
        throw new NeonBackendError('Gemini Embedding 2 returned non-768 vector', 'validation');
      }
      result.push(norm);
    }
    return result;
  } catch (err) {
    if (err instanceof NeonBackendError) throw err;
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    const reason: DegradedReason =
      msg.includes('abort') || msg.includes('timeout') ? 'timeout' : 'connection';
    throw new NeonBackendError(`Gemini Embedding 2 failed (${reason})`, reason);
  } finally {
    clearTimeout(handle);
  }
}
