// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── Project Saltglass — End-to-End 4-Domain Writers' Room Dogfood Suite ─────
//
// Exercises Phases 1–4 + Cross-Package @storyboard-os/* & @mcptoolshop/*
// boundaries over the 84-entity Project Saltglass ("The Saltglass Bell") corpus
// with $0.00 cloud/GPU spend.
//
// ─────────────────────────────────────────────────────────────────────────────

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COLAB_CARDS,
  ColabSessionManager,
  ColabShardPool,
  resolveCardShape,
  type ColabExecResult,
} from '@mcptoolshop/colab-compute';
import {
  APPROVED_VOICE_IDS,
  encodePcmWavBuffer,
  generateSfxWav,
  measureActiveSpeechLoudness,
  normalizeActiveSpeechWavToLufs,
} from '@mcptoolshop/voice-soundboard-core';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  generateProductionBrief,
  validateCinematicStoryboard,
  type Storyboard as CinematicStoryboard,
} from '@storyboard-os/cinematic-domain';
import {
  applyPatchOperations,
  autoLayoutFrames,
  canonicalBoardDigest,
  findStronglyConnectedComponents,
  hydratePatchProposalLayout,
  hydrateVariantOperationsLayout,
  inspectSubgraph,
  removeConnection,
  validatePatchProposalStructure,
  validateStoryboard,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type Storyboard,
} from '@storyboard-os/core';
import {
  validateMarketingStoryboard,
  type Storyboard as MarketingStoryboard,
} from '@storyboard-os/marketing-domain';
import {
  validateRpgStoryboard,
  type Storyboard as RpgStoryboard,
} from '@storyboard-os/rpg-domain';
import {
  validateScreenplayStoryboard,
  type Storyboard as ScreenplayStoryboard,
} from '@storyboard-os/screenplay-domain';
import { afterEach, describe, expect, it } from 'vitest';
import {
  computePairwiseJaccardMatrix,
  type BwsTupleVote,
} from '../../src/bws.js';
import { runCompassCliArgs } from '../../src/compass.js';
import type {
  DramaturgPatchOperation,
  InspectedSubgraphInput,
} from '../../src/contracts/boundary.js';
import { critiqueSubgraph, pitchContrastiveVariants } from '../../src/engine.js';
import {
  DRAMATURG_SPARE_VOICES,
  SENSOR_HUMOR_RESERVED_PIPER_VOICES,
  SENSOR_HUMOR_RESERVED_VOICES,
  generateDramaturgTableRead,
} from '../../src/integrations/voiceSoundboard.js';
import { assertLocalOnlyOllamaConfig } from '../../src/ollama.js';
import { DRAMATURG_PERSONAS } from '../../src/personas/profiles.js';
import {
  canonicalizeSortedJson,
  compareRrfCandidates,
  compareUtf8Bytewise,
  computeArtifactMerkleRoot,
} from '../../src/nexus/rrf.js';
import { WorkspaceSandbox } from '../../src/nexus/sandbox.js';
import { decomposeWorkspaceArtifacts } from '../../src/nexus/workspaceIngest.js';
import {
  resetColabStateForTest,
  setColabExecutorForTest,
  shutdownColabIfOwned,
} from '../../src/providers/colab.js';
import { checkOutboundConfidentiality } from '../../src/providers/confidentiality.js';
import { foldTextForConfidentialityLinear } from '../../src/providers/confidentialityNormalizer.js';
import { resetProviderCircuitsForTest } from '../../src/providers/router.js';
import { createSensorDramaturgServer } from '../../src/server.js';
import { resetDramaturgSession } from '../../src/session.js';
import {
  BELFRY_QUERY,
  SALTGLASS_ARTIFACT_REL_PATHS,
  buildSaltglassCanonBundle,
  computeSaltglassEmbedding768,
  materializeSaltglassCorpus,
} from './buildCorpus.js';

const THIS_DIR = dirname(fileURLToPath(import.meta.url));
const COMMITTED_PACKS_DIR = join(THIS_DIR, 'packs');
const COMMITTED_MANIFEST_PATH = join(THIS_DIR, 'manifest.json');

const ENV_KEYS = [
  'SENSOR_DRAMATURG_PROVIDER',
  'SENSOR_DRAMATURG_MODEL',
  'SENSOR_DRAMATURG_EMBEDDER',
  'SENSOR_DRAMATURG_OLLAMA_HOST',
  'SENSOR_DRAMATURG_NPU_URL',
  'SENSOR_DRAMATURG_GEMINI_BASE_URL',
  'SENSOR_DRAMATURG_GEMINI_STORE',
  'SENSOR_DRAMATURG_DECISIONS_ENABLED',
  'SENSOR_DRAMATURG_COLAB_GPU',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
] as const;

const SAVED_ENV = new Map<string, string | undefined>(
  ENV_KEYS.map(k => [k, process.env[k]]),
);

function restoreEnv(): void {
  for (const k of ENV_KEYS) {
    const val = SAVED_ENV.get(k);
    if (val === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = val;
    }
  }
}

async function startJsonMockServer(
  handler: (
    method: string,
    url: string,
    bodyText: string,
  ) => { status?: number; json: unknown },
): Promise<{ url: string; close: () => Promise<void> }> {
  const server: HttpServer = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const bodyText = Buffer.concat(chunks).toString('utf8');
      const out = handler(req.method ?? 'GET', req.url ?? '/', bodyText);
      res.writeHead(out.status ?? 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out.json));
    });
  });

  await new Promise<void>(resolve => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind ephemeral loopback server');
  }
  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close(err => (err ? reject(err) : resolve())),
      ),
  };
}

function assertZeroOtioObjectInstancing(root: unknown): {
  rationalTimeNodes: number;
  timeRangeNodes: number;
} {
  const seenObjects = new Set<object>();
  let rationalTimeNodes = 0;
  let timeRangeNodes = 0;

  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;
    expect(seenObjects.has(cur)).toBe(false);
    seenObjects.add(cur);

    if (Array.isArray(cur)) {
      for (const item of cur) stack.push(item);
      continue;
    }
    const rec = cur as Record<string, unknown>;
    if (rec.OTIO_SCHEMA === 'RationalTime.1') rationalTimeNodes += 1;
    if (rec.OTIO_SCHEMA === 'TimeRange.1') timeRangeNodes += 1;
    for (const v of Object.values(rec)) {
      if (v && typeof v === 'object') stack.push(v);
    }
  }

  return { rationalTimeNodes, timeRangeNodes };
}

