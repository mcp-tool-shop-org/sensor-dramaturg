// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/compass.ts ──────────────────────────
//
// Tool Compass (v2.6.4+) progressive semantic MCP gateway & client snippet
// builders for `@mcptoolshop/sensor-dramaturg`.
//
// Pure in-memory module:
//   - Zero network egress, zero filesystem writes, zero subprocesses.
//   - Exact wire parity with `@mcptoolshop/tool-compass` (`CompassConfig.from_dict`,
//     `embedding_provider`, `default_timeout`, `TOOL_COMPASS_CONFIG`, and
//     `tool-compass serve`).
//
// ─────────────────────────────────────────────────────────────────────────────

import { resolve as resolvePath } from 'node:path';

export const COMPASS_MODES = [
  'writers-room',
  'creative-worlds',
  'solo',
  'full-studio',
] as const;
export type CompassMode = (typeof COMPASS_MODES)[number];

export const COMPASS_EMBEDDERS = [
  'ollama',
  'npu',
  'openai-compatible',
  'hash',
] as const;
export type CompassEmbedder = (typeof COMPASS_EMBEDDERS)[number];

export const COMPASS_CLIENTS = [
  'claude',
  'antigravity',
  'cursor',
  'vscode',
] as const;
export type CompassClient = (typeof COMPASS_CLIENTS)[number];

export const COMPASS_RUNNERS = ['npx', 'uvx', 'python', 'docker'] as const;
export type CompassRunner = (typeof COMPASS_RUNNERS)[number];

export const DRAMATURG_COMPASS_PROVIDERS = [
  'deterministic',
  'ollama',
  'neon',
  'colab',
] as const;
export type DramaturgCompassProvider = (typeof DRAMATURG_COMPASS_PROVIDERS)[number];

export const STUDIO_SERVER_IDS = [
  'dramaturg',
  'storyboard',
  'voice',
  'humor',
  'world',
  'intern',
  'jam',
  'knowledge',
  'polyglot',
] as const;
export type StudioServerId = (typeof STUDIO_SERVER_IDS)[number];

export const DRAMATURG_COMPASS_KEYWORDS: readonly string[] = Object.freeze([
  'dramaturg',
  'dramaturgy',
  'writers-room',
  'critique',
  'pitch',
  'variants',
  'bws',
  'best-worst-scaling',
  'punch-up',
  'motif',
  'canon',
  'taste-engine',
  'table-read',
  'otio',
  'pacing',
  'nexus',
  'rrf',
  'storyboard',
  'quest',
  'screenplay',
  'cinematic',
  'marketing',
  'persona',
]);

export interface CompassStdioBackend {
  readonly type: 'stdio';
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly default_timeout: number;
  readonly description: string;
  readonly category: string;
  readonly keywords: readonly string[];
}

export interface CompassGatewayConfig {
  readonly embedding_provider: 'ollama' | 'openai-compatible' | 'hash';
  readonly ollama_url?: string;
  readonly embedding_base_url?: string;
  readonly embedding_model?: string;
  readonly embedding_query_prefix?: string;
  readonly embedding_document_prefix?: string;
  readonly default_top_k: number;
  readonly min_confidence: number;
  readonly hybrid_search: boolean;
  readonly progressive_disclosure: boolean;
  readonly compass_inline_schemas_top_n: number;
  readonly auto_sync: boolean;
  readonly backends: Readonly<Record<string, CompassStdioBackend>>;
}

export interface BuildDramaturgCompassConfigOptions {
  readonly mode?: CompassMode;
  readonly servers?: readonly string[];
  readonly embedder?: CompassEmbedder;
  readonly embedUrl?: string;
  readonly embedModel?: string;
  readonly inlineSchemasTopN?: number;
  readonly provider?: DramaturgCompassProvider;
  readonly workspace?: string;
  readonly allowWrite?: boolean;
  readonly local?: boolean;
  readonly localServerPath?: string;
}

export interface BuildDramaturgCompassClientOptions {
  readonly client?: CompassClient;
  readonly runner?: CompassRunner;
  readonly configPath?: string;
  readonly serverName?: string;
}

export class CompassOptionError extends Error {
  readonly exitCode = 2;

  constructor(message: string) {
    super(message);
    this.name = 'CompassOptionError';
  }
}

