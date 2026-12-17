#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { assertLocalOnlyOllamaConfig, getOllamaHost, getOllamaModel } from './ollama.js';
import { createSensorDramaturgServer } from './server.js';
import { VERSION } from './version.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--version') || args.includes('-v')) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(
      `sensor-dramaturg v${VERSION} — Evidence-grounded creative dramaturg MCP sidekick for Storyboard OS\n\n` +
        `Usage:\n` +
        `  sensor-dramaturg               Start stdio MCP server (8 C3-safe tools, 12 vertical personas)\n` +
        `  sensor-dramaturg --version     Print version and exit 0\n` +
        `  sensor-dramaturg --help        Print help and exit 0\n\n` +
        `Environment:\n` +
        `  SENSOR_DRAMATURG_PROVIDER      deterministic (default) | ollama\n` +
        `  SENSOR_DRAMATURG_OLLAMA_HOST   Local loopback Ollama URL (default: http://127.0.0.1:11434)\n` +
        `  SENSOR_DRAMATURG_MODEL         Local Ollama model tag (default: qwen2.5:7b; :cloud tags forbidden)\n`,
    );
    return;
  }

  assertLocalOnlyOllamaConfig(getOllamaHost(), getOllamaModel());
  const server = createSensorDramaturgServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(err => {
  process.stderr.write(
    `[sensor-dramaturg] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`,
  );
  process.exit(1);
});
