// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/providers/colab.ts ──────────────────
//
// Google Colab Compute Units provider (`@mcptoolshop/colab-compute@^0.2.0`):
//   - Zero-tunnel `colab exec` stdin transport framed by 64-bit CSPRNG nonces
//   - Default GPU fallback chain `L4,T4` (`SENSOR_DRAMATURG_COLAB_GPU`)
//   - Studio 3-stop-reason discipline (`capCu` default 3.0 CU, `wallMs` default
//     30 min, dead-job compensator `shutdownColabIfOwned`)
//   - `setColabExecutorForTest` test seam so automated tests never touch live
//     OAuth or spend Colab Compute Units.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  COLAB_CARDS_LIST,
  ColabComputeError,
  ColabOllamaClient,
  ColabSessionManager,
  parseCardChain,
  parseColabUsage as parseSharedColabUsage,
  scrubColabSecrets as scrubSharedColabSecrets,
  sessionExistsInOutput,
  type CardShape,
  type ColabCard,
  type ColabExecResult,
  type ColabExecutor as SharedColabExecutor,
} from '@mcptoolshop/colab-compute';
import { DEFAULT_COLAB_MODEL, type DegradedReason } from './config.js';

export const DEFAULT_COLAB_SESSION = 'sensor-dramaturg';
export const DEFAULT_DRAMATURG_COLAB_CHAIN = 'L4,T4';
export const COLAB_GPUS = COLAB_CARDS_LIST;
export type ColabGpu = ColabCard;

const DEFAULT_MIN_BALANCE_CU = 1.0;
const DEFAULT_CAP_CU = 3.0;
const DEFAULT_WALL_MS = 30 * 60_000;

export class ColabBackendError extends Error {
  readonly reason: DegradedReason;

  constructor(message: string, reason: DegradedReason) {
    super(scrubSharedColabSecrets(message));
    this.name = 'ColabBackendError';
    this.reason = reason;
  }
}

export interface ColabUsageSnapshot {
  readonly balance_cu: number | null;
  readonly rate_cu_per_hr: number | null;
  readonly active_assignments: number | null;
}

export function scrubColabSecrets(text: string): string {
  return scrubSharedColabSecrets(text);
}

export function parseColabUsage(output: string): ColabUsageSnapshot {
  const parsed = parseSharedColabUsage(output);
  return {
    balance_cu: parsed.balanceCu,
    rate_cu_per_hr: parsed.rateCuPerHr,
    active_assignments: parsed.activeAssignments,
  };
}

export function sessionExistsInList(output: string, sessionName: string): boolean {
  return sessionExistsInOutput(output, sessionName);
}

function isValidSafeSessionId(raw: string): boolean {
  if (raw.length === 0 || raw.length > 48) return false;
  const first = raw.charCodeAt(0);
  const firstAlnum =
    (first >= 97 && first <= 122) ||
    (first >= 65 && first <= 90) ||
    (first >= 48 && first <= 57);
  if (!firstAlnum) return false;
  for (let i = 1; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    const ok =
      (c >= 97 && c <= 122) ||
      (c >= 65 && c <= 90) ||
      (c >= 48 && c <= 57) ||
      c === 46 ||
      c === 45 ||
      c === 95;
    if (!ok) return false;
  }
  return true;
}

export function getColabSessionName(): string {
  const raw = process.env.SENSOR_DRAMATURG_COLAB_SESSION?.trim();
  if (!raw || !isValidSafeSessionId(raw)) return DEFAULT_COLAB_SESSION;
  return raw;
}

export function getColabGpuChain(): ColabGpu[] {
  return parseCardChain(
    process.env.SENSOR_DRAMATURG_COLAB_GPU?.trim() || DEFAULT_DRAMATURG_COLAB_CHAIN,
  );
}

export function getColabGpu(): ColabGpu {
  return getColabGpuChain()[0];
}

export function getColabHighMem(): boolean {
  return process.env.SENSOR_DRAMATURG_COLAB_HIGH_MEM === 'true';
}

export function getColabAutoStart(): boolean {
  const raw = process.env.SENSOR_DRAMATURG_COLAB_AUTO_START?.trim().toLowerCase();
  return raw !== 'false' && raw !== '0';
}

export function getColabStopOnExit(): boolean {
  const raw = process.env.SENSOR_DRAMATURG_COLAB_STOP_ON_EXIT?.trim().toLowerCase();
  return raw !== 'false' && raw !== '0';
}

export function getColabMinBalance(): number {
  const raw = process.env.SENSOR_DRAMATURG_COLAB_MIN_BALANCE;
  if (raw === undefined) return DEFAULT_MIN_BALANCE_CU;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_MIN_BALANCE_CU;
}