export const DRAMATURG_COMPASS_BACKEND: CompassStdioBackend = Object.freeze({
  type: 'stdio',
  command: 'npx',
  args: Object.freeze(['-y', '@mcptoolshop/sensor-dramaturg']),
  env: Object.freeze({}),
  default_timeout: 60.0,
  category: 'creative',
  description:
    'Sensor Dramaturg (11 C3-safe tools across 12 vertical personas for RPG, Marketing, Cinematic, and Screenplay): multi-persona subgraph critique, Active BWS variant pitching with Taste Engine canon veto, C2 inspector punch-ups, motif tracking, Cross-Domain SQLite+RRF Nexus, and Voice Soundboard + OpenTimelineIO table reads.',
  keywords: DRAMATURG_COMPASS_KEYWORDS,
});

function buildBackendCatalog(opts: {
  local: boolean;
  localServerPath?: string;
  provider?: DramaturgCompassProvider;
  workspace?: string;
  allowWrite?: boolean;
}): Record<StudioServerId, CompassStdioBackend> {
  const dramaturgEnv: Record<string, string> = {};
  if (opts.provider) {
    dramaturgEnv.SENSOR_DRAMATURG_PROVIDER = opts.provider;
  }

  const workspaceFlags: string[] = [];
  if (opts.workspace && opts.workspace.trim().length > 0) {
    workspaceFlags.push('--workspace', opts.workspace.trim());
    if (opts.allowWrite) {
      workspaceFlags.push('--allow-write');
    }
  }

  const dramaturgCommand = opts.local ? 'node' : DRAMATURG_COMPASS_BACKEND.command;
  const dramaturgArgs = opts.local
    ? [opts.localServerPath ?? resolvePath('dist', 'cli.js'), ...workspaceFlags]
    : [...DRAMATURG_COMPASS_BACKEND.args, ...workspaceFlags];

  const storyboardArgs = ['-y', '@storyboard-os/mcp', ...workspaceFlags];

  return {
    dramaturg: {
      ...DRAMATURG_COMPASS_BACKEND,
      command: dramaturgCommand,
      args: dramaturgArgs,
      env: dramaturgEnv,
      keywords: [...DRAMATURG_COMPASS_KEYWORDS],
    },
    storyboard: {
      type: 'stdio',
      command: 'npx',
      args: storyboardArgs,
      env: {},
      default_timeout: 30.0,
      category: 'creative',
      description:
        'Storyboard OS (10 C3-safe tools + 4 guided prompts across RPG, Marketing, Cinematic, and Screenplay verticals): bounded subgraph inspection, validation, signals, C4 handoffs, Post-C4 compilers, and contrastive patch proposals.',
      keywords: [
        'storyboard',
        'narrative',
        'quest',
        'screenplay',
        'cinematic',
        'marketing',
        'fountain',
        'fdx',
        'otio',
        'patch',
      ],
    },
    voice: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@mcptoolshop/voice-soundboard-mcp'],
      env: {},
      default_timeout: 30.0,
      category: 'voice',
      description:
        'Voice Soundboard: low-latency neural TTS table-reads, ComedicVoiceDirective v2 synthesis, dialogue cues, and -18 LUFS loudness-normalized playback.',
      keywords: ['tts', 'voice', 'speech', 'speak', 'dialogue', 'soundboard', 'prosody', 'narrate'],
    },
    humor: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@mcptoolshop/sensor-humor'],
      env: opts.provider && opts.provider !== 'deterministic' ? { SENSOR_HUMOR_PROVIDER: opts.provider } : {},
      default_timeout: 60.0,
      category: 'creative',
      description:
        'Sensor Humor (12 comedy & session tools across 6 inhabited characters): writers-room comic timing punch-ups, roasts, banter, and ComedicVoiceDirective v2 prosody.',
      keywords: ['humor', 'comedy', 'sidekick', 'improv', 'roast', 'banter', 'comedic', 'timing'],
    },
    world: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@world-forge/mcp'],
      env: {},
      default_timeout: 30.0,
      category: 'creative',
      description:
        'World Forge (7 pure in-memory tools): 2D/2.5D RPG world scaffolding, 89-rule schema validation, and AI RPG Engine, Godot 4, and UE5 compilation.',
      keywords: ['world', 'world-forge', 'worldbuilding', 'rpg', 'dungeon', 'godot', 'unreal', 'map'],
    },
    intern: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', 'ollama-intern-mcp'],
      env: {},
      default_timeout: 120.0,
      category: 'analysis',
      description:
        'Ollama Intern: local-LLM delegation across instant/workhorse/deep/embed tiers + optional Colab Compute Units.',
      keywords: ['ollama', 'intern', 'local-llm', 'delegate', 'summarize', 'extract', 'rag'],
    },
    jam: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '-p', '@mcptoolshop/ai-jam-sessions', 'ai-jam-sessions-mcp'],
      env: {},
      default_timeout: 60.0,
      category: 'music',
      description:
        'AI Jam Sessions: piano, guitar & vocal synthesis, annotated MIDI songs, CQT spectrograms, and BS.1770-4 LUFS audio QA.',
      keywords: ['music', 'piano', 'guitar', 'midi', 'soundtrack', 'cue', 'lufs', 'singing'],
    },
    knowledge: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '-p', '@mcptoolshop/repo-knowledge', 'rk', 'mcp'],
      env: {},
      default_timeout: 30.0,
      category: 'search',
      description:
        'Repo Knowledge: SQLite + FTS5 relational repository knowledge base, architecture notes, and audit evidence.',
      keywords: ['repo', 'knowledge', 'fts5', 'audit', 'architecture', 'findings', 'inventory'],
    },
    polyglot: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@mcptoolshop/polyglot-mcp'],
      env: {},
      default_timeout: 180.0,
      category: 'translation',
      description:
        'Polyglot MCP: local TranslateGemma multi-language README and Markdown translation.',
      keywords: ['translate', 'translation', 'readme', 'i18n', 'polyglot', 'languages', 'markdown'],
    },
  };
}

