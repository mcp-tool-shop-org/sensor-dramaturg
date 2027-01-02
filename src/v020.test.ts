// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { APPROVED_VOICE_IDS } from '@mcptoolshop/voice-soundboard-core';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CONFIDENTIAL_TAG_KEYS,
  DRAMATURG_PERSONAS,
  DRAMATURG_TOOL_NAMES,
  GEMINI_EMBEDDING_2_ID,
  NEXUS_VECTOR_DIM,
  SENSOR_HUMOR_RESERVED_VOICES,
  VERSION,
  WorkspaceSandbox,
  WorkspaceSandboxError,
  assertSafeSoundboardSidecarUrl,
  buildDramaturgCompassClientConfig,
  buildDramaturgCompassConfig,
  checkOutboundConfidentiality,
  clampThinkingLevelForModel,
  containsEmailAddressLinear,
  containsSecretPrefixLinear,
  createConfiguredNexusEmbedder,
  createSensorDramaturgServer,
  evaluateCanonCheck4D,
  extractNeonOutputText,
  generateDramaturgTableRead,
  getColabCapCu,
  getColabGpu,
  getColabGpuChain,
  getColabMaxRate,
  getColabMinBalance,
  getColabSessionName,
  getColabStatusSnapshot,
  getColabWallMs,
  getEmbedderKind,
  getModel,
  getProvider,
  ingestIntoNexus,
  inspectDramaturgProviderStatus,
  isCloudEmbeddingActive,
  isCloudGenerationActive,
  isDeprecatedGeminiModel,
  isInsecureNeonConfig,
  normalizeKokoroVoiceId,
  normalizeVector768,
  parseCliStartupArgs,
  parseColabUsage,
  partitionCuesIntoShipBatches,
  pitchContrastiveVariants,
  probeColab,
  probeNeon,
  punchUpFrameInspector,
  queryNexus,
  resetColabStateForTest,
  resetDramaturgSession,
  resetProviderCircuitsForTest,
  resolveModelConfig,
  runCompassCliArgs,
  scrubColabSecrets,
  scrubSubgraphForPersonas,
  sessionExistsInList,
  setColabExecutorForTest,
  shutdownColabIfOwned,
  validateSsmlLiteLinear,
  type InspectedSubgraphInput,
  type NexusVectorEmbedder,
} from './index.js';

function makeDeterministic768(seed: number): Float32Array {
  const arr = new Array<number>(NEXUS_VECTOR_DIM);
  for (let i = 0; i < NEXUS_VECTOR_DIM; i++) {
    arr[i] = Math.sin(seed * (i + 1) * 0.13) + (i % 7 === seed % 7 ? 1.5 : 0.1);
  }
  return normalizeVector768(arr)!;
}

function makeSubgraph(domainId: InspectedSubgraphInput['domainId'] = 'screenplay'): InspectedSubgraphInput {
  return {
    projectId: 'proj-v020',
    domainId,
    canonicalBoardDigest: 'deadbeefcafebabe',
    focusFrameIds: ['f-1'],
    frames: [
      {
        role: 'focus',
        frame: {
          id: 'f-1',
          type: domainId === 'rpg' ? 'choice' : 'scene',
          title: 'Harbour Vault Confrontation',
          summary: 'Maren confronts Inspector Vane over the vault seal.',
          content: {
            zoneId: 'zone-harbour-vault',
            durationSeconds: 1.0,
            dialogueBlocks: [
              {
                character: 'MAREN',
                dialogue:
                  'Drop the brass lantern right now, Inspector, or this entire drydock floods before midnight and takes the royal manifest down with us!',
              },
              {
                character: 'VANE',
                dialogue: 'You would not dare pull that lever while your own crew is below deck!',
                isDual: true,
              },
            ],
          },
        },
      },
      {
        role: 'downstream',
        frame: {
          id: 'f-2',
          type: 'consequence',
          title: 'Floodgate Escape',
          summary: 'The skiff slips into the fog channel.',
          content: {
            zoneId: 'zone-fog-channel',
            dialogue: 'Oars muffled, hold fast.',
          },
        },
      },
    ],
    connections: [{ id: 'e-1', fromFrameId: 'f-1', toFrameId: 'f-2', type: 'sequence' }],
  };
}

async function listenLoopback(server: Server): Promise<string> {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
  return `http://127.0.0.1:${addr.port}`;
}

async function allocateUnusedLoopbackPort(): Promise<number> {
  const probe = createNetServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = probe.address();
  const port = addr && typeof addr !== 'string' ? addr.port : 0;
  await new Promise<void>((resolve, reject) => {
    probe.close(err => (err ? reject(err) : resolve()));
  });
  if (port <= 0) throw new Error('Expected ephemeral TCP port');
  return port;
}