export function getColabMaxRate(): number | null {
  const raw = process.env.SENSOR_DRAMATURG_COLAB_MAX_RATE;
  if (!raw || raw.trim() === '') return null;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function getColabCapCu(): number | null {
  const raw = process.env.SENSOR_DRAMATURG_COLAB_CAP_CU;
  if (raw === undefined) return DEFAULT_CAP_CU;
  if (raw.trim() === '' || raw.trim().toLowerCase() === 'none') return null;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_CAP_CU;
}

export function getColabWallMs(): number | null {
  const raw = process.env.SENSOR_DRAMATURG_COLAB_WALL_MS;
  if (raw === undefined) return DEFAULT_WALL_MS;
  if (raw.trim() === '' || raw.trim().toLowerCase() === 'none') return null;
  const n = Number.parseInt(raw, 10);
  return Number.isInteger(n) && n >= 1_000 ? n : DEFAULT_WALL_MS;
}

export type { ColabExecResult };
export type ColabExecutor = (
  args: string[],
  opts?: { stdin?: string; timeoutMs?: number },
) => Promise<ColabExecResult>;

let _testExecutor: ColabExecutor | null = null;
let _manager: ColabSessionManager | null = null;
let _client: ColabOllamaClient | null = null;
let _configSignature: string | null = null;

function mapErrorReason(err: ColabComputeError): DegradedReason {
  switch (err.code) {
    case 'AUTH_FAILED':
      return 'auth';
    case 'INSUFFICIENT_BALANCE':
    case 'RATE_LIMIT_EXCEEDED':
    case 'CAP_EXCEEDED':
    case 'WALL_EXCEEDED':
      return 'rate-limit';
    case 'MODEL_NOT_FOUND':
      return 'model-not-found';
    case 'TIMEOUT':
    case 'ABORTED':
      return 'timeout';
    case 'CAPACITY_UNAVAILABLE':
    case 'POOL_CEILING_REACHED':
    case 'BOOTSTRAP_FAILED':
    case 'EXEC_FAILED':
    case 'SESSION_PROVISION_FAILED':
      return 'server';
    default:
      return 'connection';
  }
}

function toBackendError(err: unknown): ColabBackendError {
  if (err instanceof ColabBackendError) return err;
  if (err instanceof ColabComputeError) {
    return new ColabBackendError(err.message, mapErrorReason(err));
  }
  return new ColabBackendError(
    err instanceof Error ? err.message : String(err),
    'connection',
  );
}

function getRuntime(): { manager: ColabSessionManager; client: ColabOllamaClient } {
  const session = getColabSessionName();
  const cardChain = getColabGpuChain();
  const shape: CardShape = getColabHighMem() ? 'high-mem' : 'standard';
  const minBalanceCu = getColabMinBalance();
  const maxRateCuPerHr = getColabMaxRate();
  const capCu = getColabCapCu();
  const wallMs = getColabWallMs();
  const autoStart = getColabAutoStart();
  const stopOnExit = getColabStopOnExit();
  const colabBin = process.env.SENSOR_DRAMATURG_COLAB_BIN?.trim() || undefined;

  const sig = JSON.stringify({
    session,
    cardChain,
    shape,
    minBalanceCu,
    maxRateCuPerHr,
    capCu,
    wallMs,
    autoStart,
    stopOnExit,
    colabBin: colabBin ?? '',
    hasTestExec: _testExecutor !== null,
  });

  if (!_manager || !_client || _configSignature !== sig) {
    const sharedExec: SharedColabExecutor | undefined = _testExecutor
      ? (args, opts) =>
          _testExecutor!([...args], { stdin: opts?.stdin, timeoutMs: opts?.timeoutMs })
      : undefined;
    _manager = new ColabSessionManager({
      executor: sharedExec,
      colabBin,
      minBalanceCu,
      maxRateCuPerHr,
      capCu,
      wallMs,
      autoStart,
      stopOnExit,
    });
    _client = new ColabOllamaClient(_manager, {
      session,
      cardChain,
      shape,
      defaultModel: DEFAULT_COLAB_MODEL,
      keepAlive: '30m',
    });
    _configSignature = sig;
  }

  return { manager: _manager, client: _client };
}

export function setColabExecutorForTest(fn: ColabExecutor | null): void {
  _testExecutor = fn;
  _manager = null;
  _client = null;
  _configSignature = null;
}

export function resetColabStateForTest(): void {
  _manager = null;
  _client = null;
  _configSignature = null;
}

export interface ColabChatRequest {
  readonly model: string;
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly jsonSchema: Record<string, unknown>;
  readonly numPredict?: number;
  readonly timeoutMs?: number;
}

export interface ColabChatResponse {
  readonly content: string;
  readonly tokensIn: number;
  readonly tokensOut: number;
}

export async function chatColab(req: ColabChatRequest): Promise<ColabChatResponse> {
  const { client } = getRuntime();
  try {
    const res = await client.chat({
      model: req.model,
      messages: [
        { role: 'system', content: req.systemPrompt },
        { role: 'user', content: req.userPrompt },
      ],
      format: req.jsonSchema,
      keep_alive: '30m',
      options: {
        temperature: 0.45,
        num_predict: req.numPredict ?? 2_048,
      },
      timeoutMs: req.timeoutMs ?? 45_000,
    });
    return {
      content: res.content,
      tokensIn: res.promptEvalCount,
      tokensOut: res.evalCount,
    };
  } catch (err) {
    throw toBackendError(err);
  }
}

export async function probeColab(
  model: string,
  timeoutMs = 15_000,
): Promise<{
  reachable: boolean;
  model_available: boolean;
  model: string;
  reason?: DegradedReason;
  usage?: ColabUsageSnapshot;
  session_active?: boolean;
}> {
  const { client } = getRuntime();
  const p = await client.probe(model, timeoutMs);
  if (!p.reachable) {
    const reason: DegradedReason = p.errorCode
      ? mapErrorReason(new ColabComputeError(p.errorCode, p.errorMessage ?? p.errorCode, ''))
      : 'connection';
    return { reachable: false, model_available: false, model, reason };
  }
  const usage: ColabUsageSnapshot | undefined = p.usage
    ? {
        balance_cu: p.usage.balanceCu,
        rate_cu_per_hr: p.usage.rateCuPerHr,
        active_assignments: p.usage.activeAssignments,
      }
    : undefined;
  const minBal = getColabMinBalance();
  const canProvision =
    getColabAutoStart() &&
    (usage?.balance_cu === null ||
      usage?.balance_cu === undefined ||
      usage.balance_cu >= minBal);
  return {
    reachable: true,
    model_available: p.modelWarm || p.sessionActive || canProvision,
    model,
    usage,
    session_active: p.sessionActive,
  };
}

export interface ColabStatusSnapshot {
  readonly session: string;
  readonly gpu: ColabGpu;
  readonly gpu_chain: ColabGpu[];
  readonly active_gpu: ColabGpu | null;
  readonly high_mem: boolean;
  readonly auto_start: boolean;
  readonly stop_on_exit: boolean;
  readonly owned_by_process: boolean;
  readonly warm_models: string[];
  readonly min_balance_cu: number;
  readonly max_rate_cu_per_hr: number | null;
  readonly cap_cu: number | null;
  readonly wall_ms: number | null;
  readonly estimated_cu_spent: number;
  readonly last_usage: ColabUsageSnapshot;
}

export function getColabStatusSnapshot(): ColabStatusSnapshot {
  const owned = _manager ? _manager.getOwnedSessions().length > 0 : false;
  const usage = _manager
    ? _manager.getLastUsage()
    : { balanceCu: null, rateCuPerHr: null, activeAssignments: null };
  return {
    session: getColabSessionName(),
    gpu: getColabGpu(),
    gpu_chain: getColabGpuChain(),
    active_gpu: _client?.getActiveCard() ?? null,
    high_mem: getColabHighMem(),
    auto_start: getColabAutoStart(),
    stop_on_exit: getColabStopOnExit(),
    owned_by_process: owned,
    warm_models: _client ? _client.getWarmModels() : [],
    min_balance_cu: getColabMinBalance(),
    max_rate_cu_per_hr: getColabMaxRate(),
    cap_cu: getColabCapCu(),
    wall_ms: getColabWallMs(),
    estimated_cu_spent: _manager ? _manager.getEstimatedCuSpent() : 0,
    last_usage: {
      balance_cu: usage.balanceCu,
      rate_cu_per_hr: usage.rateCuPerHr,
      active_assignments: usage.activeAssignments,
    },
  };
}

export async function shutdownColabIfOwned(timeoutMs = 10_000): Promise<boolean> {
  if (!_manager || !getColabStopOnExit()) return false;
  const owned = _manager.getOwnedSessions();
  if (owned.length === 0) return false;
  const manager = _manager;
  _manager = null;
  _client = null;
  _configSignature = null;
  try {
    const res = await manager.stopAllOwned(timeoutMs);
    return res.allStopped && res.stopped > 0;
  } catch {
    return false;
  }
}