export function buildDramaturgCompassConfig(
  options: BuildDramaturgCompassConfigOptions = {},
): CompassGatewayConfig {
  const mode = options.mode ?? 'writers-room';
  if (!(COMPASS_MODES as readonly string[]).includes(mode)) {
    throw new CompassOptionError(
      `Unknown compass --mode "${String(mode)}". Supported: ${COMPASS_MODES.join(', ')}.`,
    );
  }

  const embedder = options.embedder ?? 'ollama';
  if (!(COMPASS_EMBEDDERS as readonly string[]).includes(embedder)) {
    throw new CompassOptionError(
      `Unknown compass --embedder "${String(embedder)}". Supported: ${COMPASS_EMBEDDERS.join(', ')}.`,
    );
  }

  if (
    options.provider !== undefined &&
    !(DRAMATURG_COMPASS_PROVIDERS as readonly string[]).includes(options.provider)
  ) {
    throw new CompassOptionError(
      `Unknown --provider "${String(options.provider)}". Supported: ${DRAMATURG_COMPASS_PROVIDERS.join(', ')}.`,
    );
  }

  const inlineSchemasTopN = options.inlineSchemasTopN ?? 2;
  if (
    !Number.isInteger(inlineSchemasTopN) ||
    inlineSchemasTopN < 0 ||
    inlineSchemasTopN > 10
  ) {
    throw new CompassOptionError(
      `Invalid --inline-schemas "${String(inlineSchemasTopN)}". Expected an integer between 0 and 10.`,
    );
  }

  let selectedIds: StudioServerId[];
  if (options.servers !== undefined) {
    const cleaned = options.servers.map(s => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      throw new CompassOptionError(
        `--servers must list at least one server ID. Available: ${STUDIO_SERVER_IDS.join(', ')}.`,
      );
    }
    selectedIds = [];
    for (const raw of cleaned) {
      if (!(STUDIO_SERVER_IDS as readonly string[]).includes(raw)) {
        throw new CompassOptionError(
          `Unknown studio server "${raw}" in --servers. Available: ${STUDIO_SERVER_IDS.join(', ')}.`,
        );
      }
      const typed = raw as StudioServerId;
      if (!selectedIds.includes(typed)) selectedIds.push(typed);
    }
  } else if (mode === 'solo') {
    selectedIds = ['dramaturg'];
  } else if (mode === 'writers-room') {
    selectedIds = ['dramaturg', 'storyboard', 'voice', 'humor'];
  } else if (mode === 'creative-worlds') {
    selectedIds = ['dramaturg', 'storyboard', 'world', 'voice', 'intern'];
  } else {
    selectedIds = [...STUDIO_SERVER_IDS];
  }

  const catalog = buildBackendCatalog({
    local: Boolean(options.local),
    localServerPath: options.localServerPath,
    provider: options.provider,
    workspace: options.workspace,
    allowWrite: options.allowWrite,
  });

  const backends: Record<string, CompassStdioBackend> = {};
  for (const id of selectedIds) {
    backends[id] = catalog[id];
  }

  const base = {
    default_top_k: 6,
    min_confidence: 0.25,
    hybrid_search: true,
    progressive_disclosure: true,
    compass_inline_schemas_top_n: inlineSchemasTopN,
    auto_sync: true,
    backends,
  };

  if (embedder === 'ollama') {
    return {
      embedding_provider: 'ollama',
      ollama_url: options.embedUrl ?? 'http://localhost:11434',
      embedding_model: options.embedModel ?? 'nomic-embed-text',
      ...base,
    };
  }
  if (embedder === 'npu') {
    return {
      embedding_provider: 'ollama',
      ollama_url: options.embedUrl ?? 'http://127.0.0.1:11491',
      embedding_model: options.embedModel ?? 'bge-base-en-v1.5',
      embedding_query_prefix: '',
      embedding_document_prefix: '',
      ...base,
    };
  }
  if (embedder === 'openai-compatible') {
    return {
      embedding_provider: 'openai-compatible',
      embedding_base_url: options.embedUrl ?? 'http://127.0.0.1:1234',
      embedding_model: options.embedModel ?? 'text-embedding-3-small',
      ...base,
    };
  }
  return {
    embedding_provider: 'hash',
    ...base,
  };
}

