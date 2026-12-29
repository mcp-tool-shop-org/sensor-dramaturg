// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_TEARDOWN_HARD_EXIT_MS,
  attachStdioLifecycle,
  parseCliStartupArgs,
  runCli,
  type StdioLifecycleHandle,
} from './cli.js';
import {
  InspectedSubgraphSchema,
  type InspectedSubgraphInput,
} from './contracts/boundary.js';
import {
  DRAMATURG_PERSONAS,
  createSensorDramaturgServer,
  resetColabStateForTest,
  resetDramaturgSession,
  resetProviderCircuitsForTest,
  runStructuredDramaturgPrompt,
  setColabExecutorForTest,
} from './index.js';

const CLOUD_GEN_TOOLS = [
  'dramaturg_status',
  'dramaturg_critique_subgraph',
  'dramaturg_pitch_variants',
  'dramaturg_punch_up_inspector',
  'dramaturg_canon_check',
] as const;

const CLOUD_EMBED_TOOLS = [
  'dramaturg_nexus_ingest',
  'dramaturg_nexus_query',
] as const;

const ALWAYS_LOCAL_TOOLS = [
  'dramaturg_mode_set',
  'dramaturg_mode_get',
  'dramaturg_motif_track',
  'dramaturg_table_read',
] as const;

function makeSubgraph(): InspectedSubgraphInput {
  return {
    projectId: 'proj-cli-contracts',
    domainId: 'rpg',
    canonicalBoardDigest: '0123456789abcdef',
    focusFrameIds: ['f-1'],
    frames: [
      {
        role: 'focus',
        frame: {
          id: 'f-1',
          type: 'choice',
          title: 'Harbour Sluice Gate',
          summary: 'Maren decides whether to flood the lower dock.',
          content: { stakes: 'Irreversible harbour flooding' },
          customExtensionField: 'preserved-by-loose-schema',
        },
      },
    ],
    connections: [],
  };
}

