#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { runCompassCliArgs } from './compass.js';
import { assertLocalOnlyOllamaConfig, getOllamaHost, getOllamaModel } from './ollama.js';
import { shutdownColabIfOwned } from './providers/colab.js';
import { getProvider } from './providers/config.js';
import { createSensorDramaturgServer } from './server.js';
import { VERSION } from './version.js';

export const CLI_HELP_TEXT =
  `sensor-dramaturg v${VERSION} — Evidence-grounded creative dramaturg MCP sidekick for Storyboard OS\n\n` +
  `Usage:\n` +
  `  sensor-dramaturg [options]            Start stdio MCP server (11 C3-safe tools, 12 vertical personas)\n` +
  `  sensor-dramaturg compass [options]    Emit Tool Compass (v2.6.4+) gateway or MCP client JSON\n` +
  `  sensor-dramaturg --version            Print version and exit 0\n` +
  `  sensor-dramaturg --help               Print help and exit 0\n\n` +
  `Server Options:\n` +
  `  --workspace <dir>                     Confine Dramaturg Nexus (.dramaturg-nexus/nexus.sqlite) to <dir>\n` +
  `  --allow-write                         Permit dramaturg_nexus_ingest to write inside --workspace\n\n` +
  `Environment:\n` +
  `  SENSOR_DRAMATURG_PROVIDER             deterministic (default) | ollama | neon (gemini) | colab\n` +
  `  SENSOR_DRAMATURG_MODEL                Model ID (qwen2.5:7b | gemini-4-neon | gemini-4-carbon | qwen2.5:14b)\n` +
  `  SENSOR_DRAMATURG_EMBEDDER             auto (default) | npu | ollama | neon | none\n` +
  `  SENSOR_DRAMATURG_OLLAMA_HOST          Local loopback Ollama URL (default: http://127.0.0.1:11434)\n` +
  `  GEMINI_API_KEY / GOOGLE_API_KEY       Google Gemini API key when SENSOR_DRAMATURG_PROVIDER=neon\n` +
  `  SENSOR_DRAMATURG_WORKSPACE            Default workspace directory for Dramaturg Nexus\n`;

export interface ParsedServerCliResult {
  readonly kind: 'serve' | 'print' | 'error';
  readonly output?: string;
  readonly exitCode: number;
  readonly workspaceRoot?: string;
  readonly allowWrite?: boolean;
}

export function parseCliStartupArgs(argv: readonly string[]): ParsedServerCliResult {
  if (argv[0] === 'compass') {
    const res = runCompassCliArgs(argv.slice(1));
    return {
      kind: res.action === 'error' ? 'error' : 'print',
      output: `${res.message}\n`,
      exitCode: res.exitCode,
    };
  }

  let workspaceRoot: string | undefined;
  let allowWrite = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg) continue;
    if (arg === '--version' || arg === '-v') {
      return { kind: 'print', output: `${VERSION}\n`, exitCode: 0 };
    }
    if (arg === '--help' || arg === '-h') {
      return { kind: 'print', output: CLI_HELP_TEXT, exitCode: 0 };
    }
    if (arg === '--allow-write') {
      allowWrite = true;
    } else if (arg === '--workspace') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        return {
          kind: 'error',
          output: '[sensor-dramaturg] Missing directory value for --workspace.\n',
          exitCode: 2,
        };
      }
      workspaceRoot = next;
      i += 1;
    } else {
      return {
        kind: 'error',
        output: `[sensor-dramaturg] Unknown CLI option "${arg}". Run "sensor-dramaturg --help" for usage.\n`,
        exitCode: 2,
      };
    }
  }

  return {
    kind: 'serve',
    exitCode: 0,
    workspaceRoot,
    allowWrite,
  };
}

export async function runCli(argv = process.argv.slice(2)): Promise<number> {
  const parsed = parseCliStartupArgs(argv);
  if (parsed.kind === 'print') {
    process.stdout.write(parsed.output ?? '');
    return parsed.exitCode;
  }
  if (parsed.kind === 'error') {
    process.stderr.write(parsed.output ?? '');
    return parsed.exitCode;
  }

  const provider = getProvider();
  // Always guard local Ollama host against `:cloud` / `ollama.com` spend; only check model tag when ollama is active.
  assertLocalOnlyOllamaConfig(
    getOllamaHost(),
    provider === 'ollama' ? getOllamaModel() : 'qwen2.5:7b',
  );

  const server = createSensorDramaturgServer({
    workspaceRoot: parsed.workspaceRoot,
    allowWrite: parsed.allowWrite,
  });

  const teardown = () => {
    void shutdownColabIfOwned().finally(() => {
      process.exit(0);
    });
  };
  process.once('SIGINT', teardown);
  process.once('SIGTERM', teardown);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  return 0;
}

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return entry.endsWith('cli.js') || entry.endsWith('cli.ts');
  }
}

/* v8 ignore start */
if (isDirectExecution()) {
  runCli().then(
    code => {
      if (code !== 0) process.exit(code);
    },
    err => {
      process.stderr.write(
        `[sensor-dramaturg] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`,
      );
      process.exit(1);
    },
  );
}
/* v8 ignore stop */