export function buildDramaturgCompassClientConfig(
  options: BuildDramaturgCompassClientOptions = {},
): Record<string, unknown> {
  const client = options.client ?? 'claude';
  if (!(COMPASS_CLIENTS as readonly string[]).includes(client)) {
    throw new CompassOptionError(
      `Unknown --client "${String(client)}". Supported: ${COMPASS_CLIENTS.join(', ')}.`,
    );
  }

  const runner = options.runner ?? 'npx';
  if (!(COMPASS_RUNNERS as readonly string[]).includes(runner)) {
    throw new CompassOptionError(
      `Unknown --runner "${String(runner)}". Supported: ${COMPASS_RUNNERS.join(', ')}.`,
    );
  }

  const configPath =
    options.configPath && options.configPath.trim().length > 0
      ? options.configPath.trim()
      : './compass_config.json';
  const serverName =
    options.serverName && options.serverName.trim().length > 0
      ? options.serverName.trim()
      : 'tool-compass';

  let serverEntry: Record<string, unknown>;
  if (runner === 'npx') {
    serverEntry = {
      command: 'npx',
      args: ['-y', '@mcptoolshop/tool-compass', 'serve'],
      env: { TOOL_COMPASS_CONFIG: configPath },
    };
  } else if (runner === 'uvx') {
    serverEntry = {
      command: 'uvx',
      args: ['tool-compass', 'serve'],
      env: { TOOL_COMPASS_CONFIG: configPath },
    };
  } else if (runner === 'python') {
    serverEntry = {
      command: 'tool-compass',
      args: ['serve'],
      env: { TOOL_COMPASS_CONFIG: configPath },
    };
  } else {
    serverEntry = {
      command: 'docker',
      args: [
        'run',
        '--rm',
        '-i',
        '-v',
        `${configPath}:/app/compass_config.json:ro`,
        '-e',
        'TOOL_COMPASS_CONFIG=/app/compass_config.json',
        'ghcr.io/mcp-tool-shop-org/tool-compass:gateway',
      ],
    };
  }

  const serversBlock = { [serverName]: serverEntry };
  if (client === 'vscode') {
    return { mcp: { servers: serversBlock } };
  }
  return { mcpServers: serversBlock };
}

export const COMPASS_HELP_TEXT = `Usage:
  sensor-dramaturg compass [options]

Emit a Tool Compass (v2.6.4+) progressive MCP gateway manifest (or MCP client
snippet when --client is set) to stdout (printed, never written).

Options:
  --mode <writers-room|creative-worlds|solo|full-studio>  Preset bundle (default: writers-room)
  --servers <id1,id2,...>                                 Explicit subset (${STUDIO_SERVER_IDS.join(', ')})
  --embedder <ollama|npu|openai-compatible|hash>          Embedding backend (default: ollama; npu uses 127.0.0.1:11491)
  --embed-url <url>                                       Override embedding endpoint URL
  --embed-model <model>                                   Override embedding model name
  --inline-schemas <0..10>                                Top-N matches with inlined schemas (default: 2)
  --provider <deterministic|ollama|neon|colab>            Set SENSOR_DRAMATURG_PROVIDER on dramaturg backend
  --workspace <dir>                                       Pass --workspace <dir> to dramaturg & storyboard backends
  --allow-write                                           Pass --allow-write when --workspace is set
  --local                                                 Point dramaturg backend at local dist/cli.js
  --local-server-path <path>                              Explicit path to local cli.js (implies --local)
  --client <claude|antigravity|cursor|vscode>             Emit MCP client snippet instead of gateway config
  --runner <npx|uvx|python|docker>                        Tool Compass launcher for --client (default: npx)
  --config-path <path>                                    TOOL_COMPASS_CONFIG path for --client (default: ./compass_config.json)
  --server-name <name>                                    Server key for --client (default: tool-compass)
  -h, --help                                              Show this help text and exit 0`;