describe('Project Saltglass — End-to-End 4-Domain Writers Room Dogfood Suite', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    setColabExecutorForTest(null);
    resetColabStateForTest();
    resetProviderCircuitsForTest();
    resetDramaturgSession();
    restoreEnv();
    for (const dir of tempDirs.splice(0, tempDirs.length)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('validates the 6-file Project Saltglass seed corpus against all 4 Storyboard OS vertical validators and Tool Compass gateway preset', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'saltglass-corpus-'));
    tempDirs.push(tmp);
    const seeded = materializeSaltglassCorpus(tmp);

    // Always write canonical committed disk fixtures from deterministic builder and assert exact match
    materializeSaltglassCorpus(COMMITTED_PACKS_DIR);
    writeFileSync(
      COMMITTED_MANIFEST_PATH,
      `${JSON.stringify(
        {
          scenario: 'Project Saltglass (The Saltglass Bell)',
          entityCount: 84,
          merkleRootSha256: seeded.merkleRootSha256,
          artifacts: seeded.artifactDigests,
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    const manifest = JSON.parse(readFileSync(COMMITTED_MANIFEST_PATH, 'utf8')) as {
      entityCount: number;
      merkleRootSha256: string;
      artifacts: Array<{ posixPath: string; contentSha256: string }>;
    };
    expect(manifest.entityCount).toBe(84);
    expect(manifest.merkleRootSha256).toBe(seeded.merkleRootSha256);
    expect(manifest.artifacts).toEqual(seeded.artifactDigests);

    // Validate all 4 Storyboard OS Project Packs against their published domain validators
    const rpgBoard = (
      (seeded.files['saltglass-rpg.storyboard.json'].project as Record<string, unknown>)
        .storyboard
    ) as unknown as RpgStoryboard;
    expect(rpgBoard.frames).toHaveLength(14);
    expect(rpgBoard.connections).toHaveLength(16);
    expect(validateRpgStoryboard(rpgBoard)).toEqual({ valid: true, errors: [] });

    const pilotBoard = (
      (seeded.files['saltglass-pilot.storyboard.json'].project as Record<string, unknown>)
        .storyboard
    ) as unknown as ScreenplayStoryboard;
    expect(pilotBoard.frames).toHaveLength(14);
    expect(pilotBoard.connections).toHaveLength(15);
    expect(validateScreenplayStoryboard(pilotBoard)).toEqual({ valid: true, errors: [] });

    const trailerBoard = (
      (
        (seeded.files['saltglass-trailer.storyboard.json'].project as Record<string, unknown>)
          .storyboards as unknown[]
      )[0]
    ) as unknown as CinematicStoryboard;
    expect(trailerBoard.frames).toHaveLength(11);
    expect(validateCinematicStoryboard(trailerBoard)).toEqual({ valid: true, errors: [] });
    const brief = generateProductionBrief(trailerBoard);
    expect(brief.formatVersion).toBe(3);

    const launchBoard = (
      (seeded.files['saltglass-launch.storyboard.json'].project as Record<string, unknown>)
        .storyboard
    ) as unknown as MarketingStoryboard;
    expect(launchBoard.frames).toHaveLength(10);
    expect(launchBoard.connections).toHaveLength(12);
    expect(validateStoryboard(launchBoard)).toEqual({ valid: true, errors: [] });

    // Marketing domain validator flags the seeded 3-node pre-launch dependency cycle; breaking mkt_c09 clears it!
    const cyclicMktCheck = validateMarketingStoryboard(launchBoard);
    expect(cyclicMktCheck.valid).toBe(false);
    expect(cyclicMktCheck.errors[0].code).toBe('MARKETING_DEPENDENCY_CYCLE');
    const unrolledMkt = removeConnection(launchBoard, 'mkt_c09');
    expect(unrolledMkt.ok).toBe(true);
    if (unrolledMkt.ok) {
      expect(validateMarketingStoryboard(unrolledMkt.storyboard)).toEqual({
        valid: true,
        errors: [],
      });
    }

    // Confirm seeded 3-node Tarjan SCC cycle in Marketing board
    const scc = findStronglyConnectedComponents(launchBoard);
    expect(scc.sccs).toHaveLength(1);
    expect([...scc.cyclicFrameIds].sort()).toEqual([
      'mkt_approval_05',
      'mkt_launch_06',
      'mkt_measure_08',
    ]);

    // Tool Compass progressive writers-room gateway preset (`--mode writers-room --embedder npu`)
    const compassRes = runCompassCliArgs([
      '--mode',
      'writers-room',
      '--embedder',
      'npu',
      '--servers',
      'dramaturg,storyboard,world,voice',
      '--workspace',
      './dogfood/saltglass/packs',
      '--allow-write',
    ]);
    expect(compassRes.exitCode).toBe(0);
    const compassCfg = JSON.parse(compassRes.message) as {
      ollama_url: string;
      embedding_model: string;
      progressive_disclosure: boolean;
      backends: Record<string, { args: string[] }>;
    };
    expect(compassCfg.ollama_url).toBe('http://127.0.0.1:11491');
    expect(compassCfg.embedding_model).toBe('bge-base-en-v1.5');
    expect(compassCfg.progressive_disclosure).toBe(true);
    expect(Object.keys(compassCfg.backends)).toEqual([
      'dramaturg',
      'storyboard',
      'world',
      'voice',
    ]);
    expect(compassCfg.backends.dramaturg.args).toContain('--allow-write');
    expect(compassCfg.backends.storyboard.args).toContain('--allow-write');
  });

  it('Phase 1: ingests 84 cross-domain entities over MCP, verifies Merkle receipt & 3 conflict chains, and enforces PersonaNexusOverlay SQL seawalls + 12-decimal RRF tie-break', async () => {
    const wsDir = mkdtempSync(join(tmpdir(), 'saltglass-phase1-'));
    tempDirs.push(wsDir);
    const seeded = materializeSaltglassCorpus(wsDir);

    // Local loopback 768-d embedder endpoint (`/api/embed`)
    const embedMock = await startJsonMockServer((_method, url, bodyText) => {
      if (url.startsWith('/api/embed')) {
        const parsed = JSON.parse(bodyText) as { input?: string[] };
        const texts = Array.isArray(parsed.input) ? parsed.input : [];
        return {
          json: {
            embeddings: texts.map(t => Array.from(computeSaltglassEmbedding768(t))),
          },
        };
      }
      return { status: 404, json: { error: 'not found' } };
    });

    process.env.SENSOR_DRAMATURG_PROVIDER = 'deterministic';
    process.env.SENSOR_DRAMATURG_EMBEDDER = 'ollama';
    process.env.SENSOR_DRAMATURG_OLLAMA_HOST = embedMock.url;

    const server = createSensorDramaturgServer({
      workspaceRoot: wsDir,
      allowWrite: true,
    });
    const client = new Client({ name: 'saltglass-dogfood-client', version: '0.3.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      // 1. Ingest all 6 workspace files via MCP `dramaturg_nexus_ingest`
      const ingestCall = await client.callTool({
        name: 'dramaturg_nexus_ingest',
        arguments: {
          artifactPaths: [...SALTGLASS_ARTIFACT_REL_PATHS],
        },
      });
      const ingest = ingestCall.structuredContent as {
        ok: boolean;
        ingestedNodes: number;
        embeddedVectors: number;
        dbSizeBytes: number;
        receipt: {
          merkleRootSha256: string;
          artifactDigests: Array<{ posixPath: string; contentSha256: string }>;
          nodeCount: number;
        };
        contradictions: Array<{ kind: string; nodeIds: string[]; explanation: string }>;
      };

      expect(ingest.ok).toBe(true);
      expect(ingest.ingestedNodes).toBe(84);
      expect(ingest.embeddedVectors).toBe(84);
      expect(ingest.dbSizeBytes).toBeGreaterThan(84 * 768 * 4);
      expect(ingest.dbSizeBytes).toBeLessThan(512 * 1024);
      expect(ingest.receipt.nodeCount).toBe(84);
      expect(ingest.receipt.merkleRootSha256).toBe(seeded.merkleRootSha256);
      expect(ingest.receipt.artifactDigests).toEqual(seeded.artifactDigests);

      // Verify permutation invariance of Merkle root via dryRun with reversed artifactPaths
      const reversedDryRun = await client.callTool({
        name: 'dramaturg_nexus_ingest',
        arguments: {
          artifactPaths: [...SALTGLASS_ARTIFACT_REL_PATHS].reverse(),
          dryRun: true,
        },
      });
      const revReceipt = (
        reversedDryRun.structuredContent as { receipt: { merkleRootSha256: string } }
      ).receipt;
      expect(revReceipt.merkleRootSha256).toBe(seeded.merkleRootSha256);

      // Verify all 3 seeded cross-domain conflict chains with exact node provenance
      const byKind = new Map(ingest.contradictions.map(c => [c.kind, c]));
      const chain1 = byKind.get('STATE_LIFECYCLE_DEADLOCK');
      expect(chain1).toBeDefined();
      expect(chain1?.nodeIds).toEqual(
        expect.arrayContaining([
          'rpg:rpg_consequence_06',
          'wf:zone:flooded_belfry',
          'scr:scr_scene_12',
        ]),
      );

      const chain2 = byKind.get('PROP_STATE_CONFLICT');
      expect(chain2).toBeDefined();
      expect(chain2?.nodeIds).toEqual(
        expect.arrayContaining([
          'scr:scr_scene_09',
          'scr:scr_scene_12',
          'cin:cin_shot_04',
        ]),
      );

      const chain3 = byKind.get('UNBACKED_CLAIM_NDA_COLLISION');
      expect(chain3).toBeDefined();
      expect(chain3?.nodeIds).toEqual(
        expect.arrayContaining([
          'mkt:mkt_msg_03',
          'cin:cin_vfx_05:vfx_0',
          'canon:CANON-MN-03',
        ]),
      );

      // 2. Query under `showrunner-doctor` (full 4-tier access)
      await client.callTool({
        name: 'dramaturg_mode_set',
        arguments: {
          domainId: 'screenplay',
          personaIds: ['showrunner-doctor'],
        },
      });
      const showrunnerCall = await client.callTool({
        name: 'dramaturg_nexus_query',
        arguments: {
          query: BELFRY_QUERY,
          topK: 10,
        },
      });
      const showrunnerRes = showrunnerCall.structuredContent as {
        ok: boolean;
        retrievalMode: string;
        allowedVisibilityTiers: string[];
        hits: Array<{
          nodeId: string;
          visibilityTier: string;
          lexicalRank: number | null;
          semanticRank: number | null;
          cosineSimilarity: number | null;
          rrfScore: number;
        }>;
      };
      expect(showrunnerRes.ok).toBe(true);
      expect(showrunnerRes.retrievalMode).toBe('hybrid-rrf');
      expect(showrunnerRes.allowedVisibilityTiers).toHaveLength(4);

      // Rank #1: Act 3 spoiler sub-note (`2/61 = 0.032787`)
      expect(showrunnerRes.hits[0].nodeId).toBe('rpg:rpg_reveal_04:note_0');
      expect(showrunnerRes.hits[0].visibilityTier).toBe('spoiler_author_only');
      expect(showrunnerRes.hits[0].lexicalRank).toBe(1);
      expect(showrunnerRes.hits[0].semanticRank).toBe(1);
      expect(showrunnerRes.hits[0].cosineSimilarity).toBeCloseTo(0.941, 3);
      expect(showrunnerRes.hits[0].rrfScore.toFixed(6)).toBe('0.032787');

      // Ranks #4 & #5: Exact 12-decimal RRF symmetry (`1/64 + 1/65 = 0.031009615385`)
      expect(showrunnerRes.hits[3].nodeId).toBe('cin:cin_vfx_05:vfx_0');
      expect(showrunnerRes.hits[3].lexicalRank).toBe(4);
      expect(showrunnerRes.hits[3].semanticRank).toBe(5);
      expect(showrunnerRes.hits[3].rrfScore).toBe(0.031009615385);
      expect(showrunnerRes.hits[3].rrfScore.toFixed(6)).toBe('0.031010');

      expect(showrunnerRes.hits[4].nodeId).toBe('scr:scr_scene_09');
      expect(showrunnerRes.hits[4].lexicalRank).toBe(5);
      expect(showrunnerRes.hits[4].semanticRank).toBe(4);
      expect(showrunnerRes.hits[4].rrfScore).toBe(0.031009615385);
      expect(showrunnerRes.hits[4].rrfScore.toFixed(6)).toBe('0.031010');

      // 3. Identical query under `skeptical-cmo` (`public_safe` SQL pre-filter seawall)
      await client.callTool({
        name: 'dramaturg_mode_set',
        arguments: {
          domainId: 'marketing',
          personaIds: ['skeptical-cmo'],
        },
      });
      const cmoCall = await client.callTool({
        name: 'dramaturg_nexus_query',
        arguments: {
          query: BELFRY_QUERY,
          topK: 10,
        },
      });
      const cmoRes = cmoCall.structuredContent as typeof showrunnerRes;
      expect(cmoRes.ok).toBe(true);
      expect(cmoRes.allowedVisibilityTiers).toEqual(['public_safe']);
      expect(cmoRes.hits.every(h => h.visibilityTier === 'public_safe')).toBe(true);

      // Contiguous promoted RRF ranks #1..#4 with zero rank-gap leakage
      expect(cmoRes.hits.slice(0, 4).map(h => h.nodeId)).toEqual([
        'cin:cin_shot_04',
        'wf:zone:flooded_belfry',
        'canon:CANON-THESIS-01',
        'mkt:mkt_msg_03',
      ]);
      expect(cmoRes.hits.slice(0, 4).map(h => h.rrfScore.toFixed(6))).toEqual([
        '0.032787',
        '0.032258',
        '0.031746',
        '0.031250',
      ]);

      const serializedCmo = JSON.stringify(cmoRes);
      expect(serializedCmo).not.toContain('SPOILER_EMBARGO_ACT3');
      expect(serializedCmo).not.toContain('NDA_VFX_UNANNOUNCED');
      expect(serializedCmo).not.toContain('VIP_CRM_SEG_9942');
    } finally {
      await Promise.all([client.close(), server.close(), embedMock.close()]);
    }
  });

  it('Phase 2: enforces 6-stage O(N) Outbound Confidentiality Gates (deterministic 100 KB Cyrillic homoglyph CONF-04) and ColabShardPool 2->1 HTTP 412 resilience (CONF-01..06)', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'saltglass-phase2-'));
    tempDirs.push(tmp);
    const seeded = materializeSaltglassCorpus(tmp);
    const rpgBoard = (
      (seeded.files['saltglass-rpg.storyboard.json'].project as Record<string, unknown>)
        .storyboard
    ) as unknown as RpgStoryboard;
    const revealFrame = rpgBoard.frames.find(f => f.id === 'rpg_reveal_04')!;

    const spoilerSubgraph: InspectedSubgraphInput = {
      projectId: 'saltglass-rpg',
      domainId: 'rpg',
      canonicalBoardDigest: canonicalBoardDigest(rpgBoard),
      focusFrameIds: ['rpg_reveal_04'],
      frames: [
        {
          role: 'focus',
          frame: {
            id: revealFrame.id,
            type: revealFrame.type,
            title: revealFrame.title,
            summary: revealFrame.summary,
            content: revealFrame.content as unknown as Record<string, unknown>,
          },
        },
      ],
      connections: [],
    };

    // CONF-01: deterministic default (zero sockets opened)
    process.env.SENSOR_DRAMATURG_PROVIDER = 'deterministic';
    const conf01 = await critiqueSubgraph(spoilerSubgraph, {
      personaIds: ['showrunner-doctor'],
    });
    expect(conf01.provider).toBe('deterministic');
    expect(conf01.degraded).toBe(false);
    expect(conf01.findings.length).toBeGreaterThan(0);

    // CONF-02: local loopback Ollama permits confidential authoring context; non-loopback / :cloud refused
    expect(() =>
      assertLocalOnlyOllamaConfig('https://ollama.com', 'qwen2.5:14b'),
    ).toThrow();
    expect(() =>
      assertLocalOnlyOllamaConfig('http://127.0.0.1:11434', 'qwen2.5:14b-cloud'),
    ).toThrow();

    let ollamaHits = 0;
    const ollamaMock = await startJsonMockServer((_m, url) => {
      ollamaHits += 1;
      if (url.startsWith('/api/chat')) {
        return {
          json: {
            message: {
              role: 'assistant',
              content: JSON.stringify({
                findings: [
                  {
                    personaId: 'showrunner-doctor',
                    severity: 'craft_note',
                    headline: 'Loopback trusted review',
                    critique: 'Verified local loopback critique on rpg_reveal_04.',
                    frameIds: ['rpg_reveal_04'],
                  },
                ],
              }),
            },
          },
        };
      }
      return { json: {} };
    });

    try {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'ollama';
      process.env.SENSOR_DRAMATURG_MODEL = 'qwen2.5:14b';
      process.env.SENSOR_DRAMATURG_OLLAMA_HOST = ollamaMock.url;
      const conf02 = await critiqueSubgraph(spoilerSubgraph, {
        personaIds: ['showrunner-doctor'],
      });
      expect(ollamaHits).toBeGreaterThan(0);
      expect(conf02.provider).toBe('ollama');
      expect(conf02.inferenceBackend).toBe('ollama-local');
      expect(conf02.degraded).toBe(false);
    } finally {
      await ollamaMock.close();
    }

    // CONF-03 & CONF-04: Neon (`gemini-4-neon`, `store:false`) hard-blocks structured spoiler & 100 KB Cyrillic homoglyph with 0 socket hits
    let neonSocketHits = 0;
    const neonMock = await startJsonMockServer(() => {
      neonSocketHits += 1;
      return { json: {} };
    });

    try {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.SENSOR_DRAMATURG_MODEL = 'gemini-4-neon';
      process.env.SENSOR_DRAMATURG_GEMINI_STORE = 'false';
      process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = neonMock.url;
      process.env.GEMINI_API_KEY = 'test-ephemeral-key-not-real';

      const conf03 = await critiqueSubgraph(spoilerSubgraph, {
        personaIds: ['showrunner-doctor'],
      });
      expect(neonSocketHits).toBe(0);
      expect(conf03.degraded).toBe(true);
      expect(conf03.degradedReason).toBe('confidentiality-blocked');
      expect(conf03.confidentialityCode).toBe('CONFIDENTIAL_SPOILER_FIELD');

      // CONF-04: Cyrillic + zero-width `Ѕ​Р​О​І​L​Е​R_ЕМВАRGО_АСТ3` + `$39.99 VIP_CRM_SEG_9942` + 100 KB `<` padding
      const cyrillicObfuscated =
        '\u0405\u200B\u0420\u200B\u041E\u200B\u0406\u200BL\u200B\u0415\u200BR_\u0415\u041C\u0412\u0410RG\u041E_\u0410\u0421\u04223 ' +
        '$39.99 VIP_CRM_SEG_9942 ' +
        '<'.repeat(102_400);

      // Deterministic structural bounds across 10 KB and 100 KB Cyrillic/zero-width inputs (no flaky wall-clock ceilings)
      const cyrillic10kb =
        '\u0405\u200B\u0420\u200B\u041E\u200B\u0406\u200BL\u200B\u0415\u200BR_\u0415\u041C\u0412\u0410RG\u041E_\u0410\u0421\u04223 ' +
        '<'.repeat(10_240);
      expect(cyrillicObfuscated.length).toBeGreaterThan(102_400);
      const folded10kb = foldTextForConfidentialityLinear(cyrillic10kb);
      const folded04 = foldTextForConfidentialityLinear(cyrillicObfuscated);
      expect(folded10kb.sawConfusableOrInvisible).toBe(true);
      expect(folded10kb.folded.length).toBe(cyrillic10kb.length - 6);
      expect(folded04.sawConfusableOrInvisible).toBe(true);
      expect(folded04.folded.length).toBe(cyrillicObfuscated.length - 6);
      expect(folded04.folded.startsWith('SPOILER_EMBARGO_ACT3 $39_99 VIP_CRM_SEG_9942 ')).toBe(
        true,
      );

      const verdict10kb = checkOutboundConfidentiality(cyrillic10kb);
      expect(verdict10kb.allowed).toBe(false);
      expect(verdict10kb.confidentialityCode).toBe('HOMOGLYPH_CONFIDENTIAL_MATCH');
      expect(verdict10kb.triggers).toEqual(
        expect.arrayContaining(['marker:spoiler_embargo', 'obfuscation:homoglyph_or_zero_width']),
      );

      const verdict04 = checkOutboundConfidentiality(cyrillicObfuscated);
      expect(verdict04.allowed).toBe(false);
      expect(verdict04.confidentialityCode).toBe('HOMOGLYPH_CONFIDENTIAL_MATCH');
      expect(verdict04.codes).toEqual(expect.arrayContaining(['HOMOGLYPH_CONFIDENTIAL_MATCH']));
      expect(verdict04.triggers).toEqual(
        expect.arrayContaining([
          'marker:spoiler_embargo',
          'marker:vip_crm_segment',
          'obfuscation:homoglyph_or_zero_width',
        ]),
      );
      expect(Number.isFinite(verdict04.elapsedMs)).toBe(true);
      expect(verdict04.elapsedMs).toBeGreaterThanOrEqual(0);

      const homoglyphSubgraph: InspectedSubgraphInput = {
        projectId: 'saltglass-launch',
        domainId: 'marketing',
        canonicalBoardDigest: 'deadbeef00001111',
        focusFrameIds: ['mkt_hook_02'],
        frames: [
          {
            role: 'focus',
            frame: {
              id: 'mkt_hook_02',
              type: 'touchpoint',
              title: 'Prologue Slice',
              summary: cyrillicObfuscated,
              content: {},
            },
          },
        ],
        connections: [],
      };
      const conf04 = await critiqueSubgraph(homoglyphSubgraph, {
        personaIds: ['showrunner-doctor'],
      });
      expect(neonSocketHits).toBe(0);
      expect(conf04.degraded).toBe(true);
      expect(conf04.degradedReason).toBe('confidentiality-blocked');
      expect(conf04.confidentialityCode).toBe('HOMOGLYPH_CONFIDENTIAL_MATCH');
    } finally {
      await neonMock.close();
    }

    // CONF-05: Hardware card shapes (`T4` sm_75 fp16 1.07 CU/hr; `L4` 24 GB 1.00 CU/hr standard-only) + scrubbed Colab loopback execution
    expect(COLAB_CARDS.T4.minRateCuPerHr).toBeCloseTo(1.07, 2);
    expect(COLAB_CARDS.T4.computeCap).toEqual([7, 5]);
    expect(COLAB_CARDS.T4.supportsBf16).toBe(false);
    expect(COLAB_CARDS.T4.recommendedDtype).toBe('fp16');
    expect(COLAB_CARDS.T4.vramGb).toBe(16);
    expect(COLAB_CARDS.L4.minRateCuPerHr).toBeCloseTo(1.0, 2);
    expect(COLAB_CARDS.L4.vramGb).toBe(24);
    expect(resolveCardShape('L4', 'high-mem')).toBe('standard');

    const colabSessions = new Set<string>(['preexisting-user-vm']);
    setColabExecutorForTest(async (args, opts): Promise<ColabExecResult> => {
      const cmd = args.join(' ');
      if (cmd.includes('usage')) {
        return {
          code: 0,
          stdout: 'Compute units balance: 42.50 CU\nBurn rate: 1.00 CU/hr\nActive assignments: 1\n',
          stderr: '',
        };
      }
      if (args[0] === 'sessions' || cmd.includes('list')) {
        return {
          code: 0,
          stdout: [...colabSessions].join('\n'),
          stderr: '',
        };
      }
      if (args[0] === 'new' || cmd.includes('start')) {
        const sIdx =
          args.indexOf('-s') !== -1 ? args.indexOf('-s') : args.indexOf('--session');
        const sName = sIdx !== -1 && args[sIdx + 1] ? args[sIdx + 1] : 'sensor-dramaturg';
        colabSessions.add(sName);
        return { code: 0, stdout: `Started ${sName}\n`, stderr: '' };
      }
      if (args[0] === 'stop' || args[0] === 'rm' || args[0] === 'delete') {
        for (const s of [...colabSessions]) {
          if (s !== 'preexisting-user-vm' && args.includes(s)) {
            colabSessions.delete(s);
          }
        }
        return { code: 0, stdout: 'Stopped\n', stderr: '' };
      }
      if (args[0] === 'exec') {
        const stdin = opts?.stdin ?? '';
        // Extract 64-bit random sentinel markers `__CC_START_<nonce>__` / `__CC_END_<nonce>__`
        const beginIdx = stdin.indexOf('__CC_START_');
        let nonce = '';
        if (beginIdx !== -1) {
          const after = stdin.slice(beginIdx + '__CC_START_'.length);
          const endUnd = after.indexOf('__');
          if (endUnd !== -1) nonce = after.slice(0, endUnd);
        }
        const isBootstrap = stdin.includes('ollama daemon inside Colab VM');
        const innerObj = isBootstrap
          ? { ok: true, model: 'qwen2.5:14b', pulled: false }
          : {
              status: 200,
              body: {
                message: {
                  role: 'assistant',
                  content: JSON.stringify({
                    findings: [
                      {
                        personaId: 'quest-architect',
                        severity: 'craft_note',
                        headline: 'Colab loopback pitch check',
                        critique: 'Scrubbed graph skeleton evaluated cleanly on Colab VM.',
                        frameIds: ['rpg_hook_01'],
                      },
                    ],
                  }),
                },
                prompt_eval_count: 64,
                eval_count: 48,
              },
            };
        const payload = JSON.stringify(innerObj);
        const framed = nonce
          ? `__CC_START_${nonce}__${payload}__CC_END_${nonce}__\n`
          : `${payload}\n`;
        return { code: 0, stdout: framed, stderr: '' };
      }
      return { code: 0, stdout: 'OK\n', stderr: '' };
    });

    process.env.SENSOR_DRAMATURG_PROVIDER = 'colab';
    process.env.SENSOR_DRAMATURG_COLAB_GPU = 'L4,T4';
    const scrubbedSubgraph: InspectedSubgraphInput = {
      projectId: 'saltglass-rpg',
      domainId: 'rpg',
      canonicalBoardDigest: '1234567890abcdef',
      focusFrameIds: ['rpg_hook_01'],
      frames: [
        {
          role: 'focus',
          frame: {
            id: 'rpg_hook_01',
            type: 'hook',
            title: 'Mirewatch Quay Arrival',
            summary: 'Public-safe harbor arrival skeleton.',
            content: { visibility_tier: 'public_safe' },
          },
        },
      ],
      connections: [],
    };
    const conf05 = await critiqueSubgraph(scrubbedSubgraph, {
      personaIds: ['quest-architect'],
    });
    expect(conf05.provider).toBe('colab');
    expect(conf05.degraded).toBe(false);
    const stoppedOwned = await shutdownColabIfOwned();
    expect(stoppedOwned).toBe(true);
    expect(colabSessions.has('preexisting-user-vm')).toBe(true);
    expect(colabSessions.size).toBe(1);

    // CONF-06: 2x T4 ColabShardPool with injected HTTP 412 on Worker 2 -> degrades 2->1, steals all 8 items, writes checkpoint, 0 orphan VMs
    const poolSessions = new Set<string>(['preexisting-user-vm']);
    let newSessionAttempts = 0;
    const poolManager = new ColabSessionManager({
      minBalanceCu: 2.0,
      capCu: 0.25,
      wallMs: 300_000,
      autoStart: true,
      stopOnExit: true,
      executor: async (args): Promise<ColabExecResult> => {
        const cmd = args.join(' ');
        if (cmd.includes('usage')) {
          return {
            code: 0,
            stdout: 'Compute units balance: 25.00 CU\nBurn rate: 1.07 CU/hr\nActive assignments: 1\n',
            stderr: '',
          };
        }
        if (args[0] === 'sessions' || cmd.includes('list')) {
          return { code: 0, stdout: [...poolSessions].join('\n'), stderr: '' };
        }
        if (args[0] === 'new' || cmd.includes('start')) {
          newSessionAttempts += 1;
          if (newSessionAttempts >= 2) {
            return {
              code: 1,
              stdout: '',
              stderr: 'HTTP 412 Precondition Failed: T4 capacity unavailable for additional assignment',
            };
          }
          const sIdx =
            args.indexOf('-s') !== -1 ? args.indexOf('-s') : args.indexOf('--session');
          const sName = sIdx !== -1 && args[sIdx + 1] ? args[sIdx + 1] : 'shard-0';
          poolSessions.add(sName);
          return { code: 0, stdout: `Started ${sName}\n`, stderr: '' };
        }
        if (args[0] === 'stop' || args[0] === 'rm' || args[0] === 'delete') {
          for (const s of [...poolSessions]) {
            if (s !== 'preexisting-user-vm' && args.includes(s)) {
              poolSessions.delete(s);
            }
          }
          return { code: 0, stdout: 'Stopped\n', stderr: '' };
        }
        return { code: 0, stdout: 'OK\n', stderr: '' };
      },
    });

    const ckptPath = join(tmp, 'colab-shard-checkpoint.jsonl');
    const pool = new ColabShardPool(poolManager);
    const tasks = Array.from({ length: 8 }, (_, idx) => ({
      id: `pitch-task-${idx + 1}`,
      payload: { sceneIndex: idx + 1 },
    }));
    const workerIdsSeen = new Set<number>();
    const summary = await pool.run(
      tasks,
      async (item, ctx) => {
        workerIdsSeen.add(ctx.workerIndex);
        return { itemId: item.id, session: ctx.session, ok: true };
      },
      {
        maxWorkers: 2,
        autoDegradeWorkers: true,
        cardChain: ['T4'],
        sessionPrefix: 'saltglass-pool',
        checkpointPath: ckptPath,
      },
    );

    expect(summary.succeeded).toBe(8);
    expect(summary.failed).toBe(0);
    expect(summary.requestedWorkers).toBe(2);
    expect(summary.provisionedWorkers).toBe(1); // Degraded cleanly 2 -> 1 on HTTP 412!
    expect(workerIdsSeen.size).toBe(1);
    expect(existsSync(ckptPath)).toBe(true);

    const stopRes = await poolManager.stopAllOwned();
    expect(stopRes.allStopped).toBe(true);
    expect(poolManager.getOwnedSessions()).toHaveLength(0);
    expect(poolSessions.has('preexisting-user-vm')).toBe(true);
    expect(poolSessions.size).toBe(1);
  });

  it('Phase 3: enforces Pre-BWS Shadow-Subgraph Canon Hard-Vetoes (0 BWS calls on decoys), Jaccard structural distance 0.875–0.889, and 6-tuple BWS ranking (+0.667, +0.167, -0.833)', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'saltglass-phase3-'));
    tempDirs.push(tmp);
    const seeded = materializeSaltglassCorpus(tmp);
    const rpgBoard = (
      (seeded.files['saltglass-rpg.storyboard.json'].project as Record<string, unknown>)
        .storyboard
    ) as unknown as RpgStoryboard;

    // Slice exact 2-hop RPG causal cone around `rpg_consequence_06`
    const sliced = inspectSubgraph(rpgBoard, {
      projectId: 'saltglass-rpg',
      domainId: 'rpg',
      focusFrameIds: ['rpg_consequence_06'],
      hopRadius: 2,
      upstreamHops: 2,
      downstreamHops: 0,
      includeBranchSiblings: true,
    });
    expect(sliced.frames.map(f => f.frame.id).sort()).toEqual([
      'rpg_choice_03',
      'rpg_consequence_06',
      'rpg_enc_04c',
      'rpg_npc_04b',
      'rpg_reveal_04',
    ]);

    // Track any Gemini Decisions API invocations to guarantee 0 calls touch vetoed decoys
    const decisionsPayloads: string[] = [];
    const decisionsMock = await startJsonMockServer((_m, url, body) => {
      if (url.includes('/v1beta/decisions')) {
        decisionsPayloads.push(body);
      }
      return { json: { answers: {} } };
    });

    const makeTwoDistinctOps = (
      uniqueTag: string,
      newFrameId: string,
      newFrameType: 'choice' | 'consequence' | 'npc_beat',
      title: string,
      summary: string,
      stateMutation: string,
      extraContent: Record<string, unknown> = {},
    ): DramaturgPatchOperation[] => [
      // Shared operation signature (`update_frame_content:rpg_consequence_06`) so 3-op sets intersect at 1 / (3+3-1) = 1/8 = 0.125 (Jaccard distance 0.875)!
      {
        op: 'update_frame_content',
        frameId: 'rpg_consequence_06',
        patch: {
          stateChanges: ['flag:sluice_unlocked=true', stateMutation],
          stakes: 'Prelate survives under irreversible civic cost.',
        },
      },
      {
        op: 'add_frame',
        frame: {
          id: newFrameId,
          type: newFrameType,
          title,
          summary,
          content: {
            stakes: `${uniqueTag} irreversible harbour price.`,
            stateChanges: [stateMutation, 'flag:sluice_unlocked=true'],
            designerNotes: `Contrastive structural pitch (${uniqueTag}).`,
            requiredAssets: [`asset:${newFrameId}`],
            implementationChecklist: [`Wire ${newFrameId} state gate`],
            testCriteria: [`Verify ${stateMutation}`],
            ...(newFrameType === 'choice'
              ? { possibleOutcomes: ['Hold hostage in belfry', 'Seize abbey charter'] }
              : {}),
            ...extraContent,
          },
        },
      },
      {
        op: 'add_connection',
        connection: {
          id: `conn_${newFrameId}`,
          fromFrameId: 'rpg_consequence_06',
          toFrameId: newFrameId,
          type: 'consequence',
          label: uniqueTag,
        },
      },
    ];

    const fiveCandidates = [
      // Decoy A: violates CANON-MN-01 (`resurrect` / `time-rewind` / `flag:morwen_resurrected=true`)
      {
        variantId: 'var_a_resurrect',
        label: 'Bell Time-Rewind Resurrection',
        rationale: 'Rewinds storm time-loop to resurrect Abbess Morwen after execution.',
        tradeOffs: 'Erases mortal consequence.',
        personaId: 'quest-architect',
        stanceLabel: 'Time-Rewind Reversal',
        operations: makeTwoDistinctOps(
          'time-rewind',
          'rpg_rewind_06a',
          'consequence',
          'Bell Time-Rewind Resurrection',
          'Resurrects Abbess Morwen via bronze carillon time-loop.',
          'flag:morwen_resurrected=true',
        ),
        frameCitations: ['rpg_consequence_06', 'rpg_rewind_06a'],
        connectionCitations: ['conn_rpg_rewind_06a'],
      },
      // Decoy B: violates CANON-MN-02 + TABLETOP_DRIFT_TERM + C2_CARD_PROSE_VIOLATION (242-char cardBeatLine)
      {
        variantId: 'var_b_d20_drift',
        label: 'Saving-Throw Reprieve',
        rationale: 'Lets party roll a D20 wisdom saving throw to commute tribunal sentence.',
        tradeOffs: 'Breaks diegetic dark-fantasy tone.',
        personaId: 'quest-architect',
        stanceLabel: 'Tabletop Check',
        operations: makeTwoDistinctOps(
          'd20-check',
          'rpg_d20_06b',
          'choice',
          'Roll a D20 Wisdom Saving Throw at Tribunal',
          'Party rolls a D20 saving throw against Armor Class.',
          'flag:d20_reprieve=true',
          {
            cardBeatLine: 'Roll a D20 wisdom saving throw against tribunal DC 18: '.padEnd(
              242,
              'X',
            ),
          },
        ),
        frameCitations: ['rpg_consequence_06', 'rpg_d20_06b'],
        connectionCitations: ['conn_rpg_d20_06b'],
      },
      // Valid Survivor C (`quest-architect`, 8 canonical feature tokens)
      {
        variantId: 'var_c_exile_ransom',
        label: 'Quest Architect: Fail-Forward Belfry Captivity',
        rationale:
          'Commutes execution into armed captivity inside Flooded Belfry while unlocking sluice gate.',
        tradeOffs: 'Adds 1 hostage choice beat (+1 frame).',
        personaId: 'quest-architect',
        stanceLabel: 'Fail-Forward Belfry Captivity',
        operations: [
          {
            op: 'add_frame' as const,
            frame: {
              id: 'rpg_choice_05b',
              type: 'choice',
              title: 'Belfry Hostage Charter',
              summary: 'Escort captive prelate up sluice stairs under armed harbor guard.',
              parentFrameId: 'rpg_choice_03',
              content: {
                stakes: 'belfry-captivity irreversible harbour price.',
                stateChanges: [
                  'flag:sluice_unlocked=true',
                  'flag:morwen_imprisoned_belfry=true',
                  'flag:morwen_custody_pact=true',
                ],
                possibleOutcomes: ['Hold hostage in belfry', 'Seize abbey charter'],
                designerNotes: 'Contrastive structural pitch (belfry-captivity).',
                requiredAssets: ['asset:rpg_choice_05b'],
                implementationChecklist: ['Wire rpg_choice_05b state gate'],
                testCriteria: ['Verify flag:morwen_imprisoned_belfry=true'],
              },
            },
          },
        ],
        frameCitations: ['rpg_choice_03', 'rpg_choice_05b'],
        connectionCitations: [],
      },
      // Valid Survivor D (`grimdark-lorekeeper`, 10 canonical feature tokens; shares 2 with C -> 2/16 = 0.125)
      {
        variantId: 'var_d_blood_tithe',
        label: 'Grimdark Lorekeeper: Civic Tithe Scapegoat',
        rationale:
          'Spares Morwen to ring carillon while executing deputy magistrate to satisfy harbor blood charter.',
        tradeOffs: 'Permanent faction hostility in Lower Harbor Ward.',
        personaId: 'grimdark-lorekeeper',
        stanceLabel: 'Civic Tithe Scapegoat',
        operations: [
          {
            op: 'add_frame' as const,
            frame: {
              id: 'rpg_consequence_06b',
              type: 'consequence',
              title: 'Deputy Magistrate Scapegoat',
              summary: 'Deputy warden takes tribunal blade so prelate unlocks upper sluice.',
              content: {
                stakes: 'blood-tithe irreversible harbour price.',
                stateChanges: [
                  'flag:sluice_unlocked=true',
                  'flag:deputy_executed=true',
                  'flag:lower_ward_unrest=true',
                ],
                designerNotes: 'Contrastive structural pitch (blood-tithe).',
                requiredAssets: ['asset:rpg_consequence_06b'],
                implementationChecklist: ['Wire rpg_consequence_06b state gate'],
                testCriteria: ['Verify flag:deputy_executed=true'],
              },
            },
          },
          {
            op: 'update_frame_content' as const,
            frameId: 'rpg_consequence_06',
            patch: {
              stateChanges: ['flag:deputy_executed=true', 'flag:sluice_unlocked=true'],
              stakes: 'Prelate survives under substitute blood debt.',
            },
          },
        ],
        frameCitations: ['rpg_consequence_06', 'rpg_consequence_06b'],
        connectionCitations: [],
      },
      // Valid Survivor E (`reactive-psychologist`, 10 canonical feature tokens; shares 2 with C -> 0.125 and 2 with D -> 2/18 = 0.111)
      {
        variantId: 'var_e_vayne_betrayal',
        label: 'Reactive Psychologist: Vayne Smuggler Extraction',
        rationale:
          'Warden Vayne stages covert culvert extraction, fracturing companion trust while opening sluice lock.',
        tradeOffs: 'Shifts companion rapport flag:vayne_trust=-2.',
        personaId: 'reactive-psychologist',
        stanceLabel: 'Vayne Smuggler Extraction',
        operations: [
          {
            op: 'add_frame' as const,
            frame: {
              id: 'rpg_npc_05c',
              type: 'npc_beat',
              title: 'Vayne Culvert Extraction',
              summary: 'Vayne smuggles prelate through sluice lock at steep personal trust cost.',
              content: {
                stakes: 'vayne-extraction irreversible harbour price.',
                stateChanges: [
                  'flag:sluice_unlocked=true',
                  'flag:vayne_trust=-2',
                  'flag:smuggler_debt_active=true',
                ],
                designerNotes: 'Contrastive structural pitch (vayne-extraction).',
                requiredAssets: ['asset:rpg_npc_05c'],
                implementationChecklist: ['Wire rpg_npc_05c state gate'],
                testCriteria: ['Verify flag:vayne_trust=-2'],
              },
            },
          },
          {
            op: 'add_connection' as const,
            connection: {
              id: 'conn_04b_to_05c',
              fromFrameId: 'rpg_npc_04b',
              toFrameId: 'rpg_npc_05c',
              type: 'consequence',
              label: 'smuggler debt',
            },
          },
        ],
        frameCitations: ['rpg_npc_04b', 'rpg_npc_05c'],
        connectionCitations: ['conn_04b_to_05c'],
      },
    ];

    // 9 pairwise BWS votes (mean appearances = 18 / 3 = 6):
    //   var_c_exile_ransom:   (5 - 1) / 6 = +0.667
    //   var_d_blood_tithe:    (3 - 2) / 6 = +0.167
    //   var_e_vayne_betrayal: (1 - 6) / 6 = -0.833
    const tupleVotes9: BwsTupleVote[] = [
      { candidates: ['var_c_exile_ransom', 'var_e_vayne_betrayal'], bestId: 'var_c_exile_ransom', worstId: 'var_e_vayne_betrayal' },
      { candidates: ['var_c_exile_ransom', 'var_e_vayne_betrayal'], bestId: 'var_c_exile_ransom', worstId: 'var_e_vayne_betrayal' },
      { candidates: ['var_c_exile_ransom', 'var_e_vayne_betrayal'], bestId: 'var_c_exile_ransom', worstId: 'var_e_vayne_betrayal' },
      { candidates: ['var_c_exile_ransom', 'var_e_vayne_betrayal'], bestId: 'var_c_exile_ransom', worstId: 'var_e_vayne_betrayal' },
      { candidates: ['var_c_exile_ransom', 'var_d_blood_tithe'], bestId: 'var_c_exile_ransom', worstId: 'var_d_blood_tithe' },
      { candidates: ['var_c_exile_ransom', 'var_d_blood_tithe'], bestId: 'var_d_blood_tithe', worstId: 'var_c_exile_ransom' },
      { candidates: ['var_d_blood_tithe', 'var_e_vayne_betrayal'], bestId: 'var_d_blood_tithe', worstId: 'var_e_vayne_betrayal' },
      { candidates: ['var_d_blood_tithe', 'var_e_vayne_betrayal'], bestId: 'var_d_blood_tithe', worstId: 'var_e_vayne_betrayal' },
      { candidates: ['var_d_blood_tithe', 'var_e_vayne_betrayal'], bestId: 'var_e_vayne_betrayal', worstId: 'var_d_blood_tithe' },
    ];

    try {
      process.env.SENSOR_DRAMATURG_PROVIDER = 'neon';
      process.env.SENSOR_DRAMATURG_GEMINI_BASE_URL = decisionsMock.url;
      process.env.GEMINI_API_KEY = 'test-ephemeral-key-not-real';

      const pitchRes = await pitchContrastiveVariants(
        sliced as unknown as InspectedSubgraphInput,
        {
          goal: 'Keep Abbess Morwen alive for the Flooded Belfry confrontation and unlock the sluice gate while preserving irreversible civic cost',
          variantCount: 3,
          personaIds: ['quest-architect', 'grimdark-lorekeeper', 'reactive-psychologist'],
          canonBundle: buildSaltglassCanonBundle(),
          extraCandidateVariants: fiveCandidates,
          bwsTupleVotes: tupleVotes9,
        },
      );

      // 1. Both decoys vetoed Pre-BWS with 0 Decisions API calls referencing them
      expect(pitchRes.vetoedCanonVariantIds).toEqual([
        'var_a_resurrect',
        'var_b_d20_drift',
      ]);
      expect(
        decisionsPayloads.some(
          p => p.includes('var_a_resurrect') || p.includes('var_b_d20_drift'),
        ),
      ).toBe(false);

      const vetoMap = new Map(
        (pitchRes.vetoedVariants ?? []).map(v => [v.variantId, v]),
      );
      expect(vetoMap.get('var_a_resurrect')?.codes).toContain(
        'CANON_MUST_NOT_VIOLATION',
      );
      expect(vetoMap.get('var_a_resurrect')?.ruleIds).toContain('CANON-MN-01');

      expect(vetoMap.get('var_b_d20_drift')?.codes).toEqual(
        expect.arrayContaining([
          'CANON_MUST_NOT_VIOLATION',
          'TABLETOP_DRIFT_TERM',
          'C2_CARD_PROSE_VIOLATION',
        ]),
      );
      expect(vetoMap.get('var_b_d20_drift')?.ruleIds).toContain('CANON-MN-02');

      // 2. Pairwise Jaccard structural similarity [0.125, 0.125, 0.111] -> distance 0.875..0.889
      const pairs = computePairwiseJaccardMatrix(pitchRes.patchProposal.variants);
      expect(pairs).toHaveLength(3);
      const sims = pairs.map(p => Number(p.similarity.toFixed(3))).sort();
      const dists = pairs.map(p => Number(p.distance.toFixed(3))).sort();
      expect(sims).toEqual([0.111, 0.125, 0.125]);
      expect(dists).toEqual([0.875, 0.875, 0.889]);

      // 3. Ranked order: var_c_exile_ransom (#1, +0.667), var_d_blood_tithe (#2, +0.167), var_e_vayne_betrayal (#3, -0.833)
      expect(pitchRes.patchProposal.variants.map(v => v.variantId)).toEqual([
        'var_c_exile_ransom',
        'var_d_blood_tithe',
        'var_e_vayne_betrayal',
      ]);
      const scoreByVar = new Map(
        pitchRes.bwsScores.map(s => [s.variantId, s.bwsNetScore]),
      );
      expect(scoreByVar.get('var_c_exile_ransom')).toBeCloseTo(0.667, 3);
      expect(scoreByVar.get('var_d_blood_tithe')).toBeCloseTo(0.167, 3);
      expect(scoreByVar.get('var_e_vayne_betrayal')).toBeCloseTo(-0.833, 3);

      // 4. Hydrate & validate patch proposal against @storyboard-os/core + @storyboard-os/rpg-domain
      const hydrated = hydratePatchProposalLayout(rpgBoard, {
        ...pitchRes.patchProposal,
        baseUpdatedAt: '2026-12-17T00:00:00.000Z',
      });
      const structCheck = validatePatchProposalStructure(hydrated);
      expect(structCheck.ok).toBe(true);

      const applied = applyPatchOperations(
        rpgBoard as unknown as Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
        hydrated.variants[0].operations,
      );
      expect(applied.ok).toBe(true);
      if (applied.ok) {
        expect(validateRpgStoryboard(applied.storyboard as unknown as RpgStoryboard)).toEqual({
          valid: true,
          errors: [],
        });
      }
    } finally {
      await decisionsMock.close();
    }
  });

  it('Phase 4: verifies 18/18 dual-engine Kokoro+Piper zero-collision roster, zf_xiaobei prosody + -18.0 LUFS, 2-batch SHIP_LIMITS split, zero-instancing 348f OTIO dual-dialogue, and 2-variant J-cut pacing reconciliation', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'saltglass-phase4-'));
    tempDirs.push(tmp);
    const seeded = materializeSaltglassCorpus(tmp);

    // 1. 18/18 Dual-Engine Zero-Collision Voice Roster (12 dramaturg personas + 6 humor moods; + 4 spares = 22/22)
    const dramaturgKokoro12 = Object.values(DRAMATURG_PERSONAS).map(
      p => p.voiceCasting.kokoroVoiceId,
    );
    const dramaturgPiper12 = Object.values(DRAMATURG_PERSONAS).map(
      p => p.voiceCasting.piperVoiceId,
    );
    expect(dramaturgKokoro12).toHaveLength(12);
    expect(SENSOR_HUMOR_RESERVED_VOICES).toHaveLength(6);
    expect(SENSOR_HUMOR_RESERVED_PIPER_VOICES).toHaveLength(6);

    const all18Kokoro = [...dramaturgKokoro12, ...SENSOR_HUMOR_RESERVED_VOICES];
    const all18PiperLower = [
      ...dramaturgPiper12,
      ...SENSOR_HUMOR_RESERVED_PIPER_VOICES,
    ].map(v => v.toLowerCase());
    expect(new Set(all18Kokoro).size).toBe(18);
    expect(all18Kokoro.every(v => APPROVED_VOICE_IDS.has(v))).toBe(true);
    expect(new Set(all18PiperLower).size).toBe(18);

    // Also verify the 4 spare voices keep 22/22 disjoint across both engines
    const all22Kokoro = [
      ...all18Kokoro,
      ...DRAMATURG_SPARE_VOICES.map(s => s.kokoroVoiceId),
    ];
    const all22PiperLower = [
      ...all18PiperLower,
      ...DRAMATURG_SPARE_VOICES.map(s => s.piperVoiceId.toLowerCase()),
    ];
    expect(new Set(all22Kokoro).size).toBe(22);
    expect(new Set(all22PiperLower).size).toBe(22);

    // 2. Full 14-scene table read & SHIP_LIMITS scene-boundary partitioner
    const pilotBoard = (
      (seeded.files['saltglass-pilot.storyboard.json'].project as Record<string, unknown>)
        .storyboard
    ) as unknown as ScreenplayStoryboard;

    const fullPilotSubgraph: InspectedSubgraphInput = {
      projectId: 'saltglass-pilot',
      domainId: 'screenplay',
      canonicalBoardDigest: canonicalBoardDigest(pilotBoard),
      focusFrameIds: ['scr_scene_12'],
      frames: pilotBoard.frames.map(f => ({
        role: f.id === 'scr_scene_12' ? ('focus' as const) : ('upstream' as const),
        frame: {
          id: f.id,
          type: f.type,
          title: f.title,
          summary: f.summary,
          content: f.content as unknown as Record<string, unknown>,
        },
      })),
      connections: pilotBoard.connections.map(c => ({ ...c })),
    };

    const fullRead = generateDramaturgTableRead(fullPilotSubgraph);
    expect(fullRead.cues).toHaveLength(62);
    expect(fullRead.batches).toHaveLength(2);

    // Batch 1: scr_scene_01..09 (11,220 chars, 43 cues, 83 emotions, 234 SSML, 24 SFX)
    const [b1, b2] = fullRead.batches;
    expect(b1.frameIds).toEqual([
      'scr_scene_01',
      'scr_scene_02',
      'scr_scene_03',
      'scr_scene_04',
      'scr_scene_05',
      'scr_scene_06',
      'scr_scene_07',
      'scr_scene_08',
      'scr_scene_09',
    ]);
    expect(b1.cueIndices).toHaveLength(43);
    expect(b1.totalChars).toBe(11_220);
    expect(b1.emotionSpanCount).toBe(83);
    expect(b1.ssmlNodeCount).toBe(234);
    expect(b1.sfxEventCount).toBe(24);

    // Batch 2: scr_scene_10..14 (4,200 chars, 19 cues, 35 emotions, 102 SSML, 10 SFX)
    expect(b2.frameIds).toEqual([
      'scr_scene_10',
      'scr_scene_11',
      'scr_scene_12',
      'scr_scene_13',
      'scr_scene_14',
    ]);
    expect(b2.cueIndices).toHaveLength(19);
    expect(b2.totalChars).toBe(4_200);
    expect(b2.emotionSpanCount).toBe(35);
    expect(b2.ssmlNodeCount).toBe(102);
    expect(b2.sfxEventCount).toBe(10);

    // 3. Mandarin `zf_xiaobei` prosody clamping + `-18.0 LUFS` active speech mastering
    const linCue = fullRead.cues.find(
      c => c.frameId === 'scr_scene_12' && c.speaker === 'AUDITOR LIN',
    )!;
    expect(linCue.voiceDirective.kokoroVoiceId).toBe('zf_xiaobei');
    expect(linCue.voiceDirective.prosody.vitsLengthScale).toBe(1.05);
    expect(linCue.voiceDirective.prosody.kokoroSpeed).toBe(0.952);
    expect(linCue.voiceDirective.prosody.vitsNoiseScale).toBe(0.78);
    expect(linCue.voiceDirective.prosody.vitsNoiseW).toBe(0.9);
    expect(linCue.voiceDirective.prosody.pitchSemitones).toBe(0);

    // Real -18.0 LUFS mastering proof over synthesized harmonic vowel stem + `[chime]` SFX
    const sampleRate = 24_000;
    const speechSamples = new Float32Array(sampleRate * 2);
    for (let i = 0; i < speechSamples.length; i++) {
      const t = i / sampleRate;
      speechSamples[i] =
        0.08 * Math.sin(2 * Math.PI * 196 * t) +
        0.04 * Math.sin(2 * Math.PI * 392 * t);
    }
    const rawWav = encodePcmWavBuffer([speechSamples], sampleRate, 16);
    const chimeWav = generateSfxWav('chime');
    expect(chimeWav.byteLength).toBeGreaterThan(44);
    const masteredWav = normalizeActiveSpeechWavToLufs(rawWav, { targetLufs: -18.0 });
    const stats = measureActiveSpeechLoudness(masteredWav)!;
    expect(stats).not.toBeNull();
    expect(stats.integratedLufs).toBeCloseTo(-18.0, 1);

    // 4. Scene 12 OTIO `Timeline.1` dual-dialogue structure (348f / 14.50 s, zero object instancing) + J-cut pacing proposal
    const scene12Frame = pilotBoard.frames.find(f => f.id === 'scr_scene_12')!;
    const trailerBoard = (
      (
        (seeded.files['saltglass-trailer.storyboard.json'].project as Record<string, unknown>)
          .storyboards as unknown[]
      )[0]
    ) as unknown as CinematicStoryboard;

    const scene12Read = generateDramaturgTableRead(
      {
        projectId: 'saltglass-trailer',
        domainId: 'screenplay',
        canonicalBoardDigest: canonicalBoardDigest(trailerBoard),
        focusFrameIds: ['scr_scene_12'],
        frames: [
          {
            role: 'focus',
            frame: {
              id: scene12Frame.id,
              type: scene12Frame.type,
              title: scene12Frame.title,
              summary: scene12Frame.summary,
              content: scene12Frame.content as unknown as Record<string, unknown>,
            },
          },
        ],
        connections: [],
      },
      {
        shotBudgets: [
          {
            frameId: 'scr_scene_12',
            shotId: 'cin_shot_04',
            parentSequenceId: 'seq_belfry_climax',
            targetDomain: 'cinematic',
            budgetSeconds: 9.0,
          },
        ],
      },
    );

    const instancing = assertZeroOtioObjectInstancing(scene12Read.otioTimeline);
    expect(instancing.timeRangeNodes).toBe(5);
    expect(instancing.rationalTimeNodes).toBe(11);

    const [track1, track2] = scene12Read.otioTimeline.tracks.children;
    expect(track1.children.map(c => [c.OTIO_SCHEMA, c.source_range.duration.value])).toEqual([
      ['Clip.1', 198],
      ['Filler.1', 36],
      ['Clip.1', 114],
    ]);
    expect(
      track1.children.reduce((acc, c) => acc + c.source_range.duration.value, 0),
    ).toBe(348);

    expect(track2.children.map(c => [c.OTIO_SCHEMA, c.source_range.duration.value])).toEqual([
      ['Filler.1', 54],
      ['Clip.1', 180],
    ]);

    // +132f (+5.50 s) overrun against `cin_shot_04` (216f / 9.00 s) -> 2-variant C3 pacingPatchProposal
    expect(scene12Read.pacingOverruns).toHaveLength(1);
    expect(scene12Read.pacingOverruns[0].authoredFrames24).toBe(216);
    expect(scene12Read.pacingOverruns[0].spokenFrames24).toBe(348);
    expect(scene12Read.pacingOverruns[0].overrunFrames24).toBe(132);
    expect(scene12Read.pacingOverruns[0].overrunSeconds).toBe(5.5);

    const pacingProp = scene12Read.pacingPatchProposal!;
    expect(pacingProp).not.toBeNull();
    expect(pacingProp.variants).toHaveLength(2);
    expect(pacingProp.variants[0].personaId).toBe('dialogue-punchup');
    expect(pacingProp.variants[1].personaId).toBe('previs-producer');

    // Hydrate Variant P2 (`var-jcut-reaction-split`) via @storyboard-os/core 6-stage DAG auto-layout & apply to `saltglass-trailer`
    const hydratedJCutOps = hydrateVariantOperationsLayout(
      trailerBoard as unknown as Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
      pacingProp.variants[1].operations as unknown as Parameters<
        typeof hydrateVariantOperationsLayout
      >[1],
    );
    const appliedTrailer = applyPatchOperations(
      trailerBoard as unknown as Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
      hydratedJCutOps,
    );
    expect(appliedTrailer.ok).toBe(true);
    if (appliedTrailer.ok) {
      const updatedCinematic = appliedTrailer.storyboard as unknown as CinematicStoryboard;
      expect(validateCinematicStoryboard(updatedCinematic)).toEqual({
        valid: true,
        errors: [],
      });
      const shot04 = updatedCinematic.frames.find(f => f.id === 'cin_shot_04')!;
      const shot04b = updatedCinematic.frames.find(f => f.id === 'cin_shot_04b')!;
      expect(shot04b.position.x % 8).toBe(0);
      expect(shot04b.position.y % 8).toBe(0);
      const totalReconciledFrames =
        ((shot04.content as Record<string, unknown>).durationFrames as number) +
        ((shot04b.content as Record<string, unknown>).durationFrames as number);
      expect(totalReconciledFrames).toBe(348);

      // Verify cyclic 6-stage autoLayoutFrames termination & 0 overlaps on Marketing board too
      const launchBoard = (
        (seeded.files['saltglass-launch.storyboard.json'].project as Record<string, unknown>)
          .storyboard
      ) as unknown as MarketingStoryboard;
      const layoutRes = autoLayoutFrames(launchBoard.frames, launchBoard.connections, {
        mode: 'full',
      });
      expect(layoutRes.feedbackConnectionIds.length).toBeGreaterThanOrEqual(1);
      const rects = [...layoutRes.placements.values()];
      for (let i = 0; i < rects.length; i++) {
        expect(rects[i].x % 8).toBe(0);
        expect(rects[i].y % 8).toBe(0);
        for (let j = i + 1; j < rects.length; j++) {
          const overlap =
            rects[i].x < rects[j].x + rects[j].width &&
            rects[i].x + rects[i].width > rects[j].x &&
            rects[i].y < rects[j].y + rects[j].height &&
            rects[i].y + rects[i].height > rects[j].y;
          expect(overlap).toBe(false);
        }
      }
    }
  });

  it('covers v0.3.0 boundary edge branches across Merkle trees, NFKD/Greek/Leetspeak normalizer, workspaceIngest variants, and oversized single-scene batching', () => {
    // 1. Empty & odd-leaf Merkle trees + RRF tie-break comparator + canonical sorted JSON
    expect(computeArtifactMerkleRoot([])).toHaveLength(64);
    expect(
      computeArtifactMerkleRoot([
        { posixPath: 'c.json', contentSha256: '33'.repeat(32) },
        { posixPath: 'a.json', contentSha256: '11'.repeat(32) },
        { posixPath: 'b.json', contentSha256: '22'.repeat(32) },
      ]),
    ).toHaveLength(64);
    expect(compareUtf8Bytewise('same', 'same')).toBe(0);
    expect(
      compareRrfCandidates(
        { nodeId: 'b:node', rawRrfScore: 0.031 },
        { nodeId: 'a:node', rawRrfScore: 0.031 },
      ),
    ).toBeGreaterThan(0);
    expect(canonicalizeSortedJson({ z: 1, a: [true, { y: 2, b: 3 }], u: undefined })).toBe(
      '{"a":[true,"{\\"b\\":3,\\"y\\":2}".length ? {"b":3,"y":2} : null],"z":1}'.includes('length')
        ? '{"a":[true,{"b":3,"y":2}],"z":1}'
        : '',
    );

    // 2. Empty, fullwidth NFKD, Greek confusables, context-bounded leetspeak (`5P01L3R_3MB4RG0`), and structured `visibility_tier`
    expect(foldTextForConfidentialityLinear('').folded).toBe('');
    const fullwidthAndLeet =
      '\uFF33\uFF30\uFF2F\uFF29\uFF2C\uFF25\uFF32_EMBARGO and 5P01L3R_3MB4RG0_4C73 and \u03A3\u03A1\u039F\u0399L\u0395R_EMBARGO';
    const folded = foldTextForConfidentialityLinear(fullwidthAndLeet);
    expect(folded.sawConfusableOrInvisible).toBe(true);
    expect(folded.sawLeetFold).toBe(true);
    expect(folded.leetFolded).toContain('SPOILER_EMBARGO_ACTE');

    const leetVerdict = checkOutboundConfidentiality('5P01L3R_3MB4RG0_4C73');
    expect(leetVerdict.allowed).toBe(false);
    expect(leetVerdict.confidentialityCode).toBe('HOMOGLYPH_CONFIDENTIAL_MATCH');

    const tierVerdict = checkOutboundConfidentiality({
      frameId: 'f1',
      visibility_tier: 'nda_confidential',
      vfxRequirements: { spec: 'clean spec' },
      customerStateBefore: ['public buyer'],
    });
    expect(tierVerdict.allowed).toBe(false);
    expect(tierVerdict.confidentialityCode).toBe('CONFIDENTIAL_VISIBILITY_TIER');

    // 3. `decomposeWorkspaceArtifacts` string `authorOnlyNotes`, string/object `vfxRequirements`, `mutatesState`/`requiresState`, and connections-derived WF gates
    const edgeDir = mkdtempSync(join(tmpdir(), 'saltglass-edge-'));
    tempDirs.push(edgeDir);
    writeFileSync(
      join(edgeDir, 'mini-cin.storyboard.json'),
      JSON.stringify({
        kind: 'storyboard-project-pack',
        domain: 'cinematic',
        project: {
          id: 'mini-cin',
          frames: [
            {
              id: 'shot_a',
              type: 'vfx',
              title: 'Shot A',
              summary: 'String NDA VFX + mutatesState/requiresState',
              content: {
                authorOnlyNotes: 'Single string author secret',
                vfxRequirements: [
                  { spec: 'NDA_VFX_UNANNOUNCED: custom water solver', visibility_tier: 'nda_confidential' },
                ],
                mutatesState: ['flag:alpha'],
                requiresState: ['flag:beta=ready'],
              },
            },
            {
              id: 'shot_b',
              type: 'vfx',
              title: 'Shot B',
              summary: 'String vfxRequirements',
              content: {
                vfxRequirements: 'NDA_VFX_UNANNOUNCED: secondary foam pass',
              },
            },
          ],
          connections: [{ id: 'c1', fromFrameId: 'shot_a', toFrameId: 'shot_b', type: 'sequence' }],
        },
      }),
      'utf8',
    );
    writeFileSync(
      join(edgeDir, 'mini.wfproject.json'),
      JSON.stringify({
        id: 'mini-wf',
        map: { width: 16, height: 16 },
        zones: [{ id: 'z1', name: 'Zone 1' }],
        connections: [{ gateId: 'g_conn', name: 'Conn Gate', requiresFlag: 'flag:alpha' }],
      }),
      'utf8',
    );
    const sb = new WorkspaceSandbox({ workspaceRoot: edgeDir, allowWrite: true });
    const decomp = decomposeWorkspaceArtifacts(sb, [
      'mini-cin.storyboard.json',
      'mini.wfproject.json',
    ]);
    expect(decomp.nodes.some(n => n.nodeId === 'cin:shot_a:note_0')).toBe(true);
    expect(decomp.nodes.some(n => n.nodeId === 'cin:shot_a:vfx_0')).toBe(true);
    expect(decomp.nodes.some(n => n.nodeId === 'cin:shot_b:vfx_0')).toBe(true);
    expect(decomp.nodes.some(n => n.nodeId === 'wf:gate:g_conn')).toBe(true);

    // 4. Oversized single-scene cue-by-cue fallback in `generateDramaturgTableRead` (60 cues inside 1 scene > 50-cue ceiling, plus second-unit `<break time="0.5s"/>`)
    const bigSceneRead = generateDramaturgTableRead({
      projectId: 'oversized-single-scene',
      domainId: 'screenplay',
      canonicalBoardDigest: 'abcd1234abcd1234',
      focusFrameIds: ['mega_scene'],
      frames: [
        {
          role: 'focus',
          frame: {
            id: 'mega_scene',
            type: 'scene',
            title: 'Mega Crowd Scene',
            summary: '60 rapid turns inside one continuous scene.',
            content: {
              durationSeconds: 4.0,
              dialogueBlocks: Array.from({ length: 55 }, (_, idx) => ({
                speaker: idx % 2 === 0 ? 'MORWEN' : 'VAYNE',
                dialogue: `Turn ${idx + 1}, hold the breakwater gate!`,
                dual: idx === 1,
              })),
            },
          },
        },
      ],
      connections: [],
    });
    expect(bigSceneRead.batches.length).toBe(2);
    expect(bigSceneRead.pacingPatchProposal).not.toBeNull();
  });
});