describe('CLI allowWrite env fallback, stdio lifecycle teardown, mode_get guard, dynamic openWorldHint sync & Zod subgraph contracts', () => {
  const savedEnv: Record<string, string | undefined> = {};
  const envKeys = [
    'SENSOR_DRAMATURG_PROVIDER',
    'SENSOR_DRAMATURG_MODEL',
    'SENSOR_DRAMATURG_EMBEDDER',
    'SENSOR_DRAMATURG_WORKSPACE',
    'SENSOR_DRAMATURG_ALLOW_WRITE',
    'SENSOR_DRAMATURG_COLAB_AUTO_START',
    'SENSOR_DRAMATURG_COLAB_STOP_ON_EXIT',
    'GEMINI_API_KEY',
    'GOOGLE_API_KEY',
  ];

  beforeEach(() => {
    for (const k of envKeys) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    resetDramaturgSession();
    resetProviderCircuitsForTest();
    setColabExecutorForTest(null);
    resetColabStateForTest();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    setColabExecutorForTest(null);
    resetColabStateForTest();
  });

  describe('[P2 cdf503c3] CLI allowWrite env fallback and dramaturg_status alignment', () => {
    it('leaves allowWrite undefined unless --allow-write is explicitly passed', () => {
      const wsDir = mkdtempSync(join(tmpdir(), 'dramaturg-cli-args-'));
      try {
        const defaultParsed = parseCliStartupArgs([]);
        expect(defaultParsed.kind).toBe('serve');
        expect(defaultParsed.allowWrite).toBeUndefined();

        const wsOnly = parseCliStartupArgs(['--workspace', wsDir]);
        expect(wsOnly.kind).toBe('serve');
        expect(wsOnly.workspaceRoot).toBe(wsDir);
        expect(wsOnly.allowWrite).toBeUndefined();

        const explicitWrite = parseCliStartupArgs(['--workspace', wsDir, '--allow-write']);
        expect(explicitWrite.kind).toBe('serve');
        expect(explicitWrite.allowWrite).toBe(true);
      } finally {
        rmSync(wsDir, { recursive: true, force: true });
      }
    });

    it('honors SENSOR_DRAMATURG_ALLOW_WRITE=true when --allow-write is omitted while respecting explicit allowWrite: false and --allow-write', async () => {
      const wsDir = mkdtempSync(join(tmpdir(), 'dramaturg-env-write-'));
      try {
        process.env.SENSOR_DRAMATURG_EMBEDDER = 'none';
        process.env.SENSOR_DRAMATURG_ALLOW_WRITE = 'true';

        // 1. CLI startup without --allow-write falls back to SENSOR_DRAMATURG_ALLOW_WRITE=true
        const parsed = parseCliStartupArgs(['--workspace', wsDir]);
        expect(parsed.allowWrite).toBeUndefined();

        const envServer = createSensorDramaturgServer({
          workspaceRoot: parsed.workspaceRoot,
          allowWrite: parsed.allowWrite,
        });
        const [ct1, st1] = InMemoryTransport.createLinkedPair();
        const c1 = new Client({ name: 'env-write-client', version: '1.0.0' });
        await Promise.all([envServer.connect(st1), c1.connect(ct1)]);

        try {
          const status = await c1.callTool({ name: 'dramaturg_status', arguments: {} });
          expect(status.isError).toBeFalsy();
          expect(
            (status.structuredContent as { workspace: { configured: boolean; allowWrite: boolean } })
              .workspace,
          ).toMatchObject({ configured: true, allowWrite: true });

          const ingest = await c1.callTool({
            name: 'dramaturg_nexus_ingest',
            arguments: { subgraph: makeSubgraph() },
          });
          expect(ingest.isError).toBeFalsy();
          expect((ingest.structuredContent as { dryRun: boolean }).dryRun).toBe(false);
          expect(existsSync(join(wsDir, '.dramaturg-nexus', 'nexus.sqlite'))).toBe(true);
        } finally {
          await c1.close();
          await envServer.close();
        }

        // 2. Explicit allowWrite: false still overrides SENSOR_DRAMATURG_ALLOW_WRITE=true
        const lockedServer = createSensorDramaturgServer({
          workspaceRoot: wsDir,
          allowWrite: false,
        });
        const [ct2, st2] = InMemoryTransport.createLinkedPair();
        const c2 = new Client({ name: 'locked-client', version: '1.0.0' });
        await Promise.all([lockedServer.connect(st2), c2.connect(ct2)]);

        try {
          const status = await c2.callTool({ name: 'dramaturg_status', arguments: {} });
          expect(
            (status.structuredContent as { workspace: { allowWrite: boolean } }).workspace
              .allowWrite,
          ).toBe(false);

          const blocked = await c2.callTool({
            name: 'dramaturg_nexus_ingest',
            arguments: { subgraph: makeSubgraph() },
          });
          expect(blocked.isError).toBe(true);
          expect(
            (blocked.structuredContent as { error: { code: string } }).error.code,
          ).toBe('WORKSPACE_WRITE_DISABLED');
        } finally {
          await c2.close();
          await lockedServer.close();
        }

        // 3. Explicit --allow-write works even when SENSOR_DRAMATURG_ALLOW_WRITE is unset
        delete process.env.SENSOR_DRAMATURG_ALLOW_WRITE;
        const flagParsed = parseCliStartupArgs(['--workspace', wsDir, '--allow-write']);
        expect(flagParsed.allowWrite).toBe(true);

        const flagServer = createSensorDramaturgServer({
          workspaceRoot: flagParsed.workspaceRoot,
          allowWrite: flagParsed.allowWrite,
        });
        const [ct3, st3] = InMemoryTransport.createLinkedPair();
        const c3 = new Client({ name: 'flag-write-client', version: '1.0.0' });
        await Promise.all([flagServer.connect(st3), c3.connect(ct3)]);

        try {
          const status = await c3.callTool({ name: 'dramaturg_status', arguments: {} });
          expect(
            (status.structuredContent as { workspace: { allowWrite: boolean } }).workspace
              .allowWrite,
          ).toBe(true);
        } finally {
          await c3.close();
          await flagServer.close();
        }
      } finally {
        rmSync(wsDir, { recursive: true, force: true });
      }
    });

    it('aligns unconfigured workspace allowWrite reporting in dramaturg_status with SENSOR_DRAMATURG_ALLOW_WRITE', async () => {
      process.env.SENSOR_DRAMATURG_ALLOW_WRITE = 'true';
      const envUnconfigured = createSensorDramaturgServer({});
      const [ct1, st1] = InMemoryTransport.createLinkedPair();
      const c1 = new Client({ name: 'unconfigured-env', version: '1.0.0' });
      await Promise.all([envUnconfigured.connect(st1), c1.connect(ct1)]);
      try {
        const res = await c1.callTool({ name: 'dramaturg_status', arguments: {} });
        expect(
          (res.structuredContent as { workspace: { configured: boolean; allowWrite: boolean } })
            .workspace,
        ).toMatchObject({ configured: false, allowWrite: true });
      } finally {
        await c1.close();
        await envUnconfigured.close();
      }

      const explicitFalse = createSensorDramaturgServer({ allowWrite: false });
      const [ct2, st2] = InMemoryTransport.createLinkedPair();
      const c2 = new Client({ name: 'unconfigured-false', version: '1.0.0' });
      await Promise.all([explicitFalse.connect(st2), c2.connect(ct2)]);
      try {
        const res = await c2.callTool({ name: 'dramaturg_status', arguments: {} });
        expect(
          (res.structuredContent as { workspace: { configured: boolean; allowWrite: boolean } })
            .workspace,
        ).toMatchObject({ configured: false, allowWrite: false });
      } finally {
        await c2.close();
        await explicitFalse.close();
      }
    });
  });

  describe('[P2 cdf503c3] Dynamic openWorldHint sync on dramaturg_mode_set', () => {
    it('syncs openWorldHint across all 7 cloud tools on forceLocalOnly toggles, preserves other annotations, keeps 4 local tools false, and emits exactly 1 list_changed notification per toggle', async () => {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.GEMINI_API_KEY = 'dummy-key-for-hints';

      const server = createSensorDramaturgServer();
      const [ct, st] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'hint-sync-client', version: '1.0.0' });

      let listChangedCount = 0;
      client.setNotificationHandler(ToolListChangedNotificationSchema, () => {
        listChangedCount += 1;
      });

      await Promise.all([server.connect(st), client.connect(ct)]);

      try {
        const initialTools = (await client.listTools()).tools;
        const initialByName = new Map(initialTools.map(t => [t.name, t]));
        expect(initialTools).toHaveLength(11);

        // Initial cloud state (neon + auto embedder -> all 7 cloud tools openWorldHint: true)
        for (const name of [...CLOUD_GEN_TOOLS, ...CLOUD_EMBED_TOOLS]) {
          expect(initialByName.get(name)?.annotations?.openWorldHint).toBe(true);
        }
        for (const name of ALWAYS_LOCAL_TOOLS) {
          expect(initialByName.get(name)?.annotations?.openWorldHint).toBe(false);
        }

        // Toggle 1: forceLocalOnly: false -> true
        const lockRes = await client.callTool({
          name: 'dramaturg_mode_set',
          arguments: { forceLocalOnly: true },
        });
        expect(lockRes.isError).toBeFalsy();
        // Yield a tick so notifications are delivered
        await new Promise(resolve => setTimeout(resolve, 15));
        expect(listChangedCount).toBe(1);

        const localTools = (await client.listTools()).tools;
        const localByName = new Map(localTools.map(t => [t.name, t]));
        for (const name of [...CLOUD_GEN_TOOLS, ...CLOUD_EMBED_TOOLS, ...ALWAYS_LOCAL_TOOLS]) {
          expect(localByName.get(name)?.annotations?.openWorldHint).toBe(false);
          // Preserve all other annotation fields verbatim
          const before = initialByName.get(name)?.annotations;
          const after = localByName.get(name)?.annotations;
          expect(after?.title).toBe(before?.title);
          expect(after?.readOnlyHint).toBe(before?.readOnlyHint);
          expect(after?.destructiveHint).toBe(before?.destructiveHint);
          expect(after?.idempotentHint).toBe(before?.idempotentHint);
        }

        // No-op toggle (true -> true) must not emit redundant list_changed
        await client.callTool({
          name: 'dramaturg_mode_set',
          arguments: { forceLocalOnly: true },
        });
        await new Promise(resolve => setTimeout(resolve, 15));
        expect(listChangedCount).toBe(1);

        // Toggle 2: forceLocalOnly: true -> false
        await client.callTool({
          name: 'dramaturg_mode_set',
          arguments: { forceLocalOnly: false },
        });
        await new Promise(resolve => setTimeout(resolve, 15));
        expect(listChangedCount).toBe(2);

        const restoredTools = (await client.listTools()).tools;
        const restoredByName = new Map(restoredTools.map(t => [t.name, t]));
        for (const name of [...CLOUD_GEN_TOOLS, ...CLOUD_EMBED_TOOLS]) {
          expect(restoredByName.get(name)?.annotations?.openWorldHint).toBe(true);
        }
        for (const name of ALWAYS_LOCAL_TOOLS) {
          expect(restoredByName.get(name)?.annotations?.openWorldHint).toBe(false);
        }

        // Toggle 3: forceLocalOnly: false -> true again
        await client.callTool({
          name: 'dramaturg_mode_set',
          arguments: { forceLocalOnly: true },
        });
        await new Promise(resolve => setTimeout(resolve, 15));
        expect(listChangedCount).toBe(3);

        const relockedTools = (await client.listTools()).tools;
        for (const name of [...CLOUD_GEN_TOOLS, ...CLOUD_EMBED_TOOLS, ...ALWAYS_LOCAL_TOOLS]) {
          expect(
            relockedTools.find(t => t.name === name)?.annotations?.openWorldHint,
          ).toBe(false);
        }
      } finally {
        await client.close();
        await server.close();
      }
    });

    it('distinguishes cloud-gen vs cloud-embed tools (colab provider with local embedder) and does not throw when unconnected', async () => {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'colab';
      process.env.SENSOR_DRAMATURG_EMBEDDER = 'npu';

      const server = createSensorDramaturgServer();
      const [ct, st] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'colab-hint-client', version: '1.0.0' });
      await Promise.all([server.connect(st), client.connect(ct)]);

      try {
        const before = new Map((await client.listTools()).tools.map(t => [t.name, t]));
        for (const name of CLOUD_GEN_TOOLS) {
          expect(before.get(name)?.annotations?.openWorldHint).toBe(true);
        }
        for (const name of [...CLOUD_EMBED_TOOLS, ...ALWAYS_LOCAL_TOOLS]) {
          expect(before.get(name)?.annotations?.openWorldHint).toBe(false);
        }

        await client.callTool({ name: 'dramaturg_mode_set', arguments: { forceLocalOnly: true } });
        const locked = new Map((await client.listTools()).tools.map(t => [t.name, t]));
        for (const name of CLOUD_GEN_TOOLS) {
          expect(locked.get(name)?.annotations?.openWorldHint).toBe(false);
        }

        await client.callTool({ name: 'dramaturg_mode_set', arguments: { forceLocalOnly: false } });
        const unlocked = new Map((await client.listTools()).tools.map(t => [t.name, t]));
        for (const name of CLOUD_GEN_TOOLS) {
          expect(unlocked.get(name)?.annotations?.openWorldHint).toBe(true);
        }
        for (const name of CLOUD_EMBED_TOOLS) {
          expect(unlocked.get(name)?.annotations?.openWorldHint).toBe(false);
        }
      } finally {
        await client.close();
        await server.close();
      }

      // Unconnected server: calling sendToolListChanged and mode_set handler directly must not throw
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.SENSOR_DRAMATURG_EMBEDDER = 'neon';
      const unconnectedServer = createSensorDramaturgServer();
      expect(unconnectedServer.isConnected()).toBe(false);
      const registeredTools = (
        unconnectedServer as unknown as {
          _registeredTools: Record<
            string,
            {
              annotations?: { openWorldHint?: boolean };
              handler: (args: Record<string, unknown>, extra: unknown) => Promise<unknown>;
            }
          >;
        }
      )._registeredTools;

      await expect(
        registeredTools.dramaturg_mode_set.handler({ forceLocalOnly: true }, {}),
      ).resolves.toMatchObject({
        structuredContent: { ok: true },
      });
      for (const name of [...CLOUD_GEN_TOOLS, ...CLOUD_EMBED_TOOLS]) {
        expect(registeredTools[name].annotations?.openWorldHint).toBe(false);
      }
      await expect(
        registeredTools.dramaturg_mode_set.handler({ forceLocalOnly: false }, {}),
      ).resolves.toMatchObject({
        structuredContent: { ok: true },
      });
      for (const name of [...CLOUD_GEN_TOOLS, ...CLOUD_EMBED_TOOLS]) {
        expect(registeredTools[name].annotations?.openWorldHint).toBe(true);
      }
    });
  });

  describe('[P1 4f43139e] Idempotent stdio EOF / signal lifecycle teardown', () => {
    it.each(['stdin-end', 'stdin-close', 'transport-onclose', 'SIGINT', 'SIGTERM'] as const)(
      'calls onTeardown and server.close() exactly once on %s even when followed by duplicate triggers',
      async trigger => {
        const stdin = new EventEmitter();
        const signalTarget = new EventEmitter();
        const callOrder: string[] = [];
        const stdoutSpy = vi.spyOn(process.stdout, 'write');

        const prevOnClose = vi.fn(() => callOrder.push('prevOnClose'));
        const transport: { onclose?: () => void } = { onclose: prevOnClose };
        const server = {
          close: vi.fn(async () => {
            callOrder.push('server.close');
          }),
        };
        const onTeardown = vi.fn(async () => {
          callOrder.push('shutdownColab');
        });
        const exitSpy = vi.fn();

        const handle = attachStdioLifecycle({
          server,
          transport,
          onTeardown,
          stdin,
          signalTarget,
          exit: exitSpy,
        });

        expect(DEFAULT_TEARDOWN_HARD_EXIT_MS).toBe(4_000);
        expect(handle.isClosing()).toBe(false);

        if (trigger === 'stdin-end') {
          stdin.emit('end');
          stdin.emit('close');
          signalTarget.emit('SIGINT');
          signalTarget.emit('SIGTERM');
          transport.onclose?.();
        } else if (trigger === 'stdin-close') {
          stdin.emit('close');
          stdin.emit('end');
        } else if (trigger === 'transport-onclose') {
          transport.onclose?.();
          stdin.emit('end');
        } else if (trigger === 'SIGINT') {
          signalTarget.emit('SIGINT');
          signalTarget.emit('SIGTERM');
        } else {
          signalTarget.emit('SIGTERM');
          signalTarget.emit('SIGINT');
        }

        await handle.teardown();
        expect(handle.isClosing()).toBe(true);
        expect(onTeardown).toHaveBeenCalledTimes(1);
        expect(server.close).toHaveBeenCalledTimes(1);
        expect(exitSpy).toHaveBeenCalledTimes(1);
        expect(exitSpy).toHaveBeenCalledWith(0);
        expect(stdoutSpy).not.toHaveBeenCalled();

        // Listeners detached after teardown
        expect(stdin.listenerCount('end')).toBe(0);
        expect(stdin.listenerCount('close')).toBe(0);
        expect(signalTarget.listenerCount('SIGINT')).toBe(0);
        expect(signalTarget.listenerCount('SIGTERM')).toBe(0);
        expect(transport.onclose).toBe(prevOnClose);

        // Shutdown ran before server.close
        expect(callOrder.indexOf('shutdownColab')).toBeLessThan(
          callOrder.indexOf('server.close'),
        );
      },
    );

    it('detaches cleanly without invoking teardown or process.exit(), and enforces bounded hard-exit timeout', async () => {
      const stdin = new EventEmitter();
      const signalTarget = new EventEmitter();
      const origOnClose = vi.fn();
      const transport: { onclose?: () => void } = { onclose: origOnClose };
      const server = { close: vi.fn(async () => undefined) };
      const onTeardown = vi.fn(async () => undefined);
      const exitSpy = vi.fn();

      const handle = attachStdioLifecycle({
        server,
        transport,
        onTeardown,
        stdin,
        signalTarget,
        exit: exitSpy,
      });

      handle.detach();
      expect(stdin.listenerCount('end')).toBe(0);
      expect(stdin.listenerCount('close')).toBe(0);
      expect(signalTarget.listenerCount('SIGINT')).toBe(0);
      expect(signalTarget.listenerCount('SIGTERM')).toBe(0);
      expect(transport.onclose).toBe(origOnClose);

      stdin.emit('end');
      signalTarget.emit('SIGINT');
      expect(onTeardown).not.toHaveBeenCalled();
      expect(server.close).not.toHaveBeenCalled();
      expect(exitSpy).not.toHaveBeenCalled();

      // Bounded hard-exit timeout fires once even if onTeardown hangs
      let releaseHang!: () => void;
      const hangPromise = new Promise<void>(resolve => {
        releaseHang = resolve;
      });
      const timeoutExit = vi.fn();
      const hangServer = { close: vi.fn(async () => undefined) };
      const hangHandle = attachStdioLifecycle({
        server: hangServer,
        onTeardown: () => hangPromise,
        stdin: new EventEmitter(),
        signalTarget: new EventEmitter(),
        exit: timeoutExit,
        hardExitTimeoutMs: 35,
      });

      const p = hangHandle.teardown();
      await new Promise(resolve => setTimeout(resolve, 75));
      expect(timeoutExit).toHaveBeenCalledTimes(1);
      expect(timeoutExit).toHaveBeenCalledWith(0);

      releaseHang();
      await p;
      // Still only 1 exit call after the hung promise eventually resolves
      expect(timeoutExit).toHaveBeenCalledTimes(1);
      expect(hangServer.close).toHaveBeenCalledTimes(1);
    });

    it('still closes server and exits cleanly when onTeardown throws', async () => {
      const server = { close: vi.fn(async () => undefined) };
      const exitSpy = vi.fn();
      const handle = attachStdioLifecycle({
        server,
        onTeardown: async () => {
          throw new Error('colab teardown failure');
        },
        stdin: new EventEmitter(),
        signalTarget: new EventEmitter(),
        exit: exitSpy,
      });

      await expect(handle.teardown()).resolves.toBeUndefined();
      expect(server.close).toHaveBeenCalledTimes(1);
      expect(exitSpy).toHaveBeenCalledTimes(1);
    });

    it('wires runCli programmatically to call shutdownColabIfOwned() and server.close() on stdin EOF without process.exit()', async () => {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'colab';
      process.env.SENSOR_DRAMATURG_COLAB_AUTO_START = 'true';
      process.env.SENSOR_DRAMATURG_COLAB_STOP_ON_EXIT = 'true';

      const colabStopCalls: string[][] = [];
      setColabExecutorForTest(async (args, opts) => {
        if (args[0] === 'usage') {
          return { code: 0, stdout: 'Balance: 50.0 CU | Rate: 1.9 CU/hr | Active: 0', stderr: '' };
        }
        if (args[0] === 'list' || args[0] === 'ls') {
          return { code: 0, stdout: '', stderr: '' };
        }
        if (args[0] === 'stop' || args[0] === 'rm' || args[0] === 'delete') {
          colabStopCalls.push([...args]);
          return { code: 0, stdout: 'stopped', stderr: '' };
        }
        if (args[0] === 'new') {
          return { code: 0, stdout: 'created', stderr: '' };
        }
        if (args[0] === 'exec' && opts?.stdin) {
          const m = opts.stdin.match(/__CC_START_([0-9a-f]+)__/);
          const nonce = m ? m[1] : '0000';
          const isBootstrap = opts.stdin.includes('ollama daemon inside Colab VM');
          const payload = isBootstrap
            ? { ok: true, model: 'qwen2.5:14b', pulled: false }
            : {
                status: 200,
                body: { message: { content: '{"ok":true}' }, prompt_eval_count: 10, eval_count: 5 },
              };
          return {
            code: 0,
            stdout: `__CC_START_${nonce}__${JSON.stringify(payload)}__CC_END_${nonce}__`,
            stderr: '',
          };
        }
        return { code: 0, stdout: '', stderr: '' };
      });

      // Provision an owned Colab session so shutdownColabIfOwned() has real work to stop
      const promptRes = await runStructuredDramaturgPrompt({
        toolKey: 'dramaturg_critique_subgraph',
        system: 'sys',
        prompt: 'clean public prompt',
        jsonSchema: {},
        parse: raw => raw as { ok: boolean },
      });
      expect(promptRes.ok).toBe(true);

      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'runcli-eof-client', version: '1.0.0' });
      const fakeStdin = new EventEmitter();
      const fakeSignals = new EventEmitter();
      let attachedHandle: StdioLifecycleHandle | undefined;
      let transportClosed = false;

      const origClose = serverTransport.close.bind(serverTransport);
      serverTransport.close = async () => {
        transportClosed = true;
        return origClose();
      };

      const exitCode = await runCli([], {
        transport: serverTransport,
        stdin: fakeStdin,
        signalTarget: fakeSignals,
        exit: null,
        onLifecycleAttached: h => {
          attachedHandle = h;
        },
      });
      expect(exitCode).toBe(0);
      expect(attachedHandle).toBeDefined();

      await client.connect(clientTransport);
      expect((await client.listTools()).tools).toHaveLength(11);

      // Simulate MCP host closing stdin (EOF)
      fakeStdin.emit('end');
      await attachedHandle!.teardown();

      expect(colabStopCalls.length).toBeGreaterThanOrEqual(1);
      expect(transportClosed).toBe(true);
      expect(fakeStdin.listenerCount('end')).toBe(0);
      expect(fakeSignals.listenerCount('SIGINT')).toBe(0);
      await client.close();
    });

    it('exits cleanly with code 0 and empty stdout when real compiled dist/cli.js receives stdin EOF', async () => {
      const cliEntry = join(process.cwd(), 'dist', 'cli.js');
      if (!existsSync(cliEntry)) return;

      const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>(
        (resolve, reject) => {
          const child = spawn(process.execPath, [cliEntry], {
            stdio: ['pipe', 'pipe', 'pipe'],
            env: { ...process.env, SENSOR_DRAMATURG_PROVIDER: 'deterministic' },
          });
          let stdout = '';
          let stderr = '';
          child.stdout.on('data', chunk => {
            stdout += String(chunk);
          });
          child.stderr.on('data', chunk => {
            stderr += String(chunk);
          });
          child.on('error', reject);
          child.on('close', code => resolve({ code, stdout, stderr }));

          // Close stdin shortly after launch to simulate MCP host disconnect
          setTimeout(() => {
            child.stdin.end();
          }, 150);
        },
      );

      expect(result.code).toBe(0);
      expect(result.stdout).toBe('');
    });
  });

  describe('[P1 24152736] Guard dramaturg_mode_get against uncaught exceptions', () => {
    it('catches thrown errors inside dramaturg_mode_get and returns errResponse (ok: false, isError: true)', async () => {
      const server = createSensorDramaturgServer();
      const [ct, st] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'mode-get-guard-client', version: '1.0.0' });
      await Promise.all([server.connect(st), client.connect(ct)]);

      const origValues = Object.values;
      try {
        vi.spyOn(Object, 'values').mockImplementation((obj: object) => {
          if (obj === DRAMATURG_PERSONAS) {
            throw new Error('simulated persona registry failure');
          }
          return origValues(obj);
        });

        const res = await client.callTool({ name: 'dramaturg_mode_get', arguments: {} });
        expect(res.isError).toBe(true);
        const body = res.structuredContent as {
          ok: boolean;
          error: { code: string; message: string; hint: string; retryable: boolean };
        };
        expect(body.ok).toBe(false);
        expect(body.error.code).toBe('DRAMATURG_TOOL_ERROR');
        expect(body.error.message).toContain('simulated persona registry failure');
        expect(body.error.hint.length).toBeGreaterThan(0);
        expect(body.error.retryable).toBe(false);
      } finally {
        vi.restoreAllMocks();
        await client.close();
        await server.close();
      }
    });
  });

  describe('[P2 91d42c90] Shared Zod subgraph contract & zero unsafe double-casts', () => {
    it('keeps zero `as unknown as` double-casts in src/server.ts and parses subgraphs directly into InspectedSubgraphInput', () => {
      const serverSource = readFileSync(join(process.cwd(), 'src', 'server.ts'), 'utf8');
      expect(serverSource).not.toMatch(/\bas\s+unknown\s+as\b/);

      const parsed: InspectedSubgraphInput = InspectedSubgraphSchema.parse(makeSubgraph());
      expect(parsed.projectId).toBe('proj-cli-contracts');
      expect(parsed.frames[0].frame.customExtensionField).toBe('preserved-by-loose-schema');

      expect(() =>
        InspectedSubgraphSchema.parse({
          ...makeSubgraph(),
          domainId: 'invalid-domain',
        }),
      ).toThrow();
    });
  });
});