export function runCompassCliArgs(argv: readonly string[]): {
  action: 'compass' | 'help' | 'error';
  message: string;
  exitCode: number;
} {
  let mode: CompassMode | undefined;
  let servers: string[] | undefined;
  let embedder: CompassEmbedder | undefined;
  let embedUrl: string | undefined;
  let embedModel: string | undefined;
  let inlineSchemasTopN: number | undefined;
  let provider: DramaturgCompassProvider | undefined;
  let workspace: string | undefined;
  let allowWrite = false;
  let local = false;
  let localServerPath: string | undefined;
  let client: CompassClient | undefined;
  let runner: CompassRunner | undefined;
  let configPath: string | undefined;
  let serverName: string | undefined;

  const takeValue = (flag: string, index: number): string => {
    const next = argv[index + 1];
    if (next === undefined || next.startsWith('-')) {
      throw new CompassOptionError(`Missing value for ${flag}.`);
    }
    return next;
  };

  try {
    for (let i = 0; i < argv.length; i += 1) {
      const arg = argv[i];
      if (!arg) continue;
      if (arg === '--help' || arg === '-h') {
        return { action: 'help', message: COMPASS_HELP_TEXT, exitCode: 0 };
      }
      if (arg === '--local') {
        local = true;
      } else if (arg === '--allow-write') {
        allowWrite = true;
      } else if (arg === '--local-server-path') {
        localServerPath = takeValue(arg, i);
        local = true;
        i += 1;
      } else if (arg === '--workspace') {
        workspace = takeValue(arg, i);
        i += 1;
      } else if (arg === '--mode') {
        mode = takeValue(arg, i) as CompassMode;
        i += 1;
      } else if (arg === '--servers') {
        servers = takeValue(arg, i).split(',');
        i += 1;
      } else if (arg === '--embedder') {
        embedder = takeValue(arg, i) as CompassEmbedder;
        i += 1;
      } else if (arg === '--embed-url') {
        embedUrl = takeValue(arg, i);
        i += 1;
      } else if (arg === '--embed-model') {
        embedModel = takeValue(arg, i);
        i += 1;
      } else if (arg === '--inline-schemas') {
        const raw = takeValue(arg, i).trim();
        i += 1;
        let validInt = raw.length > 0;
        for (let k = 0; k < raw.length; k++) {
          const code = raw.charCodeAt(k);
          if (k === 0 && code === 45) {
            validInt = raw.length > 1;
          } else if (code < 48 || code > 57) {
            validInt = false;
            break;
          }
        }
        if (!validInt) {
          throw new CompassOptionError(
            `Invalid --inline-schemas "${raw}". Expected an integer between 0 and 10.`,
          );
        }
        inlineSchemasTopN = Number.parseInt(raw, 10);
      } else if (arg === '--provider') {
        provider = takeValue(arg, i) as DramaturgCompassProvider;
        i += 1;
      } else if (arg === '--client') {
        client = takeValue(arg, i) as CompassClient;
        i += 1;
      } else if (arg === '--runner') {
        runner = takeValue(arg, i) as CompassRunner;
        i += 1;
      } else if (arg === '--config-path') {
        configPath = takeValue(arg, i);
        i += 1;
      } else if (arg === '--server-name') {
        serverName = takeValue(arg, i);
        i += 1;
      } else {
        throw new CompassOptionError(
          `Unknown compass flag "${arg}". Run "sensor-dramaturg compass --help" for usage.`,
        );
      }
    }

    const gatewayConfig = buildDramaturgCompassConfig({
      mode,
      servers,
      embedder,
      embedUrl,
      embedModel,
      inlineSchemasTopN,
      provider,
      workspace,
      allowWrite,
      local,
      localServerPath,
    });

    const payload = client
      ? buildDramaturgCompassClientConfig({
          client,
          runner,
          configPath,
          serverName,
        })
      : gatewayConfig;

    return {
      action: 'compass',
      message: JSON.stringify(payload, null, 2),
      exitCode: 0,
    };
  } catch (err) {
    if (err instanceof CompassOptionError) {
      return {
        action: 'error',
        message: `sensor-dramaturg: ${err.message}`,
        exitCode: err.exitCode,
      };
    }
    throw err;
  }
}