describe('@mcptoolshop/sensor-dramaturg v0.2.0 — 4-Provider, Nexus RRF, Voice 18/18 & Compass Suite', () => {
  const savedEnv: Record<string, string | undefined> = {};
  const envKeys = [
    'SENSOR_DRAMATURG_PROVIDER',
    'SENSOR_DRAMATURG_MODEL',
    'SENSOR_DRAMATURG_EMBEDDER',
    'SENSOR_DRAMATURG_GEMINI_BASE_URL',
    'SENSOR_DRAMATURG_GEMINI_STORE',
    'SENSOR_DRAMATURG_ALLOW_INSECURE_HTTP',
    'SENSOR_DRAMATURG_THINKING_LEVEL',
    'SENSOR_DRAMATURG_DECISIONS',
    'SENSOR_DRAMATURG_DECISION_MODEL',
    'SENSOR_DRAMATURG_ALLOW_CONFIDENTIAL_CLOUD',
    'SENSOR_DRAMATURG_WORKSPACE',
    'SENSOR_DRAMATURG_ALLOW_WRITE',
    'SENSOR_DRAMATURG_NPU_URL',
    'SENSOR_DRAMATURG_OLLAMA_HOST',
    'SENSOR_DRAMATURG_COLAB_GPU',
    'SENSOR_DRAMATURG_COLAB_SESSION',
    'SENSOR_DRAMATURG_COLAB_CAP_CU',
    'SENSOR_DRAMATURG_COLAB_WALL_MS',
    'SENSOR_DRAMATURG_COLAB_MIN_BALANCE',
    'SENSOR_DRAMATURG_COLAB_MAX_RATE',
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
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    setColabExecutorForTest(null);
    resetColabStateForTest();
  });

  it('enforces zero-hijack 4-provider config, deprecated Gemini model auto-upgrade, and thinking_level clamping', () => {
    // Ambient GEMINI_API_KEY must NEVER hijack default deterministic mode
    process.env.GEMINI_API_KEY = 'test-ambient-key-not-hijacking';
    expect(getProvider()).toBe('deterministic');
    expect(isCloudGenerationActive()).toBe(false);
    expect(isCloudEmbeddingActive()).toBe(false);

    // Explicit gemini-* model when provider is unset auto-selects neon
    process.env.SENSOR_DRAMATURG_MODEL = 'gemini-4-carbon';
    expect(getProvider()).toBe('neon');
    expect(getModel()).toBe('gemini-4-carbon');
    expect(getProvider(true)).toBe('deterministic'); // forceLocalOnly override!

    // Provider aliases 'gemini' and 'google' normalize to 'neon'
    process.env.SENSOR_DRAMATURG_PROVIDER = 'gemini';
    process.env.SENSOR_DRAMATURG_MODEL = 'gemini-2.5-pro'; // deprecated -> gemini-4-hydrogen!
    expect(isDeprecatedGeminiModel('gemini-2.5-pro')).toBe(true);
    expect(isDeprecatedGeminiModel('gemini-4-argon')).toBe(true);
    expect(isDeprecatedGeminiModel('gemini-4-neon')).toBe(false);
    const resolved = resolveModelConfig('neon');
    expect(resolved.model).toBe('gemini-4-hydrogen');
    expect(resolved.substitutedFrom).toBe('gemini-2.5-pro');

    // Thinking level clamping per Gemini 4 family
    expect(clampThinkingLevelForModel('gemini-4-carbon', 'xhigh')).toBe('high');
    expect(clampThinkingLevelForModel('gemini-4-carbon', 'minimal')).toBe('low');
    expect(clampThinkingLevelForModel('gemini-4-neon', 'minimal')).toBe('low');
    expect(clampThinkingLevelForModel('gemini-4-neon', 'xhigh')).toBe('xhigh');
    expect(clampThinkingLevelForModel('gemini-3.5-flash-lite', 'xhigh')).toBe('high');
    expect(clampThinkingLevelForModel('gemini-3.5-flash-lite', 'minimal')).toBe('minimal');

    // TLS guard refuses http:// on non-loopback hosts when API key is present
    expect(isInsecureNeonConfig('http://127.0.0.1:8999', true)).toBe(false);
    expect(isInsecureNeonConfig('https://generativelanguage.googleapis.com', true)).toBe(false);
    expect(isInsecureNeonConfig('http://insecure.example.com', true)).toBe(true);
  });

  it('enforces O(N) Outbound Confidentiality Gate and scrubs persona forbiddenSources before cloud or local inference', async () => {
    expect(containsEmailAddressLinear('Reach press@studio-example.org before launch')).toBe(true);
    expect(containsEmailAddressLinear('No email @ symbol alone')).toBe(false);
    expect(containsSecretPrefixLinear('Key is AIzaSyFakeKeyForUnitTest1234567890')).toBe(
      'secret:google_api_key',
    );
    expect(containsSecretPrefixLinear('Token sk-proj1234567890abcdefghij')).toBe('secret:sk_token');
    expect(containsSecretPrefixLinear('Clean dramatic dialogue')).toBeNull();

    for (const tag of CONFIDENTIAL_TAG_KEYS) {
      const v = checkOutboundConfidentiality({ frame: 'beat-1', [tag]: 'secret twist' });
      expect(v.allowed).toBe(false);
      expect(v.triggers).toContain(`tag:${tag}`);
    }
    expect(checkOutboundConfidentiality('EMBARGO UNTIL 2027-03-01').allowed).toBe(false);

    // Persona scrubbing strips `cinematic:unreleasedSpoiler` for `skeptical-cmo`
    const spoilerSub = makeSubgraph('marketing');
    const withSpoiler: InspectedSubgraphInput = {
      ...spoilerSub,
      frames: [
        ...spoilerSub.frames,
        {
          frame: {
            id: 'f-secret',
            type: 'reveal',
            title: 'Act 3 Twist',
            summary: 'Hidden spoiler beat',
            content: {
              confidentiality: 'cinematic:unreleasedSpoiler',
              'rpg:authorOnlyNotes': 'secret boss identity',
            },
          },
        },
      ],
    };
    const scrubbed = scrubSubgraphForPersonas(withSpoiler, ['skeptical-cmo']);
    expect(scrubbed.frames.some(f => f.frame.id === 'f-secret')).toBe(false);

    // Outbound cloud block degrades cleanly with `confidentiality-blocked` without opening a socket!
    const unusedNeonPort = await allocateUnusedLoopbackPort();
    process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
    process.env.GEMINI_API_KEY = 'unit-test-dummy-key';
    process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = `http://127.0.0.1:${unusedNeonPort}`; // closed port, never dialed!

    const blockedPitch = await pitchContrastiveVariants(
      {
        ...makeSubgraph('rpg'),
        frames: [
          {
            frame: {
              id: 'f-embargo',
              type: 'hook',
              title: 'Embargoed Quest',
              summary: 'EMBARGO UNTIL Q4',
              content: { 'rpg:authorOnlyNotes': 'Author eyes only' },
            },
          },
        ],
        connections: [],
      },
      { goal: 'Test confidentiality block', variantCount: 2 },
    );
    expect(blockedPitch.degraded).toBe(true);
    expect(blockedPitch.degradedReason).toBe('confidentiality-blocked');
    expect(blockedPitch.inferenceBackend).toBe('deterministic-fallback');
    expect(blockedPitch.patchProposal.variants).toHaveLength(2);
  });

  it('exercises Google Gemini 4 Interactions API (including incomplete step-down retry), Decisions API (Active BWS + 4D Canon), and Gemini Embedding 2 against an ephemeral loopback mock server', async () => {
    let interactionCalls = 0;
    let decisionCalls = 0;
    let embedCalls = 0;
    const capturedInteractionBodies: Array<Record<string, unknown>> = [];

    const mockGemini = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', c => chunks.push(c as Buffer));
      req.on('end', () => {
        const rawBody = Buffer.concat(chunks).toString('utf8');
        const url = req.url ?? '';

        if (req.headers['x-goog-api-key'] !== 'mock-gemini-key') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'unauthorized' }));
          return;
        }

        if (req.method === 'GET' && url.startsWith('/v1beta/models/')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ name: 'models/gemini-4-neon' }));
          return;
        }

        if (req.method === 'POST' && url === '/v1beta/interactions') {
          interactionCalls += 1;
          const parsed = JSON.parse(rawBody) as Record<string, unknown>;
          capturedInteractionBodies.push(parsed);

          // First call simulates `status: "incomplete"` to verify 1-shot step-down retry to 32768 tokens!
          if (interactionCalls === 1) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ id: 'int-1', status: 'incomplete' }));
            return;
          }

          const promptStr = String(parsed.input ?? '');
          res.writeHead(200, { 'Content-Type': 'application/json' });
          if (promptStr.includes('contentPatch') || String(parsed.system_instruction).includes('Sharpen inspector')) {
            res.end(
              JSON.stringify({
                id: 'int-punch',
                status: 'completed',
                steps: [
                  {
                    type: 'model_output',
                    content: [
                      {
                        type: 'text',
                        text: JSON.stringify({
                          suggestedTitle: 'Vault Standoff — Neon Cut',
                          suggestedSummary: 'Maren corners Vane at the floodgate lever.',
                          contentPatch: { dramaticTurn: 'Floodgate leverage reversal' },
                          craftNotes: ['Sharpened reversal under C2 bounds.'],
                        }),
                      },
                    ],
                  },
                ],
                usage: { total_input_tokens: 120, total_output_tokens: 60, total_thought_tokens: 20 },
              }),
            );
            return;
          }

          // Pitch variants response
          res.end(
            JSON.stringify({
              id: 'int-pitch',
              status: 'completed',
              steps: [
                { type: 'thought', summary: 'Evaluating causal branches' },
                {
                  type: 'model_output',
                  content: [
                    {
                      type: 'text',
                      text: JSON.stringify({
                        variants: [
                          {
                            variantId: 'neon-v1',
                            label: 'Neon Floodgate Bluff',
                            rationale: 'Forces immediate binary stakes on f-1.',
                            tradeOffs: '+1 consequence beat.',
                            personaId: 'showrunner-doctor',
                            stanceLabel: 'Act-Turn Reversal',
                            operations: [
                              {
                                op: 'add_frame',
                                frame: {
                                  id: 'f-neon-bluff',
                                  type: 'scene',
                                  title: 'Lever Pulled Halfway',
                                  summary: 'Water hits the lower catwalk.',
                                },
                              },
                              {
                                op: 'add_connection',
                                connection: {
                                  id: 'e-neon-1',
                                  fromFrameId: 'f-1',
                                  toFrameId: 'f-neon-bluff',
                                  type: 'sequence',
                                },
                              },
                            ],
                            frameCitations: ['f-1', 'f-neon-bluff'],
                            connectionCitations: ['e-neon-1'],
                          },
                          {
                            variantId: 'neon-v2',
                            label: 'Neon Silent Tightening',
                            rationale: 'Compresses dialogue inside f-1.',
                            tradeOffs: '+0 frames.',
                            personaId: 'dialogue-punchup',
                            stanceLabel: 'Subtext Cut',
                            operations: [
                              {
                                op: 'update_frame_meta',
                                frameId: 'f-1',
                                title: 'Harbour Vault Silence',
                              },
                            ],
                            frameCitations: ['f-1'],
                          },
                        ],
                      }),
                    },
                  ],
                },
              ],
              usage: { total_input_tokens: 300, total_output_tokens: 180, total_thought_tokens: 64 },
            }),
          );
          return;
        }

        if (req.method === 'POST' && url === '/v1beta/decisions') {
          decisionCalls += 1;
          const parsed = JSON.parse(rawBody) as {
            questions: Record<string, { type: string; criteria?: unknown }>;
          };
          const answerEntries: Array<[string, unknown]> = [];
          for (const [qid, q] of Object.entries(parsed.questions)) {
            if (qid === '__proto__' || qid === 'constructor' || qid === 'prototype') {
              continue;
            }
            if (q.type === 'choice') {
              const keys = Object.keys((q.criteria ?? {}) as Record<string, string>).filter(
                k => k !== '__proto__' && k !== 'constructor' && k !== 'prototype',
              );
              const chosen = qid === 'best_variant' ? keys[0] : keys[keys.length - 1];
              const probs = Object.fromEntries(
                keys.map(k => [k, k === chosen ? 0.85 : 0.15 / Math.max(1, keys.length - 1)]),
              );
              answerEntries.push([
                qid,
                { type: 'choice', choice: chosen, probabilities: probs, confidence: 0.85 },
              ]);
            } else if (q.type === 'score') {
              answerEntries.push([qid, { type: 'score', score: 3.6, confidence: 0.91 }]);
            } else {
              answerEntries.push([qid, { type: 'noul', noul: 0.9, confidence: 0.9 }]);
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              answers: Object.fromEntries(answerEntries),
              usage: { total_input_tokens: 95, total_output_tokens: 0 },
            }),
          );
          return;
        }

        if (req.method === 'POST' && url.includes(':batchEmbedContents')) {
          embedCalls += 1;
          const parsed = JSON.parse(rawBody) as { requests: Array<{ outputDimensionality: number }> };
          expect(parsed.requests[0].outputDimensionality).toBe(768);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              embeddings: parsed.requests.map((_, idx) => ({
                values: Array.from(makeDeterministic768(idx + 1)),
              })),
            }),
          );
          return;
        }

        res.writeHead(404).end();
      });
    });

    const baseUrl = await listenLoopback(mockGemini);
    try {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.SENSOR_DRAMATURG_MODEL = 'gemini-4-neon';
      process.env.SENSOR_DRAMATURG_EMBEDDER = 'neon';
      process.env.GEMINI_API_KEY = 'mock-gemini-key';
      process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = baseUrl;

      const probe = await probeNeon('gemini-4-neon');
      expect(probe.reachable).toBe(true);
      expect(probe.model_available).toBe(true);

      const sub = makeSubgraph('screenplay');
      const pitch = await pitchContrastiveVariants(sub, {
        goal: 'Raise midpoint floodgate stakes',
        variantCount: 2,
      });

      expect(pitch.inferenceBackend).toBe('neon-gemini');
      expect(pitch.bwsMethod).toBe('gemini-decisions-active');
      expect(pitch.patchProposal.variants).toHaveLength(2);
      // Verify step-down retry happened (call 1 was 16384 medium -> call 2 stepped down to 32768 low)
      expect(interactionCalls).toBe(2);
      expect(capturedInteractionBodies[0].store).toBe(false);
      expect(capturedInteractionBodies[0].temperature).toBeUndefined();
      expect(
        (capturedInteractionBodies[0].generation_config as { max_output_tokens: number })
          .max_output_tokens,
      ).toBe(16_384);
      expect(
        (capturedInteractionBodies[1].generation_config as { max_output_tokens: number })
          .max_output_tokens,
      ).toBe(32_768);

      // Punch-up via Neon
      const punch = await punchUpFrameInspector(sub, { frameId: 'f-1' });
      expect(punch.inferenceBackend).toBe('neon-gemini');
      expect(punch.suggestedTitle).toContain('Neon Cut');

      // 4D Canon check via Gemini Decisions API (`gemini-decisions-4d`)
      const canon = await evaluateCanonCheck4D(sub);
      expect(canon.engineBackend).toBe('gemini-decisions-4d');
      expect(decisionCalls).toBeGreaterThanOrEqual(2);

      // Gemini Embedding 2 via Nexus Embedder
      const emb = createConfiguredNexusEmbedder();
      expect(emb?.embedderId).toBe(GEMINI_EMBEDDING_2_ID);
      const vecs = await emb!.embedBatch(['harbour floodgate', 'smuggler skiff']);
      expect(vecs).toHaveLength(2);
      expect(vecs![0]).toHaveLength(768);
      expect(embedCalls).toBe(1);

      expect(() => extractNeonOutputText({ status: 'failed' })).toThrow();
    } finally {
      await new Promise<void>(resolve => mockGemini.close(() => resolve()));
    }
  });

  it('exercises Google Colab provider via setColabExecutorForTest without live OAuth or CU spend, plus NPU & Ollama loopback embedders', async () => {
    process.env.SENSOR_DRAMATURG_PROVIDER = 'colab';
    process.env.SENSOR_DRAMATURG_COLAB_GPU = 'L4,T4';
    process.env.SENSOR_DRAMATURG_COLAB_CAP_CU = '2.5';
    process.env.SENSOR_DRAMATURG_COLAB_WALL_MS = '600000';
    process.env.SENSOR_DRAMATURG_COLAB_MIN_BALANCE = '1.5';
    process.env.SENSOR_DRAMATURG_COLAB_MAX_RATE = '4.0';
    process.env.SENSOR_DRAMATURG_COLAB_SESSION = 'dramaturg-test-01';

    expect(getColabSessionName()).toBe('dramaturg-test-01');
    expect(getColabGpuChain()).toEqual(['L4', 'T4']);
    expect(getColabGpu()).toBe('L4');
    expect(getColabCapCu()).toBe(2.5);
    expect(getColabWallMs()).toBe(600_000);
    expect(getColabMinBalance()).toBe(1.5);
    expect(getColabMaxRate()).toBe(4.0);
    expect(scrubColabSecrets('Bearer ya29.secret_oauth_token_value')).not.toContain(
      'secret_oauth_token_value',
    );
    expect(parseColabUsage('Balance: 42.5 CU | Burn: 1.9 CU/hr | Active: 1').balance_cu).toBeDefined();
    expect(sessionExistsInList('dramaturg-test-01  L4  running', 'dramaturg-test-01')).toBe(true);

    // Mock colab CLI failing cleanly -> degrades deterministically
    setColabExecutorForTest(async () => ({
      code: 1,
      stdout: '',
      stderr: 'not signed in (AUTH_FAILED)',
    }));
    const probe = await probeColab('qwen2.5:14b', 1_000);
    expect(probe.reachable).toBe(false);

    const statusSnap = getColabStatusSnapshot();
    expect(statusSnap.gpu_chain).toEqual(['L4', 'T4']);
    expect(await shutdownColabIfOwned()).toBe(false);

    // Ephemeral loopback NPU (`/v1/embeddings`) & Ollama (`/api/embed`) 768-d embedder tests
    const mockEmbedServer = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', c => chunks.push(c as Buffer));
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { input: string[] };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        if (req.url === '/v1/embeddings') {
          res.end(
            JSON.stringify({
              data: body.input.map((_, index) => ({
                index,
                embedding: Array.from(makeDeterministic768(index + 10)),
              })),
            }),
          );
          return;
        }
        res.end(
          JSON.stringify({
            embeddings: body.input.map((_, index) => Array.from(makeDeterministic768(index + 20))),
          }),
        );
      });
    });

    const embedUrl = await listenLoopback(mockEmbedServer);
    try {
      process.env.SENSOR_DRAMATURG_EMBEDDER = 'npu';
      process.env.SENSOR_DRAMATURG_NPU_URL = embedUrl;
      expect(getEmbedderKind()).toBe('npu');
      const npuEmb = createConfiguredNexusEmbedder();
      const npuVecs = await npuEmb!.embedBatch(['beat alpha']);
      expect(npuVecs).toHaveLength(1);

      process.env.SENSOR_DRAMATURG_EMBEDDER = 'ollama';
      process.env.SENSOR_DRAMATURG_OLLAMA_HOST = embedUrl;
      const ollEmb = createConfiguredNexusEmbedder();
      const ollVecs = await ollEmb!.embedBatch(['beat beta']);
      expect(ollVecs).toHaveLength(1);
    } finally {
      await new Promise<void>(resolve => mockEmbedServer.close(() => resolve()));
    }
  });

  it('verifies Dramaturg Nexus SQLite FTS5 + 768-d RRF, WorkspaceSandbox confinement, cross-domain contradictions, and fast-check 0% Marketing spoiler leakage', async () => {
    const wsDir = mkdtempSync(join(tmpdir(), 'dramaturg-nexus-'));
    const outsideDir = mkdtempSync(join(tmpdir(), 'dramaturg-outside-'));
    try {
      // 1. WorkspaceSandbox confinement & read-only enforcement
      expect(() => new WorkspaceSandbox({})).toThrow(WorkspaceSandboxError);
      const roSandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: false });
      expect(() => roSandbox.resolvePath('../escape.json')).toThrow(WorkspaceSandboxError);
      expect(() => roSandbox.resolvePath('.git/config')).toThrow(WorkspaceSandboxError);
      expect(() => roSandbox.resolvePath('.env.local')).toThrow(WorkspaceSandboxError);
      expect(() => roSandbox.resolvePath('bad\u0000path')).toThrow(WorkspaceSandboxError);
      expect(() => roSandbox.requireWritePermission('test')).toThrow(WorkspaceSandboxError);

      // Symlink escape test (skipped gracefully if Windows unprivileged symlink creation is disallowed)
      let symlinkCreated = false;
      try {
        writeFileSync(join(outsideDir, 'secret.txt'), 'secret');
        symlinkSync(outsideDir, join(wsDir, 'escape-link'), 'junction');
        symlinkCreated = true;
      } catch {
        symlinkCreated = false;
      }
      if (symlinkCreated) {
        expect(() => roSandbox.resolvePath('escape-link/secret.txt')).toThrow(WorkspaceSandboxError);
      }

      // Query before DB initialization returns graceful empty state
      const emptyQuery = await queryNexus({ sandbox: roSandbox, query: 'harbour' });
      expect(emptyQuery.nexusInitialized).toBe(false);

      // Dry-run ingest works even when allowWrite=false!
      const dryIngest = await ingestIntoNexus({
        sandbox: roSandbox,
        subgraph: makeSubgraph('rpg'),
        dryRun: true,
      });
      expect(dryIngest.dryRun).toBe(true);
      expect(dryIngest.ingestedNodes).toBeGreaterThanOrEqual(3);

      // 2. Real SQLite WAL + FTS5 + 768-d RRF + Contradictions + Spoiler Seawall
      const rwSandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: true });
      const stubEmbedder: NexusVectorEmbedder = {
        embedderId: 'stub-test:768',
        async embedBatch(texts) {
          return texts.map((t, idx) =>
            makeDeterministic768(t.toLowerCase().includes('floodgate') ? 7 : idx + 1),
          );
        },
      };

      const ingestRes = await ingestIntoNexus({
        sandbox: rwSandbox,
        subgraph: makeSubgraph('rpg'),
        embedder: stubEmbedder,
        nodes: [
          {
            nodeId: 'rpg:npc:captain-varn',
            domain: 'rpg',
            projectId: 'proj-v020',
            entityKind: 'npc',
            title: 'Captain Varn',
            summary: 'Killed in prologue mutiny.',
            metadata: { alive: false, status: 'dead' },
          },
          {
            nodeId: 'cinematic:shot:trailer-hero',
            domain: 'cinematic',
            projectId: 'proj-v020',
            entityKind: 'shot',
            title: 'Trailer Hero Speech',
            summary: 'Captain Varn commands the floodgate.',
          },
          {
            nodeId: 'cinematic:shot:act3-twist',
            domain: 'cinematic',
            projectId: 'proj-v020',
            entityKind: 'reveal',
            title: 'Secret Floodgate Betrayal',
            summary: 'Maren is the harbour saboteur floodgate twist.',
            sourceTag: 'cinematic:unreleasedSpoiler',
          },
          {
            nodeId: 'marketing:beat:launch-tweet',
            domain: 'marketing',
            projectId: 'proj-v020',
            entityKind: 'social_post',
            title: 'Launch Day Floodgate Post',
            summary: 'Public launch teaser on floodgate.',
            metadata: { requiresProof: true },
          },
        ],
        edges: [
          {
            predicate: 'BINDS_SPEAKER_ENTITY',
            fromNodeId: 'cinematic:shot:trailer-hero',
            toNodeId: 'rpg:npc:captain-varn',
          },
          {
            predicate: 'PROMOTES_BEAT_IN_TOUCHPOINT',
            fromNodeId: 'marketing:beat:launch-tweet',
            toNodeId: 'cinematic:shot:act3-twist',
          },
        ],
      });

      expect(ingestRes.dryRun).toBe(false);
      expect(ingestRes.embeddedVectors).toBeGreaterThanOrEqual(6);
      expect(ingestRes.receipt.bundleSha256).toHaveLength(64);
      // Must catch ALL 3 cross-domain contradictions: dead speaker, spoiler collision, unbacked marketing claim, plus zone continuity jump!
      const kinds = new Set(ingestRes.contradictions.map(c => c.kind));
      expect(kinds.has('dead_or_absent_speaker')).toBe(true);
      expect(kinds.has('spoiler_boundary_collision')).toBe(true);
      expect(kinds.has('unbacked_marketing_claim')).toBe(true);
      expect(kinds.has('zone_continuity_mismatch')).toBe(true);

      // Author persona (`showrunner-doctor`) CAN retrieve `cinematic:unreleasedSpoiler` via Hybrid RRF
      const authorQ = await queryNexus({
        sandbox: roSandbox,
        query: 'floodgate saboteur twist',
        personaId: 'showrunner-doctor',
        embedder: stubEmbedder,
      });
      expect(authorQ.retrievalMode).toBe('hybrid-rrf');
      expect(authorQ.hits.some(h => h.nodeId === 'cinematic:shot:act3-twist')).toBe(true);

      // Mismatched embedder_id degrades cleanly to lexical fallback (never mixes vector spaces!)
      const otherEmbQ = await queryNexus({
        sandbox: roSandbox,
        query: 'floodgate',
        personaId: 'showrunner-doctor',
        embedder: {
          embedderId: 'different-model:768',
          embedBatch: async texts => texts.map(() => makeDeterministic768(7)),
        },
      });
      expect(otherEmbQ.retrievalMode).toBe('lexical-fallback');
      expect(otherEmbQ.advisories).toContain('EMBEDDER_ID_NO_MATCHING_VECTORS_LEXICAL_FALLBACK');

      // 3. fast-check 60-run property fuzz proof: 0.0% spoiler leakage for Marketing personas!
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('skeptical-cmo', 'launch-marshal', 'direct-response-chief'),
          fc.constantFrom('floodgate', 'saboteur', 'twist', 'secret', 'harbour', ''),
          async (marketingPersona, qText) => {
            const mktRes = await queryNexus({
              sandbox: roSandbox,
              query: qText,
              personaId: marketingPersona,
              embedder: stubEmbedder,
            });
            for (const hit of mktRes.hits) {
              expect(hit.sourceTag).not.toBe('cinematic:unreleasedSpoiler');
              expect(hit.sourceTag).not.toBe('rpg:authorOnlyNotes');
              expect(hit.sourceTag).not.toBe('screenplay:ndaLocked');
              expect(hit.nodeId).not.toBe('cinematic:shot:act3-twist');
              for (const edge of hit.connectedEdges) {
                expect(edge.toNodeId).not.toBe('cinematic:shot:act3-twist');
                expect(edge.fromNodeId).not.toBe('cinematic:shot:act3-twist');
              }
            }
          },
        ),
        { numRuns: 60 },
      );
    } finally {
      rmSync(wsDir, { recursive: true, force: true });
      rmSync(outsideDir, { recursive: true, force: true });
    }
  });

  it.each([1, 3])('keeps reaction cutaways local to a %i-second shot budget', (budgetSeconds) => {
    const result = generateDramaturgTableRead({
      projectId: 'weather-station',
      domainId: 'screenplay',
      canonicalBoardDigest: '1234567890abcdef',
      focusFrameIds: ['forecast'],
      frames: [{
        frame: {
          id: 'forecast', type: 'scene', title: 'Weather report', summary: 'A delayed launch.',
          content: { dialogue: 'The storm is moving faster than expected. We need to wait until the wind drops before launching the balloon.' },
        },
      }],
      connections: [],
    }, {
      shotBudgets: [{ frameId: 'forecast', shotId: 'launch', parentSequenceId: 'lab', budgetSeconds }],
    });

    expect(result.pacingOverruns).toHaveLength(1);
    const split = result.pacingPatchProposal?.variants.find(v => v.variantId === 'var-jcut-reaction-split');
    const hold = Math.max(24, budgetSeconds * 24 - 12);
    const duration = Math.max(24, result.pacingOverruns[0]!.spokenFrames24 - hold);
    expect(split?.operations).toContainEqual(expect.objectContaining({
      op: 'add_frame',
      frame: expect.objectContaining({
        id: 'launchb', parentFrameId: 'lab', title: expect.stringContaining('Weather report'),
        content: expect.objectContaining({
          requiredAssets: [], durationFrames: duration,
          implementationChecklist: [expect.stringContaining(`${hold}-frame primary hold`)],
          testCriteria: [expect.stringContaining(`${duration}-frame cutaway`)],
        }),
      }),
    }));
    expect(JSON.stringify(split)).not.toMatch(/saltglass|warden|auditor|balustrade|frame 204|348 frames/i);
  });

  it('proves 18/18 zero-collision approved Kokoro voices, 100k-char linear SSML scan, SHIP_LIMITS batching, dual-dialogue OTIO, C3 pacing patch, and Pre-BWS canon veto', async () => {
    // 1. 18/18 Zero-Collision Proof (12 Dramaturg Personas + 6 Sensor-Humor Voices = 18 unique approved IDs!)
    const dramaturgVoices = Object.values(DRAMATURG_PERSONAS).map(
      p => p.voiceCasting.kokoroVoiceId,
    );
    expect(dramaturgVoices).toHaveLength(12);
    expect(SENSOR_HUMOR_RESERVED_VOICES).toHaveLength(6);
    for (const v of dramaturgVoices) {
      expect(APPROVED_VOICE_IDS.has(v)).toBe(true);
      expect(SENSOR_HUMOR_RESERVED_VOICES.includes(v)).toBe(false);
    }
    const combined18 = new Set([...dramaturgVoices, ...SENSOR_HUMOR_RESERVED_VOICES]);
    expect(combined18.size).toBe(18);

    // Alias & SSRF guards
    expect(normalizeKokoroVoiceId('jf_nezuko')).toBe('jf_nezumi');
    expect(normalizeKokoroVoiceId('am_adam')).toBe('bm_lewis'); // F-graded am_adam rejected!
    expect(assertSafeSoundboardSidecarUrl('http://127.0.0.1:11435/health').hostname).toBe('127.0.0.1');
    expect(() => assertSafeSoundboardSidecarUrl('http://169.254.169.254/latest')).toThrow();

    // 2. O(n) Linear-time 100,000-character pathological markup scan + SHIP_LIMITS batching
    const pathological = `${'dramatic word, '.repeat(6_700)}& < >`;
    expect(pathological.length).toBeGreaterThanOrEqual(100_000);
    const ssmlCheck = validateSsmlLiteLinear('Safe line, <break time="220ms"/> continues cleanly.');
    expect(ssmlCheck.valid).toBe(true);
    expect(ssmlCheck.nodeCount).toBeGreaterThanOrEqual(1);

    const pathologicalCheck = validateSsmlLiteLinear(pathological);
    expect(pathologicalCheck.valid).toBe(true);
    expect(pathologicalCheck.nodeCount).toBeGreaterThanOrEqual(1);
    expect(pathologicalCheck.nodeCount).toBeLessThanOrEqual(10);

    const bigTable = generateDramaturgTableRead({
      projectId: 'perf-bench',
      domainId: 'screenplay',
      canonicalBoardDigest: '1234567890abcdef',
      focusFrameIds: ['big-1'],
      frames: Array.from({ length: 55 }, (_, i) => ({
        frame: {
          id: `big-${i + 1}`,
          type: 'scene',
          title: `Scene ${i + 1}`,
          summary: i === 0 ? pathological.slice(0, 4000) : `Line ${i + 1}, with a gentle pause today.`,
          content: {},
        },
      })),
      connections: [],
    });
    expect(bigTable.cues).toHaveLength(55);
    expect(bigTable.cues.every(c => c.ssmlValid)).toBe(true);
    // 55 cues > SHIP_LIMITS.maxChunks (50) -> partitioned into >= 2 SHIP_LIMITS-compliant batches!
    expect(bigTable.batches.length).toBeGreaterThanOrEqual(2);
    expect(bigTable.batches.reduce((sum, b) => sum + b.cueIndices.length, 0)).toBe(55);
    for (const b of bigTable.batches) {
      expect(b.cueIndices.length).toBeLessThanOrEqual(50);
      expect(b.totalChars).toBeLessThanOrEqual(11_500);
      expect(b.ssmlNodeCount).toBeLessThanOrEqual(400);
    }
    expect(partitionCuesIntoShipBatches([])).toEqual([]);

    // 3. Dual-dialogue OTIO A2 track + 2-variant C3 pacingPatchProposal on shot overrun
    const tr = generateDramaturgTableRead(makeSubgraph('screenplay'));
    expect(tr.otioTimeline.OTIO_SCHEMA).toBe('Timeline.1');
    expect(tr.otioTimeline.tracks.children.map(t => t.name)).toEqual([
      'A1_Dialogue_Primary',
      'A2_Dialogue_DualOverlap',
    ]);
    expect(tr.pacingOverruns.length).toBeGreaterThanOrEqual(1);
    expect(tr.pacingPatchProposal?.kind).toBe('storyboard-patch-proposal');
    expect(tr.pacingPatchProposal?.variants).toHaveLength(2);

    // 4. Pre-BWS Shadow-Subgraph Canon Hard-Veto
    const sub = makeSubgraph('rpg');
    const vetoedPitch = await pitchContrastiveVariants(sub, {
      goal: 'Escalate the cursed amulet bargain',
      variantCount: 2,
      canonBundle: {
        canonId: 'canon-strict-no-amulet',
        version: '1.0.0',
        domainId: 'rpg',
        rules: [
          {
            ruleId: 'ban-cursed-amulet',
            dimension: 'doctrineAlignment',
            polarity: 'must_not',
            statement: 'Beats must not introduce "cursed amulet" into Harbour quests.',
          },
        ],
      },
      extraCandidateVariants: [
        {
          variantId: 'bad-taboo-var',
          label: 'Introduce Cursed Amulet',
          rationale: 'Violates canon taboo.',
          tradeOffs: 'Breaks lore.',
          personaId: 'quest-architect',
          stanceLabel: 'Taboo',
          operations: [
            {
              op: 'add_frame',
              frame: {
                id: 'f-taboo',
                type: 'consequence',
                title: 'The Cursed Amulet Glows',
                summary: 'Maren grabs the cursed amulet.',
                content: { stakes: 'cursed amulet' },
              },
            },
          ],
          frameCitations: ['f-1', 'f-taboo'],
        },
      ],
    });
    expect(vetoedPitch.vetoedCanonVariantIds).toContain('bad-taboo-var');
    // Still returns 2 canon-clean C3 variants via taboo-scrubbed deterministic backfill!
    expect(vetoedPitch.patchProposal.variants).toHaveLength(2);
    expect(
      vetoedPitch.patchProposal.variants.every(v => v.variantId !== 'bad-taboo-var'),
    ).toBe(true);
  });

  it('verifies all 11 MCP tools, dynamic openWorldHint, Compass CLI presets, and real spawned dist/cli.js entrypoint', async () => {
    const wsDir = mkdtempSync(join(tmpdir(), 'dramaturg-mcp11-'));
    mkdirSync(join(wsDir, 'packs'), { recursive: true });
    try {
      // 1. Dynamic openWorldHint check when neon is active vs deterministic
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.GEMINI_API_KEY = 'dummy-key';
      const cloudServer = createSensorDramaturgServer({ workspaceRoot: wsDir, allowWrite: true });
      const [ct1, st1] = InMemoryTransport.createLinkedPair();
      const c1 = new Client({ name: 'c1', version: '1.0.0' });
      await Promise.all([cloudServer.connect(st1), c1.connect(ct1)]);
      const cloudTools = (await c1.listTools()).tools;
      expect(cloudTools).toHaveLength(11);
      expect(
        cloudTools.find(t => t.name === 'dramaturg_pitch_variants')?.annotations?.openWorldHint,
      ).toBe(true);
      expect(
        cloudTools.find(t => t.name === 'dramaturg_motif_track')?.annotations?.openWorldHint,
      ).toBe(false);
      await c1.close();
      await cloudServer.close();

      // Switch back to deterministic local mode for full 11-tool execution
      delete process.env.SENSOR_DRAMATURG_PROVIDER;
      delete process.env.GEMINI_API_KEY;
      process.env.SENSOR_DRAMATURG_EMBEDDER = 'none';

      const localServer = createSensorDramaturgServer({ workspaceRoot: wsDir, allowWrite: true });
      const [ct2, st2] = InMemoryTransport.createLinkedPair();
      const c2 = new Client({ name: 'c2', version: '1.0.0' });
      await Promise.all([localServer.connect(st2), c2.connect(ct2)]);

      const localTools = (await c2.listTools()).tools;
      expect(localTools.map(t => t.name).sort()).toEqual([...DRAMATURG_TOOL_NAMES].sort());
      expect(localTools.every(t => t.annotations?.openWorldHint === false)).toBe(true);

      const stRes = await c2.callTool({ name: 'dramaturg_status', arguments: {} });
      expect(stRes.isError).toBeFalsy();
      expect((stRes.structuredContent as { version: string }).version).toBe(VERSION);

      const ingRes = await c2.callTool({
        name: 'dramaturg_nexus_ingest',
        arguments: { subgraph: makeSubgraph('rpg') },
      });
      expect(ingRes.isError).toBeFalsy();

      const qRes = await c2.callTool({
        name: 'dramaturg_nexus_query',
        arguments: { query: 'Harbour Vault', personaId: 'quest-architect' },
      });
      expect(qRes.isError).toBeFalsy();
      expect((qRes.structuredContent as { hits: unknown[] }).hits.length).toBeGreaterThanOrEqual(1);

      await c2.callTool({
        name: 'dramaturg_mode_set',
        arguments: { forceLocalOnly: true },
      });

      await c2.close();
      await localServer.close();

      // 2. Compass builder & CLI flag coverage
      for (const mode of ['writers-room', 'creative-worlds', 'solo', 'full-studio'] as const) {
        const cfg = buildDramaturgCompassConfig({
          mode,
          embedder: mode === 'solo' ? 'npu' : mode === 'full-studio' ? 'hash' : 'ollama',
          provider: 'neon',
          workspace: './storyboards',
          allowWrite: true,
        });
        expect(cfg.backends.dramaturg.args).toContain('--workspace');
      }
      expect(
        buildDramaturgCompassConfig({ embedder: 'openai-compatible', servers: ['dramaturg', 'voice'] })
          .embedding_provider,
      ).toBe('openai-compatible');
      for (const client of ['claude', 'antigravity', 'cursor', 'vscode'] as const) {
        for (const runner of ['npx', 'uvx', 'python', 'docker'] as const) {
          const snip = buildDramaturgCompassClientConfig({ client, runner });
          expect(snip).toBeDefined();
        }
      }

      expect(runCompassCliArgs(['--help']).exitCode).toBe(0);
      expect(
        runCompassCliArgs(['--mode', 'writers-room', '--embedder', 'npu', '--provider', 'ollama'])
          .exitCode,
      ).toBe(0);
      expect(runCompassCliArgs(['--client', 'vscode', '--runner', 'npx']).exitCode).toBe(0);
      expect(runCompassCliArgs(['--unknown-flag']).exitCode).toBe(2);
      expect(runCompassCliArgs(['--inline-schemas', 'abc']).exitCode).toBe(2);

      expect(parseCliStartupArgs(['--version']).exitCode).toBe(0);
      expect(parseCliStartupArgs(['--help']).exitCode).toBe(0);
      expect(parseCliStartupArgs(['--workspace', wsDir, '--allow-write']).kind).toBe('serve');
      expect(parseCliStartupArgs(['--workspace']).exitCode).toBe(2);
      expect(parseCliStartupArgs(['--bogus']).exitCode).toBe(2);
      expect(await inspectDramaturgProviderStatus()).toBeDefined();

      // 3. Real compiled CLI binary smoke verification (`dist/cli.js` when pre-built)
      const distCliPath = join(process.cwd(), 'dist', 'cli.js');
      if (existsSync(distCliPath)) {
        const verOut = execFileSync(process.execPath, [distCliPath, '--version'], {
          cwd: process.cwd(),
          encoding: 'utf8',
        }).trim();
        expect(verOut).toBe(VERSION);

        const compassOut = execFileSync(
          process.execPath,
          [distCliPath, 'compass', '--mode', 'writers-room', '--embedder', 'npu'],
          { cwd: process.cwd(), encoding: 'utf8' },
        );
        const parsedCompass = JSON.parse(compassOut) as { backends: Record<string, unknown> };
        expect(Object.keys(parsedCompass.backends)).toEqual([
          'dramaturg',
          'storyboard',
          'voice',
          'humor',
        ]);
      }
    } finally {
      rmSync(wsDir, { recursive: true, force: true });
    }
  });

  it('covers Neon/Colab HTTP & circuit-breaker edge cases, all 9 shadow-subgraph patch operations, Compass validation errors, and MCP sandbox error envelopes', async () => {
    const {
      applyPatchOperationsToShadowSubgraph,
      chatNeon,
      critiqueSubgraph,
      embedBatchGemini2,
      evaluateDecisionsNeon,
      getColabAutoStart,
      getColabHighMem,
      getColabStopOnExit,
      resolveThinkingLevel,
      runStructuredDramaturgPrompt,
    } = await import('./index.js');

    // 1. All 9 operations in applyPatchOperationsToShadowSubgraph
    const baseSub = makeSubgraph('rpg');
    const mutatedShadow = applyPatchOperationsToShadowSubgraph(baseSub, [
      {
        op: 'add_frame',
        frame: { id: 'f-3', type: 'consequence', title: 'Added', summary: 'Added summary' },
      },
      { op: 'duplicate_frame', sourceId: 'f-1', newId: 'f-1-copy', titleSuffix: ' (Alt)' },
      { op: 'update_frame_meta', frameId: 'f-3', title: 'Renamed 3', summary: 'Updated 3' },
      { op: 'update_frame_content', frameId: 'f-3', patch: { stakes: 'High' } },
      {
        op: 'add_connection',
        connection: { id: 'e-2', fromFrameId: 'f-2', toFrameId: 'f-3', type: 'consequence' },
      },
      {
        op: 'update_connection',
        connectionId: 'e-2',
        fromFrameId: 'f-1',
        toFrameId: 'f-3',
        type: 'choice',
        label: 'updated edge',
      },
      { op: 'set_frame_parent', childId: 'f-3', parentId: 'f-2' },
      { op: 'remove_connection', connectionId: 'e-1' },
      { op: 'remove_frame', frameId: 'f-1-copy' },
    ]);
    expect(mutatedShadow.frames.some(f => f.frame.id === 'f-3')).toBe(true);
    expect(mutatedShadow.frames.some(f => f.frame.id === 'f-1-copy')).toBe(false);
    expect(mutatedShadow.connections.map(c => c.id)).toEqual(['e-2']);

    // 2. Neon missing key, insecure HTTP, output_text / candidates fallback, HTTP 404/429/503 & circuit breaker
    expect(extractNeonOutputText({ status: 'completed', output_text: '{"ok":true}' })).toBe(
      '{"ok":true}',
    );
    expect(
      extractNeonOutputText({
        status: 'completed',
        candidates: [{ content: { parts: [{ thought: true, text: 'skip' }, { text: '{"cand":1}' }] } }],
      }),
    ).toBe('{"cand":1}');
    expect(() => extractNeonOutputText(null)).toThrow();
    expect(() => extractNeonOutputText({ status: 'completed', steps: [] })).toThrow();

    expect((await probeNeon('gemini-4-neon')).reason).toBe('auth');
    await expect(
      chatNeon({
        model: 'gemini-4-neon',
        toolKey: 'dramaturg_critique_subgraph',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        jsonSchema: {},
      }),
    ).rejects.toThrow();

    process.env.GEMINI_API_KEY = 'test-key';
    process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = 'http://external-non-loopback.example.org';
    expect((await probeNeon('gemini-4-neon')).reason).toBe('auth');
    await expect(
      evaluateDecisionsNeon({
        input: 'test',
        questions: { q1: { type: 'noul', instructions: 'yes?' } },
      }),
    ).rejects.toThrow();
    await expect(embedBatchGemini2(['hello'])).rejects.toThrow();
    expect(await embedBatchGemini2([])).toEqual([]);

    process.env.SENSOR_DRAMATURG_THINKING_LEVEL = 'xhigh';
    expect(resolveThinkingLevel('gemini-4-carbon', 'medium')).toBe('high');
    delete process.env.SENSOR_DRAMATURG_THINKING_LEVEL;
    expect(resolveThinkingLevel('unknown-custom-model', 'minimal')).toBe('low');
    expect(resolveThinkingLevel('unknown-custom-model', 'xhigh')).toBe('high');

    let statusToReturn = 404;
    const errServer = createServer((_req, res) => {
      res.writeHead(statusToReturn, { 'Content-Type': 'text/plain' });
      res.end(statusToReturn === 404 ? 'unknown model not found' : 'error');
    });
    const errUrl = await listenLoopback(errServer);
    try {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = errUrl;

      const p404 = await probeNeon('gemini-missing');
      expect(p404.reachable).toBe(true);
      expect(p404.model_available).toBe(false);
      expect(p404.reason).toBe('model-not-found');

      statusToReturn = 429;
      expect((await probeNeon('gemini-4-neon')).reason).toBe('rate-limit');
      expect((await inspectDramaturgProviderStatus({ probeLive: true })).liveProbe).toBeDefined();

      // Trip the 3-failure Neon circuit breaker with 503 responses
      statusToReturn = 503;
      for (let i = 0; i < 3; i++) {
        const failRes = await critiqueSubgraph(baseSub);
        expect(failRes.degraded).toBe(true);
        expect(failRes.degradedReason).toBe('server');
      }
      // 4th request fast-fails via open circuit without hitting HTTP server!
      const openRes = await critiqueSubgraph(baseSub);
      expect(openRes.advisories).toContain('CIRCUIT_OPEN:neon');
    } finally {
      await new Promise<void>(resolve => errServer.close(() => resolve()));
    }

    // 3. Colab env branches, live probe snapshot, and 3-failure Colab circuit breaker
    resetProviderCircuitsForTest();
    process.env.SENSOR_DRAMATURG_PROVIDER = 'colab';
    process.env.SENSOR_DRAMATURG_COLAB_SESSION = 'bad session with spaces!';
    process.env.SENSOR_DRAMATURG_COLAB_CAP_CU = 'none';
    process.env.SENSOR_DRAMATURG_COLAB_WALL_MS = 'none';
    process.env.SENSOR_DRAMATURG_COLAB_HIGH_MEM = 'true';
    process.env.SENSOR_DRAMATURG_COLAB_AUTO_START = 'false';
    process.env.SENSOR_DRAMATURG_COLAB_STOP_ON_EXIT = 'false';

    expect(getColabSessionName()).toBe('sensor-dramaturg');
    expect(getColabCapCu()).toBeNull();
    expect(getColabWallMs()).toBeNull();
    expect(getColabHighMem()).toBe(true);
    expect(getColabAutoStart()).toBe(false);
    expect(getColabStopOnExit()).toBe(false);

    setColabExecutorForTest(async args => {
      if (args[0] === 'usage') {
        return { code: 0, stdout: 'Balance: 25.0 CU | Rate: 1.9 CU/hr | Active: 1', stderr: '' };
      }
      if (args[0] === 'list' || args[0] === 'ls') {
        return { code: 0, stdout: 'sensor-dramaturg  L4  running', stderr: '' };
      }
      return { code: 1, stdout: '', stderr: 'timeout (TIMEOUT)' };
    });

    expect((await inspectDramaturgProviderStatus({ probeLive: true })).liveProbe).toBeDefined();
    for (let i = 0; i < 3; i++) {
      const r = await runStructuredDramaturgPrompt({
        toolKey: 'dramaturg_critique_subgraph',
        system: 's',
        prompt: 'p',
        jsonSchema: {},
        parse: () => ({ ok: true }),
      });
      expect(r.degraded).toBe(true);
    }
    const colabOpen = await runStructuredDramaturgPrompt({
      toolKey: 'dramaturg_critique_subgraph',
      system: 's',
      prompt: 'p',
      jsonSchema: {},
      parse: () => ({ ok: true }),
    });
    expect(colabOpen.advisories).toContain('CIRCUIT_OPEN:colab');

    // 4. Compass CLI remaining flag & error branches
    expect(
      runCompassCliArgs([
        '--local',
        '--local-server-path',
        './dist/cli.js',
        '--servers',
        'dramaturg,storyboard,voice',
        '--embedder',
        'ollama',
        '--embed-url',
        'http://127.0.0.1:11434',
        '--embed-model',
        'nomic-embed-text',
        '--inline-schemas',
        '3',
        '--client',
        'antigravity',
        '--runner',
        'docker',
        '--config-path',
        './custom_compass.json',
        '--server-name',
        'dramaturg-gateway',
      ]).exitCode,
    ).toBe(0);
    expect(runCompassCliArgs(['--mode', 'bad' as 'solo']).exitCode).toBe(2);
    expect(runCompassCliArgs(['--embedder', 'bad' as 'npu']).exitCode).toBe(2);
    expect(runCompassCliArgs(['--provider', 'bad' as 'neon']).exitCode).toBe(2);
    expect(runCompassCliArgs(['--inline-schemas', '99']).exitCode).toBe(2);
    expect(runCompassCliArgs(['--servers', '   ']).exitCode).toBe(2);
    expect(runCompassCliArgs(['--servers', 'nonexistent']).exitCode).toBe(2);
    expect(runCompassCliArgs(['--client', 'bad' as 'claude']).exitCode).toBe(2);
    expect(runCompassCliArgs(['--client', 'claude', '--runner', 'bad' as 'npx']).exitCode).toBe(2);
    expect(runCompassCliArgs(['--mode']).exitCode).toBe(2);

    // 5. MCP Server unconfigured workspace & write-disabled Category B error envelopes
    delete process.env.SENSOR_DRAMATURG_PROVIDER;
    const noWsServer = createSensorDramaturgServer({});
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'err-client', version: '1.0.0' });
    await Promise.all([noWsServer.connect(st), client.connect(ct)]);
    const noWsStatus = await client.callTool({ name: 'dramaturg_status', arguments: {} });
    expect(
      (noWsStatus.structuredContent as { workspace: { configured: boolean } }).workspace.configured,
    ).toBe(false);

    const noWsQuery = await client.callTool({
      name: 'dramaturg_nexus_query',
      arguments: { query: 'harbour' },
    });
    expect(noWsQuery.isError).toBe(true);
    expect(
      (noWsQuery.structuredContent as { error: { code: string } }).error.code,
    ).toBe('WORKSPACE_NOT_CONFIGURED');
    await client.close();
    await noWsServer.close();

    // 6. Vector normalization edge branches + Neon validation / Decisions / Embedding HTTP error branches
    expect(normalizeVector768([1, 2, 3])).toBeNull();
    expect(normalizeVector768(new Array(768).fill(0))).toBeNull();
    expect(normalizeVector768(new Array(768).fill(Number.NaN))).toBeNull();

    const badJsonServer = createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'completed',
          output_text: '{"wrong_shape":true}',
          usage: { total_input_tokens: 10, total_output_tokens: 5 },
        }),
      );
    });
    const badUrl = await listenLoopback(badJsonServer);
    try {
      resetProviderCircuitsForTest();
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.GEMINI_API_KEY = 'test-key';
      process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = badUrl;

      const valMismatch = await runStructuredDramaturgPrompt({
        toolKey: 'dramaturg_critique_subgraph',
        system: 'sys',
        prompt: 'usr',
        jsonSchema: {},
        parse: () => null,
      });
      expect(valMismatch.degraded).toBe(true);
      expect(valMismatch.degradedReason).toBe('validation');

      await expect(
        evaluateDecisionsNeon({
          input: 'x',
          questions: { q: { type: 'noul', instructions: 'y' } },
        }),
      ).rejects.toThrow();
      await expect(embedBatchGemini2(['a'])).rejects.toThrow();
    } finally {
      await new Promise<void>(resolve => badJsonServer.close(() => resolve()));
    }

    // 7. Confidentiality cloud override + Ollama circuit breaker + Step-down thinking tiers
    process.env.SENSOR_DRAMATURG_ALLOW_CONFIDENTIAL_CLOUD = 'true';
    expect(checkOutboundConfidentiality('EMBARGO UNTIL 2030').allowed).toBe(true);
    delete process.env.SENSOR_DRAMATURG_ALLOW_CONFIDENTIAL_CLOUD;

    resetProviderCircuitsForTest();
    const unusedOllamaPort = await allocateUnusedLoopbackPort();
    process.env.SENSOR_DRAMATURG_PROVIDER = 'ollama';
    process.env.SENSOR_DRAMATURG_OLLAMA_HOST = `http://127.0.0.1:${unusedOllamaPort}`;
    for (let i = 0; i < 3; i++) {
      await runStructuredDramaturgPrompt({
        toolKey: 'dramaturg_table_read',
        system: 's',
        prompt: 'p',
        jsonSchema: {},
        timeoutMs: 500,
        parse: () => ({ ok: true }),
      });
    }
    const ollOpen = await runStructuredDramaturgPrompt({
      toolKey: 'dramaturg_table_read',
      system: 's',
      prompt: 'p',
      jsonSchema: {},
      parse: () => ({ ok: true }),
    });
    expect(ollOpen.advisories).toContain('CIRCUIT_OPEN:ollama');

    // 8. AI Studio Pre-Tag Durability Suite:
    //    - 3 consecutive 'confidentiality-blocked' calls NEVER increment or trip the Neon circuit breaker
    //    - chatNeon 1-shot 'incomplete' -> thinking_level step-down retry + extractNeonOutputText shapes
    //    - evaluateDecisionsNeon & embedBatchGemini2 HTTP error classifications + empty/non-768 guards
    //    - probeNeon auth / insecure-http guards
    //    - createConfiguredNexusEmbedder across 'none' and 'ollama' (/api/embed loopback)
    //    - Colab error mapping, usage/secret helpers, and colab JSON validation fallback
    resetProviderCircuitsForTest();
    const unusedDurabilityPort = await allocateUnusedLoopbackPort();
    process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
    process.env.SENSOR_DRAMATURG_MODEL = 'gemini-2.5-pro'; // also verifies deprecated model substitution
    process.env.GEMINI_API_KEY = 'test-key-durability';
    process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = `http://127.0.0.1:${unusedDurabilityPort}`;

    for (let i = 0; i < 4; i++) {
      const blocked = await runStructuredDramaturgPrompt({
        toolKey: 'dramaturg_critique_subgraph',
        system: 'sys',
        prompt: 'EMBARGO UNTIL 2029-01-01 confidential plot twist',
        jsonSchema: {},
        parse: raw => raw,
      });
      expect(blocked.degraded).toBe(true);
      expect(blocked.degradedReason).toBe('confidentiality-blocked');
      expect(
        blocked.advisories.some(a => a.startsWith('DEPRECATED_GEMINI_MODEL_SUBSTITUTED:')),
      ).toBe(true);
    }
    const postConfidentialStatus = await inspectDramaturgProviderStatus();
    expect((postConfidentialStatus.circuits as { neonOpen: boolean }).neonOpen).toBe(false);

    // probeNeon auth & non-HTTPS remote rejection
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    const missingKeyProbe = await probeNeon('gemini-4-neon');
    expect(missingKeyProbe.reachable).toBe(false);
    expect(missingKeyProbe.reason).toBe('auth');

    process.env.GEMINI_API_KEY = 'test-key-durability';
    process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = 'http://example.com';
    const insecureProbe = await probeNeon('gemini-4-neon');
    expect(insecureProbe.reachable).toBe(false);
    expect(insecureProbe.reason).toBe('auth');

    // extractNeonOutputText multi-shape & error branches
    expect(
      extractNeonOutputText({
        steps: [
          { type: 'thought', content: [{ type: 'text', text: 'hidden' }] },
          { type: 'model_output', content: [{ type: 'text', text: '{"a":1}' }] },
        ],
      }),
    ).toBe('{"a":1}');
    expect(extractNeonOutputText({ output_text: '{"b":2}' })).toBe('{"b":2}');
    expect(
      extractNeonOutputText({
        candidates: [{ content: { parts: [{ thought: true, text: 'skip' }, { text: '{"c":3}' }] } }],
      }),
    ).toBe('{"c":3}');
    expect(() => extractNeonOutputText(null)).toThrow();
    expect(() => extractNeonOutputText({ status: 'incomplete' })).toThrow();
    expect(() => extractNeonOutputText({ status: 'failed' })).toThrow();
    expect(() => extractNeonOutputText({ steps: [] })).toThrow();

    // Ephemeral server exercising:
    // - 1st POST /v1beta/interactions -> status: 'incomplete'
    // - 2nd POST /v1beta/interactions -> status: 'completed' (stepped-down thinking_level)
    // - POST /v1beta/decisions -> HTTP 429 rate-limit
    // - POST :batchEmbedContents -> 1st HTTP 503, 2nd non-768 vector
    // - POST /api/embed -> valid 768-d Ollama embedding vector
    let interactionAttempt = 0;
    let embedAttempt = 0;
    const durabilityServer = createServer((req, res) => {
      const url = req.url ?? '';
      let body = '';
      req.on('data', chunk => {
        body += String(chunk);
      });
      req.on('end', () => {
        if (url === '/v1beta/interactions') {
          interactionAttempt += 1;
          const parsedBody = JSON.parse(body) as {
            generation_config?: { thinking_level?: string; max_output_tokens?: number };
          };
          if (interactionAttempt === 1) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 'incomplete' }));
            return;
          }
          expect(parsedBody.generation_config?.max_output_tokens).toBe(32_768);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              status: 'completed',
              output_text: '{"ok":true}',
              usage: { total_input_tokens: 40, total_output_tokens: 12, total_thought_tokens: 8 },
            }),
          );
          return;
        }
        if (url === '/v1beta/decisions') {
          res.writeHead(429, { 'Content-Type': 'text/plain' });
          res.end('RESOURCE_EXHAUSTED quota');
          return;
        }
        if (url.includes(':batchEmbedContents')) {
          embedAttempt += 1;
          if (embedAttempt === 1) {
            res.writeHead(503, { 'Content-Type': 'text/plain' });
            res.end('Service unavailable');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ embeddings: [{ values: [1, 2, 3] }] }));
          return;
        }
        if (url === '/api/embed') {
          const parsedEmbed = JSON.parse(body) as { input: string[] };
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              embeddings: parsedEmbed.input.map((_, idx) => Array.from(makeDeterministic768(idx + 5))),
            }),
          );
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ name: 'models/gemini-4-neon' }));
      });
    });

    const durUrl = await listenLoopback(durabilityServer);
    try {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.SENSOR_DRAMATURG_MODEL = 'gemini-4-neon';
      process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = durUrl;

      expect((await probeNeon('gemini-4-neon')).model_available).toBe(true);

      const stepped = await runStructuredDramaturgPrompt({
        toolKey: 'dramaturg_pitch_variants',
        system: 'sys',
        prompt: 'clean public prompt',
        jsonSchema: {},
        parse: raw => raw as { ok: boolean },
      });
      expect(stepped.ok).toBe(true);
      expect(interactionAttempt).toBe(2);

      await expect(
        evaluateDecisionsNeon({
          input: 'test',
          questions: { q1: { type: 'noul', instructions: 'yes?' } },
        }),
      ).rejects.toThrow(/429/);

      expect(await embedBatchGemini2([])).toEqual([]);
      await expect(embedBatchGemini2(['first-503'])).rejects.toThrow(/503/);
      await expect(embedBatchGemini2(['second-bad-dim'])).rejects.toThrow(/768/);

      // Embedder 'none' and 'ollama' (/api/embed)
      process.env.SENSOR_DRAMATURG_EMBEDDER = 'none';
      expect(createConfiguredNexusEmbedder()).toBeNull();

      process.env.SENSOR_DRAMATURG_EMBEDDER = 'ollama';
      process.env.SENSOR_DRAMATURG_OLLAMA_HOST = durUrl;
      const ollEmbedder = createConfiguredNexusEmbedder();
      expect(ollEmbedder).not.toBeNull();
      const ollVecs = await ollEmbedder!.embedBatch(['harbour lantern', 'floodgate lever']);
      expect(ollVecs).not.toBeNull();
      expect(ollVecs!.length).toBe(2);
      expect(ollVecs![0].length).toBe(768);
    } finally {
      await new Promise<void>(resolve => durabilityServer.close(() => resolve()));
    }

    // Colab helpers, validation mismatch fallback, and unreachable probe mapping
    expect(parseColabUsage('Balance: 14.5 CU').balance_cu).toBe(14.5);
    expect(scrubColabSecrets('Bearer ya29.secret-token-value')).not.toContain('ya29.secret');
    expect(sessionExistsInList('sensor-dramaturg L4 running', 'sensor-dramaturg')).toBe(true);

    process.env.SENSOR_DRAMATURG_COLAB_MAX_RATE = '4.5';
    process.env.SENSOR_DRAMATURG_COLAB_MIN_BALANCE = '2.0';
    process.env.SENSOR_DRAMATURG_COLAB_CAP_CU = '3.5';
    process.env.SENSOR_DRAMATURG_COLAB_WALL_MS = '60000';
    expect(getColabMaxRate()).toBe(4.5);
    expect(getColabMinBalance()).toBe(2.0);
    expect(getColabCapCu()).toBe(3.5);
    expect(getColabWallMs()).toBe(60_000);

    resetProviderCircuitsForTest();
    process.env.SENSOR_DRAMATURG_PROVIDER = 'colab';
    setColabExecutorForTest(async () => ({
      code: 1,
      stdout: '',
      stderr: 'authentication required (AUTH_FAILED)',
    }));
    const failedColabProbe = await probeColab('qwen2.5:14b', 2_000);
    expect(failedColabProbe.reachable).toBe(false);
    expect(await shutdownColabIfOwned()).toBe(false);

    // Full Colab owned-session lifecycle: provision -> bootstrap -> chatColab success -> validation fallback -> shutdownColabIfOwned
    resetProviderCircuitsForTest();
    process.env.SENSOR_DRAMATURG_COLAB_AUTO_START = 'true';
    process.env.SENSOR_DRAMATURG_COLAB_STOP_ON_EXIT = 'true';
    setColabExecutorForTest(async (args, opts) => {
      if (args[0] === 'usage') {
        return { code: 0, stdout: 'Balance: 50.0 CU | Rate: 1.9 CU/hr | Active: 0', stderr: '' };
      }
      if (args[0] === 'list' || args[0] === 'ls') {
        return { code: 0, stdout: '', stderr: '' };
      }
      if (args[0] === 'new' || args[0] === 'stop' || args[0] === 'rm' || args[0] === 'delete') {
        return { code: 0, stdout: 'ok', stderr: '' };
      }
      if (args[0] === 'exec' && opts?.stdin) {
        const m = opts.stdin.match(/__CC_START_([0-9a-f]+)__/);
        const nonce = m ? m[1] : '0000';
        const isBootstrap = opts.stdin.includes('ollama daemon inside Colab VM');
        const payload = isBootstrap
          ? { ok: true, model: 'qwen2.5:14b', pulled: false }
          : {
              status: 200,
              body: {
                message: { content: '{"ok":true}' },
                prompt_eval_count: 32,
                eval_count: 14,
              },
            };
        return {
          code: 0,
          stdout: `__CC_START_${nonce}__${JSON.stringify(payload)}__CC_END_${nonce}__`,
          stderr: '',
        };
      }
      return { code: 0, stdout: '', stderr: '' };
    });

    const colabSuccess = await runStructuredDramaturgPrompt({
      toolKey: 'dramaturg_critique_subgraph',
      system: 'sys',
      prompt: 'clean public colab prompt',
      jsonSchema: {},
      parse: raw => raw as { ok: boolean },
    });
    expect(colabSuccess.ok).toBe(true);
    expect(colabSuccess.backend).toBe('colab-ollama');
    expect(colabSuccess.tokensIn).toBe(32);

    const colabValFail = await runStructuredDramaturgPrompt({
      toolKey: 'dramaturg_critique_subgraph',
      system: 'sys',
      prompt: 'clean public colab prompt',
      jsonSchema: {},
      parse: () => null,
    });
    expect(colabValFail.degradedReason).toBe('validation');

    const ownedSnap = getColabStatusSnapshot();
    expect(ownedSnap.owned_by_process).toBe(true);
    expect(ownedSnap.warm_models).toContain('qwen2.5:14b');
    expect(await shutdownColabIfOwned()).toBe(true);

    // Thinking level clamping branches across Carbon, Flash-Lite, and generic models
    expect(clampThinkingLevelForModel('gemini-4-carbon', 'xhigh')).toBe('high');
    expect(clampThinkingLevelForModel('gemini-4-carbon', 'minimal')).toBe('low');
    expect(clampThinkingLevelForModel('gemini-4-carbon', 'medium')).toBe('medium');
    expect(clampThinkingLevelForModel('gemini-4-flash-lite', 'xhigh')).toBe('high');
    expect(clampThinkingLevelForModel('gemini-4-flash-lite', 'minimal')).toBe('minimal');
    expect(clampThinkingLevelForModel('gemini-custom-preview', 'minimal')).toBe('low');
    expect(clampThinkingLevelForModel('gemini-custom-preview', 'xhigh')).toBe('high');
    expect(clampThinkingLevelForModel('gemini-custom-preview', 'medium')).toBe('medium');

    // Nexus dryRun extraction with CanonBundle rules, confidential frame tag, BACKS_CLAIM_WITH_EVIDENCE, and offline/bad-dim embedders
    const nxWs = mkdtempSync(join(tmpdir(), 'dramaturg-nx-dur-'));
    try {
      const sb = new WorkspaceSandbox({ workspaceRoot: nxWs, allowWrite: false });
      const rawRpg = makeSubgraph('rpg');
      const spoilerSub: InspectedSubgraphInput = {
        ...rawRpg,
        frames: rawRpg.frames.map((entry, idx) =>
          idx === 0
            ? {
                ...entry,
                frame: {
                  ...entry.frame,
                  content: {
                    ...(entry.frame.content ?? {}),
                    'rpg:authorOnlyNotes': 'Secret cult traitor note',
                  },
                },
              }
            : entry,
        ),
      };
      const offlineIngest = await ingestIntoNexus({
        sandbox: sb,
        dryRun: true,
        subgraph: spoilerSub,
        canonBundle: {
          canonId: 'canon-dur',
          version: '1.0.0',
          domainId: 'rpg',
          rules: [
            {
              ruleId: 'rule-1',
              dimension: 'doctrineAlignment',
              polarity: 'must',
              statement: 'Every floodgate consequence carries faction cost.',
            },
          ],
        },
        edges: [
          {
            edgeId: 'ev-1',
            predicate: 'BACKS_CLAIM_WITH_EVIDENCE',
            fromNodeId: 'rpg:proj-v020:f-1',
            toNodeId: 'rpg:proj-v020:f-2',
          },
        ],
        embedder: {
          embedderId: 'offline-mock',
          embedBatch: async () => null,
        },
      });
      expect(offlineIngest.advisories).toContain('EMBEDDER_OFFLINE_LEXICAL_FALLBACK');

      const badDimIngest = await ingestIntoNexus({
        sandbox: sb,
        dryRun: true,
        subgraph: spoilerSub,
        embedder: {
          embedderId: 'bad-dim-mock',
          embedBatch: async texts => texts.map(() => new Float32Array([1, 2, 3])),
        },
      });
      expect(badDimIngest.advisories).toContain('EMBEDDER_DIMENSION_MISMATCH_SKIPPED');
    } finally {
      rmSync(nxWs, { recursive: true, force: true });
    }

    setColabExecutorForTest(null);
    resetColabStateForTest();
  });
});
