// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/saltglass.coverage.test.ts ──────────
//
// Real-boundary branch & edge-case verification across the Project Saltglass
// modules (`workspaceIngest`, `nexus/store`, `confidentiality`,
// `confidentialityNormalizer`, `bws`, `tasteEngine`, `voiceSoundboard`,
// `engine`) so defensive fallbacks, schema migrations, and seawalls have
// comprehensive branch coverage.
//
// ─────────────────────────────────────────────────────────────────────────────

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import {
  computePairwiseJaccardMatrix,
  jaccardSimilarityAndDistance,
  rankVariantsWithActiveBws,
  scoreExplicitBwsTuples,
} from './bws.js';
import type {
  DramaturgPatchVariant,
  InspectedSubgraphInput,
} from './contracts/boundary.js';
import { critiqueSubgraph, pitchContrastiveVariants } from './engine.js';
import {
  applyPatchOperationsToShadowSubgraph,
  buildDefaultCanonBundle,
  evaluateCanonCheck4D,
  validateRawCandidatePreBws,
} from './integrations/tasteEngine.js';
import {
  assertSafeSoundboardSidecarUrl,
  generateDramaturgTableRead,
  normalizeKokoroVoiceId,
  partitionCuesIntoShipBatches,
} from './integrations/voiceSoundboard.js';
import { MAX_SANDBOX_PAYLOAD_BYTES, WorkspaceSandbox } from './nexus/sandbox.js';
import { ingestIntoNexus, queryNexus } from './nexus/store.js';
import { decomposeWorkspaceArtifacts } from './nexus/workspaceIngest.js';
import {
  checkOutboundConfidentiality,
  scrubSubgraphForPersonas,
} from './providers/confidentiality.js';
import {
  foldTextForConfidentialityLinear,
  inspectStructuredProvenanceLinear,
} from './providers/confidentialityNormalizer.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('Project Saltglass — Branch & Seawall Edge-Case Coverage', () => {
  it('exercises workspaceIngest schema variants, visibility tags, state syntax, and payload limits', () => {
    const root = makeTempDir('dramaturg-ingest-edges-');

    // 1. Oversized artifact (> MAX_SANDBOX_PAYLOAD_BYTES) rejected fail-closed
    const hugePath = join(root, 'huge.json');
    writeFileSync(hugePath, Buffer.alloc(MAX_SANDBOX_PAYLOAD_BYTES + 64, 0x20));
    const sandbox = new WorkspaceSandbox({ workspaceRoot: root, allowWrite: true });
    expect(() => decomposeWorkspaceArtifacts(sandbox, ['huge.json'])).toThrow(
      /exceeds MAX_SANDBOX_PAYLOAD_BYTES/,
    );

    // 2. Empty file hits 0-byte readSync branch and rejects invalid JSON
    writeFileSync(join(root, 'empty.json'), '');
    expect(() => decomposeWorkspaceArtifacts(sandbox, ['empty.json'])).toThrow();

    // 3. Single `project.storyboard` object + flat `project.frames` fallback + rich edge branches
    writeFileSync(
      join(root, 'screenplay-single.storyboard.json'),
      JSON.stringify({
        kind: 'storyboard-project-pack',
        domain: 'screenplay-storyboard',
        project: {
          storyboard: {
            frames: [
              { id: '' }, // skipped missing id
              {
                id: 'scr_edge_1',
                visibility_tier: 'nda_confidential',
                content: {
                  slugline: 'INT. BELL VAULT - NIGHT',
                  actionLines: ['Sable lifts the lantern.', '', 42],
                  dialogue: ['SABLE: Hold the rope.', ''],
                  dialogueBlocks: [
                    null,
                    { speaker: 'SABLE', lines: ['Stay quiet.', 99] },
                    { character: 'MARROW', dialogue: 'The tide already turned.' },
                  ],
                  authorOnlyNotes: ['Secret twist A', '  ', 'Secret twist B'],
                  vfxRequirements: 'NDA_FINALE_VFX bell shatter wave',
                  zoneId: 'zone:bell_vault',
                  mutatesState: ['bare_flag', '', '=bad', 'key_empty=', 'prop:lantern=lit', 123],
                  requiresState: ['door_open=true', '', 456],
                  depictsEntities: ['wf:entity:sable', 'npc:marrow', 'bell_crane', ''],
                  requiredProps: ['wf:item:salt_bell', 'prop:rope_hook', ''],
                  adaptsBeats: ['rpg:quest_01', ''],
                  governedByCanon: ['canon:CANON-01', 'CANON-02', ''],
                  requiresProof: true,
                  hasTransitionGate: true,
                  allowZoneJump: true,
                },
              },
              {
                id: 'scr_edge_2',
                // no content object, defaults exercised
              },
            ],
            connections: [
              { id: '', fromFrameId: 'a', toFrameId: 'b' }, // skipped invalid
              { id: 'c1', fromFrameId: 'scr_edge_1', toFrameId: 'scr_edge_2' },
            ],
          },
        },
      }),
    );

    // 4. Flat `project.frames` Cinematic + Marketing packs with array VFX, unbacked vs backed claims, materializeStateAnchors:false
    writeFileSync(
      join(root, 'cinematic-flat.storyboard.json'),
      JSON.stringify({
        kind: 'storyboard-project-pack',
        domain: 'cinematic',
        project: {
          frames: [
            {
              id: 'cin_flat_1',
              title: 'Harbor Wide',
              summary: 'Opening sweep',
              visibility_tier: 'invalid_tier_falls_back',
              content: {
                vfxRequirements: [
                  'Public mist layer',
                  'NDA_WATER_SIM confidential sim',
                  { description: 'Spec from description', visibility_tier: 'nda_confidential' },
                  { text: 'Non-NDA text spec' },
                  {},
                ],
                stateChanges: ['bell_rung=true'],
                entryConditions: ['harbor_unlocked=true'],
                materializeStateAnchors: false,
              },
            },
          ],
          connections: [],
        },
      }),
    );

    writeFileSync(
      join(root, 'marketing-claims.storyboard.json'),
      JSON.stringify({
        kind: 'storyboard-project-pack',
        domain: 'marketing',
        project: {
          id: 'mkt-proj',
          storyboards: [
            {
              frames: [
                {
                  id: 'mkt_backed',
                  content: {
                    claimId: 'claim.backed',
                    coreMessage: 'Proven zero-egress architecture',
                    evidenceLockSha256: 'abc123def456',
                  },
                },
                {
                  id: 'mkt_unbacked_nda',
                  content: {
                    claimId: 'claim.unbacked',
                    referencedNdaNodeId: 'cin:cin_flat_1:vfx_1',
                  },
                },
              ],
            },
          ],
        },
      }),
    );

    // 5. World Forge project using `connections` fallback for gates + diverse visibility tiers & missing optionals
    writeFileSync(
      join(root, 'world.wfproject.json'),
      JSON.stringify({
        map: { width: 10, height: 10 },
        zones: [
          { id: '' },
          {
            id: 'bell_vault',
            visibility_tier: 'nda_confidential',
            requiredFlags: ['door_open=true', '', 99],
          },
        ],
        districts: [{ id: '' }, { id: 'harbor_ward', visibility_tier: 'spoiler_author_only' }],
        landmarks: [{ id: '' }, { id: 'old_lighthouse' }],
        entityPlacements: [{}, { id: 'sable' }],
        itemPlacements: [{}, { id: 'salt_bell' }],
        connections: [
          { from: 'a', to: 'b' }, // non-gate ignored
          { id: '' }, // skipped missing gate id
          { gateId: 'vault_arch', requiresFlag: 'bell_rung=true' },
          { id: 'empty_flag_gate', requiresFlag: '   ' },
        ],
      }),
    );

    // 6. Canon ruleset with minimal defaults + unknown JSON file ignored cleanly
    writeFileSync(
      join(root, 'canon.json'),
      JSON.stringify({
        rules: [{}, { id: 'CANON-01', kind: 'must_not' }, { ruleId: 'CANON-02' }],
      }),
    );
    writeFileSync(join(root, 'misc.json'), JSON.stringify({ unrelated: true }));

    const result = decomposeWorkspaceArtifacts(sandbox, [
      'screenplay-single.storyboard.json',
      'cinematic-flat.storyboard.json',
      'marketing-claims.storyboard.json',
      'world.wfproject.json',
      'canon.json',
      'misc.json',
    ]);

    expect(result.artifactDigests).toHaveLength(6);
    expect(result.merkleRootSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.nodes.some(n => n.nodeId === 'scr:scr_edge_1:note_0')).toBe(true);
    expect(result.nodes.some(n => n.nodeId === 'scr:scr_edge_1:note_1')).toBe(true);
    expect(result.nodes.some(n => n.nodeId === 'scr:scr_edge_1:vfx_0')).toBe(true);
    expect(result.nodes.some(n => n.nodeId === 'cin:cin_flat_1:vfx_1')).toBe(true);
    expect(result.nodes.some(n => n.nodeId === 'cin:cin_flat_1:vfx_2')).toBe(true);
    expect(result.nodes.some(n => n.nodeId === 'wf:gate:vault_arch')).toBe(true);
    expect(result.nodes.some(n => n.nodeId === 'canon:CANON-01')).toBe(true);
  });

  it('exercises confidentiality normalizer leet @->A, circular provenance, multiple emails, and multiple secret prefixes', () => {
    const folded = foldTextForConfidentialityLinear('ND@_CONFIDENTI@L P@TCH');
    expect(folded.leetFolded).toContain('NDA_CONFIDENTIAL');

    // Non-object & circular object provenance walk
    expect(inspectStructuredProvenanceLinear(null).codes).toHaveLength(0);
    const circular: Record<string, unknown> = {
      empty: '',
      authorOnlyNotes: '   ', // blank skipped
      nested: { plainField: 'safe text' },
    };
    circular.self = circular;
    const circScan = inspectStructuredProvenanceLinear(circular);
    expect(circScan.codes).toHaveLength(0);

    // Non-empty provenance key + duplicate trigger dedup
    const tagged = inspectStructuredProvenanceLinear({
      authorOnlyNotes: 'First spoiler',
      nested: { authorOnlyNotes: 'Second spoiler', unreleasedSpoiler: true },
    });
    expect(tagged.codes).toContain('CONFIDENTIAL_SPOILER_FIELD');

    // Multiple `@` signs (invalid short domain skipped, second valid email caught) + multiple secret prefixes
    const fakeGhpPrefix = 'ghp_short ';
    const realGhpLike = `ghp_${'A1b2C3d4E5f6'.repeat(3)}`;
    const verdict = checkOutboundConfidentiality(
      `Contact bad@x.c first, then director@saltglass.studio with ${fakeGhpPrefix} and ${realGhpLike}.`,
    );
    expect(verdict.allowed).toBe(false);
    expect(verdict.codes).toContain('PII_DETECTED');
    expect(verdict.codes).toContain('SECRET_DETECTED');

    // scrubSubgraphForPersonas with unknown persona (empty forbidden) & frame missing content
    const baseSubgraph: InspectedSubgraphInput = {
      projectId: 'p1',
      domainId: 'rpg',
      canonicalBoardDigest: 'digest123456',
      focusFrameIds: ['f1'],
      frames: [
        { frame: { id: 'f1', type: 'beat', title: 'Beat 1', summary: 'Summary' }, hopDistance: 0 },
        {
          frame: {
            id: 'f2',
            type: 'beat',
            title: 'Beat 2',
            summary: 'Summary 2',
            content: { authorOnlyNotes: 'Hidden', designerNotes: 'Visible' },
          },
          hopDistance: 1,
        },
        {
          frame: {
            id: 'f3',
            type: 'beat',
            title: 'Classified Beat',
            summary: 'Filtered whole frame',
            content: { sourceTag: 'rpg:authorOnlyNotes' },
          },
          hopDistance: 2,
        },
      ],
      connections: [],
    };
    const unchanged = scrubSubgraphForPersonas(baseSubgraph, ['unknown-persona-id']);
    expect(unchanged).toBe(baseSubgraph);
    const scrubbed = scrubSubgraphForPersonas(baseSubgraph, ['skeptical-cmo']);
    expect(scrubbed.frames).toHaveLength(2);
    expect(scrubbed.frames[1]?.frame.content).not.toHaveProperty('authorOnlyNotes');
    expect(scrubbed.frames[1]?.frame.content).toHaveProperty('designerNotes');
  });

  it('exercises BWS boundary guards, outbound confidentiality fallback, and Taste Engine C2/connection rules', async () => {
    expect(jaccardSimilarityAndDistance(new Set(), new Set())).toEqual({
      similarity: 1,
      distance: 0,
    });
    expect(computePairwiseJaccardMatrix([])).toEqual([]);
    expect(scoreExplicitBwsTuples([], []).scores).toEqual([]);

    const sampleVariants: DramaturgPatchVariant[] = [
      {
        variantId: 'v1',
        personaId: 'quest-architect',
        stanceLabel: 'Consequence First',
        label: 'Branch A',
        rationale: 'Adds an explicit consequence branch on Frame f1.',
        tradeOffs: 'Adds one extra gate check before harbor exit.',
        operations: [
          {
            op: 'update_frame_meta',
            frameId: 'f1',
            title: 'Consequence Gate',
            summary: 'Locks harbor exit until proof is shown.',
          },
        ],
      },
      {
        variantId: 'v2',
        personaId: 'pacing-hawk',
        stanceLabel: 'Cut Drag',
        label: 'Branch B',
        rationale: 'Tightens transition pacing across Frame f1.',
        tradeOffs: 'Compresses quiet ambient harbor beat.',
        operations: [
          {
            op: 'add_frame',
            frame: {
              id: 'f_new',
              type: 'beat',
              title: 'Rapid Cut',
              summary: 'Immediate harbor bell response.',
              content: { beatLine: 'Bell rings twice.' },
            },
          },
        ],
      },
    ];

    // Outbound confidentiality block inside rankVariantsWithActiveBws falls back deterministically
    const rankedBlocked = await rankVariantsWithActiveBws(sampleVariants, {
      goal: 'Keep NDA_CONFIDENTIAL ending twist intact',
    });
    expect(rankedBlocked.scores).toHaveLength(2);

    const evalSubgraph: InspectedSubgraphInput = {
      projectId: 'p1',
      domainId: 'rpg',
      canonicalBoardDigest: 'board123456',
      focusFrameIds: ['f1'],
      frames: [
        { frame: { id: 'f1', type: 'beat', title: 'Start', summary: 'Opening' }, hopDistance: 0 },
        { frame: { id: 'f2', type: 'beat', title: 'End', summary: 'Closing' }, hopDistance: 1 },
      ],
      connections: [{ id: 'c_del', fromFrameId: 'f1', toFrameId: 'f2', type: 'sequence' }],
    };

    // Pre-BWS raw candidate C2 violation on `update_frame_meta`
    const c2Veto = await validateRawCandidatePreBws({
      subgraph: evalSubgraph,
      variantId: 'v_long_meta',
      operations: [
        {
          op: 'update_frame_meta',
          frameId: 'f1',
          title: 'X'.repeat(95),
          summary: 'Line 1\nLine 2',
        },
      ],
    });
    expect(c2Veto?.codes).toContain('C2_CARD_PROSE_VIOLATION');

    // applyPatchOperationsToShadowSubgraph exercising remove_connection + evaluateCanonCheck4D
    const shadowed = applyPatchOperationsToShadowSubgraph(evalSubgraph, [
      { op: 'remove_connection', connectionId: 'c_del' },
    ]);
    expect(shadowed.connections).toHaveLength(0);
    const canon4d = await evaluateCanonCheck4D(shadowed, {
      canonBundle: buildDefaultCanonBundle('rpg'),
    });
    expect(typeof canon4d.scores.passGate).toBe('boolean');

    // engine.ts critiqueSubgraph + pitchContrastiveVariants with custom variantCount & canonBundle
    const critique = await critiqueSubgraph(evalSubgraph, { focusQuestion: 'Check pacing.' });
    expect(critique.findings.length).toBeGreaterThan(0);

    const pitch = await pitchContrastiveVariants(evalSubgraph, {
      goal: 'Add branching harbor tension',
      variantCount: 2,
      canonBundle: {
        canonId: 'test-canon',
        version: '1.0.0',
        domainId: 'rpg',
        rules: [
          {
            ruleId: 'CANON-TEST-01',
            polarity: 'must_not',
            dimension: 'continuityCoherence',
            statement: 'Must never allow "time travel portals" in harbor',
          },
        ],
      },
    });
    expect(pitch.patchProposal.variants.length).toBeGreaterThanOrEqual(2);
  });

  it('exercises Nexus SQLite schema migration, validation guards, domain filters, offline embedder fallback, and Voice Soundboard edge cases', async () => {
    const dir = makeTempDir('dramaturg-store-legacy-');
    const sandbox = new WorkspaceSandbox({ workspaceRoot: dir, allowWrite: true });
    const { dbPath } = sandbox.resolveNexusDbPath('write');
    mkdirSync(dirname(dbPath), { recursive: true });

    // Create a pre-v0.3 (v0.2.0) SQLite schema missing `visibility_tier`, `merkle_root_sha256`, and `artifact_digests_json` to hit ALTER TABLE migrations
    const rawDb = new DatabaseSync(dbPath);
    rawDb.exec(`
      CREATE TABLE nexus_nodes (
        node_id TEXT PRIMARY KEY,
        domain TEXT NOT NULL,
        project_id TEXT NOT NULL,
        entity_kind TEXT NOT NULL,
        title TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        body_text TEXT NOT NULL DEFAULT '',
        source_tag TEXT NOT NULL DEFAULT 'public',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        content_sha256 TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE nexus_receipts (
        receipt_id TEXT PRIMARY KEY,
        ingested_at TEXT NOT NULL,
        source_digest TEXT NOT NULL,
        bundle_sha256 TEXT NOT NULL,
        node_count INTEGER NOT NULL,
        edge_count INTEGER NOT NULL,
        embedder_id TEXT NOT NULL
      );
    `);
    rawDb.close();

    // Invalid domain and invalid predicate guards
    await expect(
      ingestIntoNexus({
        sandbox,
        nodes: [
          {
            nodeId: 'bad:1',
            domain: 'not-a-domain' as never,
            projectId: 'p1',
            entityKind: 'beat',
            title: 'Bad',
            summary: '',
            bodyText: '',
          },
        ],
        edges: [],
      }),
    ).rejects.toThrow(/Invalid Nexus domain/);

    await expect(
      ingestIntoNexus({
        sandbox,
        nodes: [
          {
            nodeId: 'rpg:ok1',
            domain: 'rpg',
            projectId: 'p1',
            entityKind: 'beat',
            title: 'OK 1',
            summary: 'Harbor bell',
            bodyText: 'Harbor bell rings at dusk',
            visibilityTier: 'nda_confidential',
          },
          {
            nodeId: 'scr:ok2',
            domain: 'screenplay',
            projectId: 'p1',
            entityKind: 'scene',
            title: 'OK 2',
            summary: 'Vault scene',
            bodyText: 'Harbor bell echoes in vault',
            visibilityTier: 'nda_confidential',
          },
        ],
        edges: [
          {
            edgeId: 'e-bad',
            predicate: 'NOT_A_PREDICATE' as never,
            fromNodeId: 'rpg:ok1',
            toNodeId: 'scr:ok2',
          },
        ],
      }),
    ).rejects.toThrow(/Invalid Nexus edge predicate/);

    // Valid ingest with `flag:*_dead` lifecycle state fact
    const ingestRes = await ingestIntoNexus({
      sandbox,
      nodes: [
        {
          nodeId: 'rpg:death_beat',
          domain: 'rpg',
          projectId: 'p1',
          entityKind: 'beat',
          title: 'Warden Falls',
          summary: 'Warden dies at the bell tower',
          bodyText: 'Warden falls at the bell tower',
          visibilityTier: 'spoiler_author_only',
        },
        {
          nodeId: 'scr:after_beat',
          domain: 'screenplay',
          projectId: 'p1',
          entityKind: 'scene',
          title: 'Warden Speaks',
          summary: 'Warden speaks again illegally',
          bodyText: 'Warden speaks at harbor bell',
          visibilityTier: 'nda_confidential',
        },
      ],
      edges: [
        {
          edgeId: 'e-seq',
          predicate: 'CONTINUITY_DEPENDS_ON',
          fromNodeId: 'rpg:death_beat',
          toNodeId: 'scr:after_beat',
        },
      ],
      stateFacts: [
        {
          nodeId: 'rpg:death_beat',
          op: 'mutates',
          stateKey: 'flag:warden_dead',
          stateValue: 'true',
        },
        {
          nodeId: 'scr:after_beat',
          op: 'requires',
          stateKey: 'entity:warden',
          stateValue: 'alive',
        },
      ],
    });
    expect(ingestRes.contradictions.some(c => c.kind === 'STATE_LIFECYCLE_DEADLOCK')).toBe(true);

    // Domain-filtered query + throwing embedder hitting EMBEDDER_OFFLINE_LEXICAL_FALLBACK
    const q = await queryNexus({
      sandbox,
      query: 'Warden bell',
      domains: ['rpg'],
      personaId: 'showrunner-doctor',
      embedder: {
        embedderId: 'offline-test-embedder',
        embedBatch: async () => {
          throw new Error('simulated embedder offline');
        },
      },
    });
    expect(q.hits.every(h => h.domain === 'rpg')).toBe(true);
    expect(q.advisories).toContain('EMBEDDER_OFFLINE_LEXICAL_FALLBACK');

    // Voice Soundboard sidecar SSRF & protocol guards + SSML break seconds & empty batching
    expect(() => assertSafeSoundboardSidecarUrl('not a url')).toThrow(/Invalid Voice Soundboard/);
    expect(() => assertSafeSoundboardSidecarUrl('ws://127.0.0.1:11435')).toThrow(
      /Unsupported Voice Soundboard protocol/,
    );
    expect(() => assertSafeSoundboardSidecarUrl('http://evil.example.com:11435')).toThrow(
      /Refusing non-loopback/,
    );
    expect(assertSafeSoundboardSidecarUrl('http://localhost:11435').hostname).toBe('localhost');
    expect(normalizeKokoroVoiceId('jf_nezuko', 'af_bella')).toBe('jf_nezumi');
    expect(normalizeKokoroVoiceId('unknown_voice_xyz', 'af_bella')).toBe('af_bella');
    expect(partitionCuesIntoShipBatches([])).toEqual([]);

    // Table read with XML characters (&, <, >) and string dialogue fallback
    const tr = generateDramaturgTableRead({
      projectId: 'p1',
      domainId: 'screenplay',
      canonicalBoardDigest: 'trdigest1234',
      focusFrameIds: ['sc1'],
      frames: [
        {
          frame: {
            id: 'sc1',
            type: 'scene',
            title: 'Harbor & Bell <Night>',
            summary: 'Sable > Marrow',
            content: {
              involvedCharacters: ['SABLE'],
              dialogue: 'Hold the lantern & watch <east> > west!',
            },
          },
          hopDistance: 0,
        },
      ],
      connections: [],
    });
    expect(tr.cues.length).toBeGreaterThan(0);

    // Seconds-unit `<break time="0.5s"/>` and unclosed `<break ` in partitionCuesIntoShipBatches
    const secBatches = partitionCuesIntoShipBatches([
      {
        ...tr.cues[0]!,
        annotatedLine: 'Hello <break time="0.5s"/> world <break unclosed',
      },
    ]);
    expect(secBatches[0]?.totalBreakMs).toBe(500);
  });
});
