// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/ollama.ts ───────────────────────────
//
// Zero-spend local Ollama client adapter:
//   - Hard-blocks `:cloud`, `*-cloud`, and `ollama.com` hosts/models so cloud
//     spend is structurally impossible (`CLOUD_ENDPOINT_FORBIDDEN`).
//   - Supports `SENSOR_DRAMATURG_PROVIDER=deterministic` (or automatic fallback
//     when local Ollama is offline) so CI and air-gapped laptops always run
//     deterministically at `$0.00`.
//
// ─────────────────────────────────────────────────────────────────────────────

import { Ollama } from 'ollama';

const DEFAULT_OLLAMA_HOST = 'http://127.0.0.1:11434';
const DEFAULT_OLLAMA_MODEL = 'qwen2.5:7b';
const DEFAULT_TIMEOUT_MS = 12_000;

export class CloudEndpointForbiddenError extends Error {
  readonly code = 'CLOUD_ENDPOINT_FORBIDDEN';
  constructor(detail: string) {
    super(`Zero-cloud-spend policy violation: ${detail}. Use a local loopback Ollama daemon only.`);
    this.name = 'CloudEndpointForbiddenError';
  }
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function assertLocalOnlyOllamaConfig(host: string, model: string): void {
  const lowerModel = model.trim().toLowerCase();

  if (lowerModel.endsWith(':cloud') || lowerModel.endsWith('-cloud') || lowerModel.includes(':cloud-')) {
    throw new CloudEndpointForbiddenError(`model "${model}" targets a metered cloud model tag`);
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(host.trim());
  } catch {
    throw new CloudEndpointForbiddenError(`host "${host}" is not a valid loopback HTTP URL`);
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  if (
    hostname === 'ollama.com' ||
    hostname.endsWith('.ollama.com') ||
    hostname.includes('-cloud')
  ) {
    throw new CloudEndpointForbiddenError(`host "${host}" points to an external Ollama Cloud endpoint`);
  }

  const allowLan = process.env.SENSOR_DRAMATURG_ALLOW_LAN === 'true';
  if (!allowLan && !LOOPBACK_HOSTS.has(hostname)) {
    throw new CloudEndpointForbiddenError(
      `host "${host}" is non-loopback (${parsedUrl.hostname}); set SENSOR_DRAMATURG_ALLOW_LAN=true only for a trusted LAN daemon`,
    );
  }
}

export function getOllamaHost(): string {
  return (process.env.SENSOR_DRAMATURG_OLLAMA_HOST ?? DEFAULT_OLLAMA_HOST).trim();
}

export function getOllamaModel(): string {
  return (process.env.SENSOR_DRAMATURG_MODEL ?? DEFAULT_OLLAMA_MODEL).trim();
}

export function getProviderMode(): 'ollama' | 'deterministic' {
  const raw = (process.env.SENSOR_DRAMATURG_PROVIDER ?? 'deterministic').trim().toLowerCase();
  return raw === 'ollama' ? 'ollama' : 'deterministic';
}

export async function tryLocalOllamaJson<T>(params: {
  readonly system: string;
  readonly prompt: string;
  readonly parse: (raw: unknown) => T | null;
  readonly timeoutMs?: number;
}): Promise<{ ok: true; value: T } | { ok: false; reason: string }> {
  const host = getOllamaHost();
  const model = getOllamaModel();
  assertLocalOnlyOllamaConfig(host, model);

  if (getProviderMode() === 'deterministic') {
    return { ok: false, reason: 'deterministic-mode' };
  }

  const client = new Ollama({ host });
  const timeoutMs = Math.max(500, params.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const response = await Promise.race([
      client.chat({
        model,
        format: 'json',
        options: { temperature: 0.45, num_predict: 900 },
        messages: [
          { role: 'system', content: params.system },
          { role: 'user', content: params.prompt },
        ],
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('local-ollama-timeout')), timeoutMs);
      }),
    ]);

    const parsedJson = JSON.parse(response.message.content) as unknown;
    const validated = params.parse(parsedJson);
    if (validated === null) {
      return { ok: false, reason: 'schema-mismatch' };
    }
    return { ok: true, value: validated };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
