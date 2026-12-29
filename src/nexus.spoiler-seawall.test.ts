// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus.spoiler-seawall.test.ts ───────
//
// Regression & fast-check property tests for [P1] e3320be5:
//   1. Unprefixed `content.authorOnlyNotes` isolation & stripping during
//      subgraph ingestion (parent stays `public_safe` with zero spoiler bytes,
//      child note isolated as `spoiler_author_only` / `rpg:authorOnlyNotes`).
//   2. Marketing persona (`skeptical-cmo`, `launch-marshal`,
//      `direct-response-chief`) spoiler seawall across lexical FTS5, substring
//      fallback, 768-d hybrid RRF, and connected edges, while narrative personas
//      (`quest-architect`) retrieve isolated author notes.
//   3. Closure of explicit `sourceTag: 'public'` / `visibilityTier: 'public_safe'`
//      bypass for both prefixed `CONFIDENTIAL_TAG_KEYS` and unprefixed
//      colon-delimited segments, plus query-time `metadataHasForbiddenKey`
//      blocking of legacy unprefixed confidential rows.
//   4. Canonical ID parity (`src/nexus/ids.ts`) across Storyboard OS subgraphs,
//      `.storyboard.json` Project Packs, `.wfproject.json` World Forge files,
//      and Taste Engine canon files — joining seamlessly to `wf:zone:<zoneId>`
//      and `canon:<ruleId>` vertices without duplicate disconnected nodes and
//      enabling `evaluateGraphContradictions`.
//
// ─────────────────────────────────────────────────────────────────────────────

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import type { DramaturgDomain, InspectedSubgraphInput } from './contracts/boundary.js';
import type { TasteCanonBundle } from './integrations/tasteEngine.js';
import type { ConfidentialTagKey, NexusDomain } from './nexus/contracts.js';
import {
  buildAuthorNoteEdgeId,
  buildAuthorNoteNodeId,
  buildCanonRuleEdgeId,
  buildCanonRuleNodeId,
  buildClaimAnchorNodeId,
  buildConnectionEdgeId,
  buildFrameNodeId,
  buildStateAnchorNodeId,
  buildVfxSubnodeEdgeId,
  buildVfxSubnodeId,
  buildWorldForgeDistrictNodeId,
  buildWorldForgeEntityNodeId,
  buildWorldForgeGateNodeId,
  buildWorldForgeItemNodeId,
  buildWorldForgeLandmarkNodeId,
  buildWorldForgeZoneNodeId,
  buildZoneAnchorEdgeId,
  nexusDomainPrefix,
} from './nexus/ids.js';
import { WorkspaceSandbox } from './nexus/sandbox.js';
import {
  NEXUS_VECTOR_DIM,
  extractNexusGraphFromSubgraph,
  ingestIntoNexus,
  normalizeVector768,
  queryNexus,
  type NexusVectorEmbedder,
} from './nexus/store.js';
import { decomposeWorkspaceArtifacts } from './nexus/workspaceIngest.js';

const MARKETING_PERSONAS = [
  'skeptical-cmo',
  'launch-marshal',
  'direct-response-chief',
] as const;

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeDeterministic768(seed: number): Float32Array {
  const arr = new Array<number>(NEXUS_VECTOR_DIM);
  for (let i = 0; i < NEXUS_VECTOR_DIM; i++) {
    arr[i] = Math.sin((seed + 1) * (i + 1) * 0.17) + (i % 11 === seed % 11 ? 1.25 : 0.05);
  }
  return normalizeVector768(arr)!;
}

function makeKeywordEmbedder(secretToken: string): NexusVectorEmbedder {
  const lower = secretToken.toLowerCase();
  return {
    embedderId: 'seawall-test:768',
    async embedBatch(texts) {
      return texts.map((t, idx) =>
        makeDeterministic768(t.toLowerCase().includes(lower) ? 99 : idx + 3),
      );
    },
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('Nexus Canonical IDs & Spoiler Seawall ([P1] e3320be5)', () => {
  it('isolates unprefixed content.authorOnlyNotes into spoiler_author_only child nodes and strips spoilers from public_safe parent frames', async () => {
    const wsDir = makeTempDir('nexus-spoiler-iso-');
    const sandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: true });

    const secretA = 'XYZZY_CRIMSON_LEDGER_ACT3_BETRAYAL';
    const secretB = 'XYZZY_SECOND_HIDDEN_REVEAL';

    const subgraph: InspectedSubgraphInput = {
      projectId: 'saltglass-rpg',
      domainId: 'rpg',
      canonicalBoardDigest: 'digest-spoiler-iso-01',
      focusFrameIds: ['rpg_reveal_04'],
      frames: [
        {
          role: 'focus',
          frame: {
            id: 'rpg_reveal_04',
            type: 'reveal',
            title: 'Harbor Archive Discovery',
            summary: 'Public harbor customs discovery beat.',
            content: {
              designerNotes: 'Establishes the harbor customs dispute.',
              zoneId: 'smuggler_sluice',
              authorOnlyNotes: [secretA, '   ', secretB],
            },
          },
        },
        {
          role: 'downstream',
          frame: {
            id: 'rpg_hook_05',
            type: 'choice',
            title: 'Pier Watch Confrontation',
            summary: 'Watchmen question the crew at dusk.',
            content: {
              designerNotes: 'Public pier interrogation beat.',
              zoneId: 'smuggler_sluice',
              authorOnlyNotes: 'XYZZY_SINGLE_STRING_TWIST',
            },
          },
        },
      ],
      connections: [
        {
          id: 'conn_01',
          fromFrameId: 'rpg_reveal_04',
          toFrameId: 'rpg_hook_05',
          type: 'sequence',
        },
      ],
    };

    // 1. Direct extraction verification
    const extracted = extractNexusGraphFromSubgraph(subgraph);
    const parent04 = extracted.nodes.find(n => n.nodeId === 'rpg:rpg_reveal_04');
    const note04_0 = extracted.nodes.find(n => n.nodeId === 'rpg:rpg_reveal_04:note_0');
    const note04_1 = extracted.nodes.find(n => n.nodeId === 'rpg:rpg_reveal_04:note_1');
    const parent05 = extracted.nodes.find(n => n.nodeId === 'rpg:rpg_hook_05');
    const note05_0 = extracted.nodes.find(n => n.nodeId === 'rpg:rpg_hook_05:note_0');

    expect(parent04).toBeDefined();
    expect(parent04?.sourceTag).toBeUndefined();
    expect(parent04?.bodyText).not.toContain(secretA);
    expect(parent04?.bodyText).not.toContain(secretB);
    expect(parent04?.bodyText).not.toContain('authorOnlyNotes');
    expect(parent04?.metadata).not.toHaveProperty('authorOnlyNotes');
    expect(JSON.stringify(parent04?.metadata)).not.toContain(secretA);

    expect(note04_0).toBeDefined();
    expect(note04_0?.visibilityTier).toBe('spoiler_author_only');
    expect(note04_0?.sourceTag).toBe('rpg:authorOnlyNotes');
    expect(note04_0?.bodyText).toBe(secretA);

    expect(note04_1).toBeDefined();
    expect(note04_1?.visibilityTier).toBe('spoiler_author_only');
    expect(note04_1?.sourceTag).toBe('rpg:authorOnlyNotes');
    expect(note04_1?.bodyText).toBe(secretB);

    expect(parent05?.bodyText).not.toContain('XYZZY_SINGLE_STRING_TWIST');
    expect(parent05?.metadata).not.toHaveProperty('authorOnlyNotes');
    expect(note05_0?.visibilityTier).toBe('spoiler_author_only');
    expect(note05_0?.sourceTag).toBe('rpg:authorOnlyNotes');
    expect(note05_0?.bodyText).toBe('XYZZY_SINGLE_STRING_TWIST');

    expect(
      extracted.edges.some(
        e =>
          e.predicate === 'CONTINUITY_DEPENDS_ON' &&
          e.fromNodeId === 'rpg:rpg_reveal_04:note_0' &&
          e.toNodeId === 'rpg:rpg_reveal_04',
      ),
    ).toBe(true);

    // 2. Persist into SQLite with 768-d hybrid vectors & inspect persisted rows directly
    const embedder = makeKeywordEmbedder(secretA);
    const ingestRes = await ingestIntoNexus({
      sandbox,
      subgraph,
      embedder,
    });
    expect(ingestRes.dryRun).toBe(false);

    const { dbPath } = sandbox.resolveNexusDbPath('read');
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const parentRow = db
        .prepare(
          'SELECT source_tag, visibility_tier, body_text, metadata_json FROM nexus_nodes WHERE node_id = ?',
        )
        .get('rpg:rpg_reveal_04') as {
        source_tag: string;
        visibility_tier: string;
        body_text: string;
        metadata_json: string;
      };
      expect(parentRow.source_tag).toBe('public');
      expect(parentRow.visibility_tier).toBe('public_safe');
      expect(parentRow.body_text).not.toContain(secretA);
      expect(parentRow.body_text).not.toContain(secretB);
      expect(parentRow.metadata_json).not.toContain('authorOnlyNotes');
      expect(parentRow.metadata_json).not.toContain(secretA);

      const noteRow = db
        .prepare(
          'SELECT source_tag, visibility_tier, body_text FROM nexus_nodes WHERE node_id = ?',
        )
        .get('rpg:rpg_reveal_04:note_0') as {
        source_tag: string;
        visibility_tier: string;
        body_text: string;
      };
      expect(noteRow.source_tag).toBe('rpg:authorOnlyNotes');
      expect(noteRow.visibility_tier).toBe('spoiler_author_only');
      expect(noteRow.body_text).toBe(secretA);
    } finally {
      db.close();
    }

    // 3. Marketing personas receive ZERO hits or connected edges referencing authorOnlyNotes
    for (const personaId of MARKETING_PERSONAS) {
      // Lexical-only queries for the secret tokens must return ZERO hits
      for (const secretQuery of [secretA, secretB, 'XYZZY_SINGLE_STRING_TWIST']) {
        const lexRes = await queryNexus({
          sandbox,
          query: secretQuery,
          personaId,
        });
        expect(lexRes.hits).toHaveLength(0);
      }

      // Hybrid-RRF queries (lexical + 768-d vectors) must return ZERO spoiler nodes or edges
      for (const query of [secretA, secretB, 'XYZZY_SINGLE_STRING_TWIST', 'Harbor Archive Discovery', '']) {
        const res = await queryNexus({
          sandbox,
          query,
          personaId,
          embedder,
        });
        expect(res.allowedVisibilityTiers).toEqual(['public_safe']);
        const serializedPayload = JSON.stringify({
          hits: res.hits,
          contradictions: res.contradictions,
        });
        expect(serializedPayload).not.toContain(secretA);
        expect(serializedPayload).not.toContain(secretB);
        expect(serializedPayload).not.toContain('XYZZY_SINGLE_STRING_TWIST');
        expect(serializedPayload).not.toContain(':note_');
        for (const hit of res.hits) {
          expect(hit.visibilityTier).toBe('public_safe');
          expect(hit.sourceTag).toBe('public');
          for (const edge of hit.connectedEdges) {
            expect(edge.fromNodeId).not.toContain(':note_');
            expect(edge.toNodeId).not.toContain(':note_');
          }
        }
      }

      // Marketing persona CAN still retrieve the clean public_safe parent frame
      const publicHitRes = await queryNexus({
        sandbox,
        query: 'Harbor Archive Discovery',
        personaId,
      });
      expect(publicHitRes.hits.some(h => h.nodeId === 'rpg:rpg_reveal_04')).toBe(true);
    }

    // 4. Narrative persona (`quest-architect`) CAN retrieve the isolated authorOnlyNotes child node
    const narrativeRes = await queryNexus({
      sandbox,
      query: secretA,
      personaId: 'quest-architect',
      embedder,
    });
    expect(narrativeRes.hits.some(h => h.nodeId === 'rpg:rpg_reveal_04:note_0')).toBe(true);
    const noteHit = narrativeRes.hits.find(h => h.nodeId === 'rpg:rpg_reveal_04:note_0');
    expect(noteHit?.visibilityTier).toBe('spoiler_author_only');
    expect(noteHit?.sourceTag).toBe('rpg:authorOnlyNotes');
  });

  it('prevents explicit sourceTag="public" and visibilityTier="public_safe" from bypassing confidential classification and blocks legacy unprefixed confidential rows at query time', async () => {
    const wsDir = makeTempDir('nexus-public-bypass-');
    const sandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: true });

    const cases: ReadonlyArray<{
      readonly nodeId: string;
      readonly domain: NexusDomain;
      readonly metadata: Record<string, unknown>;
      readonly expectedSourceTag: ConfidentialTagKey;
      readonly expectedTier: 'spoiler_author_only' | 'nda_confidential';
      readonly secretToken: string;
    }> = [
      {
        nodeId: 'rpg:spoof_unprefixed_author',
        domain: 'rpg',
        metadata: { authorOnlyNotes: 'SPOOF_TOK_UNPREFIXED_AUTHOR' },
        expectedSourceTag: 'rpg:authorOnlyNotes',
        expectedTier: 'spoiler_author_only',
        secretToken: 'SPOOF_TOK_UNPREFIXED_AUTHOR',
      },
      {
        nodeId: 'rpg:spoof_prefixed_author',
        domain: 'rpg',
        metadata: { 'rpg:authorOnlyNotes': 'SPOOF_TOK_PREFIXED_AUTHOR' },
        expectedSourceTag: 'rpg:authorOnlyNotes',
        expectedTier: 'spoiler_author_only',
        secretToken: 'SPOOF_TOK_PREFIXED_AUTHOR',
      },
      {
        nodeId: 'cin:spoof_unprefixed_spoiler',
        domain: 'cinematic',
        metadata: { unreleasedSpoiler: 'SPOOF_TOK_UNPREFIXED_CIN' },
        expectedSourceTag: 'cinematic:unreleasedSpoiler',
        expectedTier: 'nda_confidential',
        secretToken: 'SPOOF_TOK_UNPREFIXED_CIN',
      },
      {
        nodeId: 'scr:spoof_unprefixed_nda',
        domain: 'screenplay',
        metadata: { ndaLocked: true },
        expectedSourceTag: 'screenplay:ndaLocked',
        expectedTier: 'nda_confidential',
        secretToken: 'SPOOF_TOK_UNPREFIXED_NDA',
      },
      {
        nodeId: 'mkt:spoof_unprefixed_embargo',
        domain: 'marketing',
        metadata: { embargoed: '2027-06-01' },
        expectedSourceTag: 'marketing:embargoed',
        expectedTier: 'nda_confidential',
        secretToken: 'SPOOF_TOK_UNPREFIXED_EMBARGO',
      },
      {
        nodeId: 'rpg:spoof_nested_author',
        domain: 'rpg',
        metadata: { nested: { authorOnlyNotes: 'SPOOF_TOK_NESTED_AUTHOR' } },
        expectedSourceTag: 'rpg:authorOnlyNotes',
        expectedTier: 'spoiler_author_only',
        secretToken: 'SPOOF_TOK_NESTED_AUTHOR',
      },
      {
        nodeId: 'scr:spoof_meta_tier',
        domain: 'screenplay',
        metadata: { visibility_tier: 'nda_confidential' },
        expectedSourceTag: 'screenplay:ndaLocked',
        expectedTier: 'nda_confidential',
        secretToken: 'SPOOF_TOK_META_TIER',
      },
    ];

    await ingestIntoNexus({
      sandbox,
      nodes: cases.map(c => ({
        nodeId: c.nodeId,
        domain: c.domain,
        projectId: 'spoof-proj',
        entityKind: 'beat',
        title: `Spoof ${c.secretToken}`,
        summary: `Summary ${c.secretToken}`,
        bodyText: c.secretToken,
        sourceTag: 'public',
        visibilityTier: 'public_safe',
        metadata: c.metadata,
      })),
    });

    const { dbPath } = sandbox.resolveNexusDbPath('write');
    const db = new DatabaseSync(dbPath);
    try {
      for (const c of cases) {
        const row = db
          .prepare('SELECT source_tag, visibility_tier FROM nexus_nodes WHERE node_id = ?')
          .get(c.nodeId) as { source_tag: string; visibility_tier: string };
        expect(row.source_tag).toBe(c.expectedSourceTag);
        expect(row.visibility_tier).toBe(c.expectedTier);
      }

      // Inject a legacy pre-fix SQLite row directly to verify query-time `metadataHasForbiddenKey`
      // blocks unprefixed `authorOnlyNotes` across FTS5, substring fallback, AND vector legs!
      const legacyToken = 'LEGACY_UNPREFIXED_ROW_SECRET';
      db.prepare(
        `
        INSERT INTO nexus_nodes (
          node_id, domain, project_id, entity_kind, title, summary, body_text,
          source_tag, visibility_tier, metadata_json, content_sha256, updated_at
        ) VALUES (?, 'rpg', 'legacy-proj', 'beat', ?, ?, ?, 'public', 'public_safe', ?, 'deadbeef', ?)
      `,
      ).run(
        'rpg:legacy_leaky_row',
        `Legacy ${legacyToken}`,
        legacyToken,
        legacyToken,
        JSON.stringify({ frameId: 'legacy_leaky_row', authorOnlyNotes: legacyToken }),
        new Date().toISOString(),
      );
      db.prepare(
        'INSERT INTO nexus_nodes_fts (node_id, title, summary, body_text) VALUES (?, ?, ?, ?)',
      ).run('rpg:legacy_leaky_row', `Legacy ${legacyToken}`, legacyToken, legacyToken);
      const legacyVec = makeDeterministic768(99);
      db.prepare(
        'INSERT INTO nexus_vectors (node_id, embedder_id, dim, vector_f32) VALUES (?, ?, ?, ?)',
      ).run(
        'rpg:legacy_leaky_row',
        'seawall-test:768',
        NEXUS_VECTOR_DIM,
        new Uint8Array(legacyVec.buffer, legacyVec.byteOffset, legacyVec.byteLength),
      );
    } finally {
      db.close();
    }

    const embedder = makeKeywordEmbedder('LEGACY_UNPREFIXED_ROW_SECRET');
    for (const personaId of MARKETING_PERSONAS) {
      for (const c of cases) {
        const res = await queryNexus({ sandbox, query: c.secretToken, personaId });
        expect(res.hits.some(h => h.nodeId === c.nodeId)).toBe(false);
      }
      const legacyQ = await queryNexus({
        sandbox,
        query: 'LEGACY_UNPREFIXED_ROW_SECRET',
        personaId,
        embedder,
      });
      expect(legacyQ.hits.some(h => h.nodeId === 'rpg:legacy_leaky_row')).toBe(false);
    }

    // Narrative persona (`quest-architect`) can still see `rpg:authorOnlyNotes` spoofed node
    const qaRes = await queryNexus({
      sandbox,
      query: 'SPOOF_TOK_UNPREFIXED_AUTHOR',
      personaId: 'quest-architect',
    });
    expect(qaRes.hits.some(h => h.nodeId === 'rpg:spoof_unprefixed_author')).toBe(true);
  });

  it('joins mixed ingestion (Storyboard OS subgraph + .wfproject.json + Taste Engine canon) to identical canonical vertices and detects cross-domain contradictions', async () => {
    const wsDir = makeTempDir('nexus-mixed-join-');
    const sandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: true });

    // Write a World Forge `.wfproject.json` + Taste Engine canon ruleset on disk
    writeFileSync(
      join(wsDir, 'world.wfproject.json'),
      JSON.stringify({
        id: 'saltglass-world',
        map: { width: 32, height: 32 },
        zones: [
          {
            id: 'mirewatch_docks',
            name: 'Mirewatch Docks',
            description: 'Timber customs piers at sea level.',
            visibility_tier: 'public_safe',
          },
          {
            id: 'flooded_belfry',
            name: 'Flooded Belfry',
            description: 'Upper flooded belfry housing the Saltglass Bell.',
            visibility_tier: 'public_safe',
            requiredFlags: ['flag:belfry_key=true'],
          },
        ],
      }),
      'utf8',
    );

    writeFileSync(
      join(wsDir, 'canon.json'),
      JSON.stringify({
        canonId: 'saltglass-canon-v1',
        projectId: 'saltglass-world',
        rules: [
          {
            ruleId: 'CANON-MN-03',
            polarity: 'must_not',
            dimension: 'doctrineAlignment',
            statement: 'Never promote unannounced NDA VFX beats without evidence lock.',
          },
          {
            ruleId: 'CANON-THESIS-01',
            polarity: 'must',
            dimension: 'continuityCoherence',
            statement: 'Every harbor transit across zones requires an explicit gate.',
          },
        ],
      }),
      'utf8',
    );

    const rpgSubgraph: InspectedSubgraphInput = {
      projectId: 'saltglass-rpg',
      domainId: 'rpg',
      canonicalBoardDigest: 'mixed-digest-rpg-01',
      focusFrameIds: ['rpg_beat_01'],
      frames: [
        {
          role: 'focus',
          frame: {
            id: 'rpg_beat_01',
            type: 'choice',
            title: 'Dockside Toll Standoff',
            summary: 'Party confronts customs officers at Mirewatch Docks.',
            content: {
              zoneId: 'zone:mirewatch_docks',
              governedByCanon: ['CANON-THESIS-01'],
            },
          },
        },
        {
          role: 'downstream',
          frame: {
            id: 'rpg_beat_02',
            type: 'consequence',
            title: 'Belfry Ambush',
            summary: 'Abbess Morwen waits alive in the Flooded Belfry.',
            content: {
              zoneId: 'wf:zone:flooded_belfry',
              governedByCanon: ['canon:CANON-THESIS-01'],
            },
          },
        },
      ],
      connections: [
        {
          id: 'rpg_c01',
          fromFrameId: 'rpg_beat_01',
          toFrameId: 'rpg_beat_02',
          type: 'sequence',
        },
      ],
    };

    const mktSubgraph: InspectedSubgraphInput = {
      projectId: 'saltglass-launch',
      domainId: 'marketing',
      canonicalBoardDigest: 'mixed-digest-mkt-01',
      focusFrameIds: ['mkt_msg_03'],
      frames: [
        {
          role: 'focus',
          frame: {
            id: 'mkt_msg_03',
            type: 'touchpoint',
            title: 'Unverified Belfry Teaser',
            summary: 'Teaser post promoting unannounced NDA footage.',
            content: {
              requiresProof: true,
              governedByCanon: ['CANON-MN-03'],
            },
          },
        },
      ],
      connections: [],
    };

    const canonBundle: TasteCanonBundle = {
      canonId: 'saltglass-canon-v1',
      version: '1.0.0',
      domainId: 'rpg',
      rules: [
        {
          ruleId: 'CANON-THESIS-01',
          polarity: 'must',
          dimension: 'continuityCoherence',
          statement: 'Every harbor transit across zones requires an explicit gate.',
        },
      ],
    };

    // Step 1: Ingest `.wfproject.json` + `canon.json` via artifactPaths together with `rpgSubgraph` + `canonBundle`
    const firstIngest = await ingestIntoNexus({
      sandbox,
      artifactPaths: ['world.wfproject.json', 'canon.json'],
      subgraph: rpgSubgraph,
      canonBundle,
      stateFacts: [
        {
          nodeId: 'rpg:rpg_beat_01',
          op: 'mutates',
          stateKey: 'flag:morwen_executed',
          stateValue: 'true',
        },
        {
          nodeId: 'rpg:rpg_beat_02',
          op: 'requires',
          stateKey: 'entity:abbess_morwen',
          stateValue: 'alive',
        },
      ],
    });

    // Step 2: Sequentially ingest `mktSubgraph` + an NDA node + PROMOTES edge to prove cross-call join to `canon:CANON-MN-03`
    const secondIngest = await ingestIntoNexus({
      sandbox,
      subgraph: mktSubgraph,
      nodes: [
        {
          nodeId: 'cin:cin_vfx_05:vfx_0',
          domain: 'cinematic',
          projectId: 'saltglass-trailer',
          entityKind: 'vfx_nda_spec',
          title: 'NDA Belfry Collapse VFX',
          summary: 'Unannounced fluid collapse pass.',
          visibilityTier: 'nda_confidential',
          sourceTag: 'cinematic:unreleasedSpoiler',
        },
      ],
      edges: [
        {
          edgeId: 'edge-mkt-promotes-nda',
          predicate: 'PROMOTES_BEAT_IN_TOUCHPOINT',
          fromNodeId: 'mkt:mkt_msg_03',
          toNodeId: 'cin:cin_vfx_05:vfx_0',
        },
      ],
    });

    // Step 3: Verify ZERO duplicate disconnected zone or canon nodes in SQLite AND rich WF metadata preserved!
    const { dbPath } = sandbox.resolveNexusDbPath('read');
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const zoneRows = db
        .prepare(
          "SELECT node_id, title, summary FROM nexus_nodes WHERE domain = 'world-forge' AND entity_kind = 'zone' ORDER BY node_id ASC",
        )
        .all() as Array<{ node_id: string; title: string; summary: string }>;
      expect(zoneRows.map(z => z.node_id)).toEqual([
        'wf:zone:flooded_belfry',
        'wf:zone:mirewatch_docks',
      ]);
      // Rich World Forge titles & summaries from `.wfproject.json` must NOT be overwritten by synthetic zone stubs!
      expect(zoneRows[0]?.title).toBe('Flooded Belfry');
      expect(zoneRows[0]?.summary).toContain('Saltglass Bell');
      expect(zoneRows[1]?.title).toBe('Mirewatch Docks');

      const canonRows = db
        .prepare("SELECT node_id FROM nexus_nodes WHERE domain = 'canon' ORDER BY node_id ASC")
        .all() as Array<{ node_id: string }>;
      expect(canonRows.map(c => c.node_id)).toEqual([
        'canon:CANON-MN-03',
        'canon:CANON-THESIS-01',
      ]);

      // Verify ANCHORS_BEAT_IN_ZONE and GOVERNED_BY_CANON_RULE edges point directly to canonical vertices
      const edges = db
        .prepare('SELECT predicate, from_node_id, to_node_id FROM nexus_edges')
        .all() as Array<{ predicate: string; from_node_id: string; to_node_id: string }>;
      expect(
        edges.some(
          e =>
            e.predicate === 'ANCHORS_BEAT_IN_ZONE' &&
            e.from_node_id === 'rpg:rpg_beat_01' &&
            e.to_node_id === 'wf:zone:mirewatch_docks',
        ),
      ).toBe(true);
      expect(
        edges.some(
          e =>
            e.predicate === 'ANCHORS_BEAT_IN_ZONE' &&
            e.from_node_id === 'rpg:rpg_beat_02' &&
            e.to_node_id === 'wf:zone:flooded_belfry',
        ),
      ).toBe(true);
      expect(
        edges.some(
          e =>
            e.predicate === 'GOVERNED_BY_CANON_RULE' &&
            e.from_node_id === 'mkt:mkt_msg_03' &&
            e.to_node_id === 'canon:CANON-MN-03',
        ),
      ).toBe(true);
    } finally {
      db.close();
    }

    // Step 4: Verify `evaluateGraphContradictions` catches ALL cross-domain joins!
    const firstKinds = new Set(firstIngest.contradictions.map(c => c.kind));
    expect(firstKinds.has('zone_continuity_mismatch')).toBe(true);
    const lifecycle = firstIngest.contradictions.find(
      c => c.kind === 'STATE_LIFECYCLE_DEADLOCK',
    );
    expect(lifecycle).toBeDefined();
    // Proves subgraph frame `rpg:rpg_beat_02` joined to `.wfproject.json` `wf:zone:flooded_belfry`!
    expect(lifecycle?.nodeIds).toEqual(
      expect.arrayContaining(['rpg:rpg_beat_01', 'wf:zone:flooded_belfry', 'rpg:rpg_beat_02']),
    );

    const ndaCollision = secondIngest.contradictions.find(
      c => c.kind === 'UNBACKED_CLAIM_NDA_COLLISION',
    );
    expect(ndaCollision).toBeDefined();
    // Proves Marketing subgraph frame joined to Taste Engine canon rule `canon:CANON-MN-03`!
    expect(ndaCollision?.nodeIds).toEqual(
      expect.arrayContaining(['mkt:mkt_msg_03', 'cin:cin_vfx_05:vfx_0', 'canon:CANON-MN-03']),
    );

    // Step 5: Reverse sequential order (subgraph FIRST, `.wfproject.json` SECOND) upgrades synthetic stub cleanly!
    const revDir = makeTempDir('nexus-mixed-reverse-');
    const revSandbox = new WorkspaceSandbox({ workspaceRoot: revDir, allowWrite: true });
    writeFileSync(
      join(revDir, 'world.wfproject.json'),
      JSON.stringify({
        id: 'saltglass-world',
        map: { width: 16, height: 16 },
        zones: [
          {
            id: 'mirewatch_docks',
            name: 'Mirewatch Docks',
            description: 'Authoritative World Forge docks description.',
          },
          {
            id: 'flooded_belfry',
            name: 'Flooded Belfry',
            description: 'Authoritative World Forge belfry description.',
          },
        ],
      }),
      'utf8',
    );
    await ingestIntoNexus({ sandbox: revSandbox, subgraph: rpgSubgraph });
    await ingestIntoNexus({ sandbox: revSandbox, artifactPaths: ['world.wfproject.json'] });
    const revQuery = await queryNexus({
      sandbox: revSandbox,
      query: 'Authoritative World Forge belfry',
      personaId: 'quest-architect',
    });
    expect(revQuery.hits.some(h => h.nodeId === 'wf:zone:flooded_belfry')).toBe(true);
    expect(revQuery.hits.find(h => h.nodeId === 'wf:zone:flooded_belfry')?.title).toBe(
      'Flooded Belfry',
    );
  });

  it('fast-check property: unprefixed authorOnlyNotes never leak to Marketing personas across arbitrary subgraphs', async () => {
    const slugArb = fc.stringMatching(/^[a-z][a-z0-9_]{2,14}$/);
    const domainArb = fc.constantFrom<DramaturgDomain>(
      'rpg',
      'screenplay',
      'cinematic',
      'marketing',
    );
    const secretCoreArb = fc.stringMatching(/^[A-Z0-9]{8,16}$/);

    await fc.assert(
      fc.asyncProperty(
        domainArb,
        slugArb,
        slugArb,
        secretCoreArb,
        fc.boolean(),
        fc.constantFrom(...MARKETING_PERSONAS),
        async (domainId, frameId, zoneId, secretCore, asArray, marketingPersona) => {
          const secretToken = `SEAWALL_SECRET_${secretCore}`;
          const wsDir = mkdtempSync(join(tmpdir(), 'nexus-fc-seawall-'));
          try {
            const sandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: true });

            const subgraph: InspectedSubgraphInput = {
              projectId: `proj_${frameId}`,
              domainId,
              canonicalBoardDigest: `dig_${secretCore}`,
              focusFrameIds: [frameId],
              frames: [
                {
                  role: 'focus',
                  frame: {
                    id: frameId,
                    type: 'beat',
                    title: `Public Beat ${frameId}`,
                    summary: `Public lore summary for ${frameId}.`,
                    content: {
                      zoneId,
                      designerNotes: `Public beat notes for ${frameId}.`,
                      authorOnlyNotes: asArray ? [secretToken] : secretToken,
                    },
                  },
                },
              ],
              connections: [],
            };

            const extracted = extractNexusGraphFromSubgraph(subgraph);
            const expectedParentId = buildFrameNodeId(domainId, frameId);
            const expectedNoteId = buildAuthorNoteNodeId(domainId, frameId, 0);

            const parentNode = extracted.nodes.find(n => n.nodeId === expectedParentId);
            const noteNode = extracted.nodes.find(n => n.nodeId === expectedNoteId);
            expect(parentNode).toBeDefined();
            expect(noteNode).toBeDefined();
            expect(parentNode?.bodyText).not.toContain(secretToken);
            expect(JSON.stringify(parentNode?.metadata ?? {})).not.toContain(secretToken);
            expect(noteNode?.visibilityTier).toBe('spoiler_author_only');
            expect(noteNode?.sourceTag).toBe('rpg:authorOnlyNotes');

            await ingestIntoNexus({ sandbox, subgraph });

            const mktRes = await queryNexus({
              sandbox,
              query: secretToken,
              personaId: marketingPersona,
            });
            expect(mktRes.hits).toHaveLength(0);
            expect(
              JSON.stringify({ hits: mktRes.hits, contradictions: mktRes.contradictions }),
            ).not.toContain(secretToken);

            const qaRes = await queryNexus({
              sandbox,
              query: secretToken,
              personaId: 'quest-architect',
            });
            expect(qaRes.hits.some(h => h.nodeId === expectedNoteId)).toBe(true);
          } finally {
            rmSync(wsDir, { recursive: true, force: true });
          }
        },
      ),
      { numRuns: 20 },
    );
  });

  it('fast-check property: canonical ID parity holds between subgraph extraction and workspace file ingestion', () => {
    const slugArb = fc.stringMatching(/^[a-z][a-z0-9_-]{2,14}$/);
    const domainArb = fc.constantFrom<DramaturgDomain>(
      'rpg',
      'screenplay',
      'cinematic',
      'marketing',
    );
    const zonePrefixArb = fc.constantFrom('', 'zone:', 'wf:zone:');
    const canonPrefixArb = fc.constantFrom('', 'canon:');

    fc.assert(
      fc.property(
        domainArb,
        slugArb,
        slugArb,
        slugArb,
        zonePrefixArb,
        canonPrefixArb,
        (domainId, frameId, zoneSlug, ruleSlug, zonePrefix, canonPrefix) => {
          const wsDir = mkdtempSync(join(tmpdir(), 'nexus-fc-parity-'));
          try {
            const sandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: true });

            const rawZone = `${zonePrefix}${zoneSlug}`;
            const rawRule = `${canonPrefix}${ruleSlug}`;

            writeFileSync(
              join(wsDir, 'pack.storyboard.json'),
              JSON.stringify({
                kind: 'storyboard-project-pack',
                domain: domainId,
                project: {
                  id: 'parity-proj',
                  frames: [
                    {
                      id: frameId,
                      type: 'beat',
                      title: `Beat ${frameId}`,
                      summary: 'Parity summary',
                      content: {
                        zoneId: rawZone,
                        authorOnlyNotes: 'Parity author note',
                        governedByCanon: [rawRule],
                      },
                    },
                  ],
                  connections: [],
                },
              }),
              'utf8',
            );
            writeFileSync(
              join(wsDir, 'world.wfproject.json'),
              JSON.stringify({
                id: 'parity-world',
                map: { width: 8, height: 8 },
                zones: [{ id: zoneSlug, name: zoneSlug }],
              }),
              'utf8',
            );
            writeFileSync(
              join(wsDir, 'canon.json'),
              JSON.stringify({
                canonId: 'parity-canon',
                rules: [{ ruleId: ruleSlug, polarity: 'must', statement: 'Rule' }],
              }),
              'utf8',
            );

            const wsResult = decomposeWorkspaceArtifacts(sandbox, [
              'pack.storyboard.json',
              'world.wfproject.json',
              'canon.json',
            ]);

            const subResult = extractNexusGraphFromSubgraph(
              {
                projectId: 'parity-proj',
                domainId,
                canonicalBoardDigest: 'parity-digest',
                focusFrameIds: [frameId],
                frames: [
                  {
                    role: 'focus',
                    frame: {
                      id: frameId,
                      type: 'beat',
                      title: `Beat ${frameId}`,
                      summary: 'Parity summary',
                      content: {
                        zoneId: rawZone,
                        authorOnlyNotes: 'Parity author note',
                        governedByCanon: [rawRule],
                      },
                    },
                  },
                ],
                connections: [],
              },
              {
                canonId: 'parity-canon',
                version: '1.0.0',
                domainId,
                rules: [
                  {
                    ruleId: ruleSlug,
                    polarity: 'must',
                    dimension: 'doctrineAlignment',
                    statement: 'Rule',
                  },
                ],
              },
            );

            const expectedFrame = `${nexusDomainPrefix(domainId)}:${frameId}`;
            const expectedNote = `${expectedFrame}:note_0`;
            const expectedZone = buildWorldForgeZoneNodeId(zoneSlug);
            const expectedCanon = buildCanonRuleNodeId(ruleSlug);

            expect(expectedFrame).toBe(buildFrameNodeId(domainId, frameId));
            expect(expectedNote).toBe(buildAuthorNoteNodeId(domainId, frameId, 0));
            expect(expectedZone).toBe(`wf:zone:${zoneSlug}`);
            expect(expectedCanon).toBe(`canon:${ruleSlug}`);

            const wsNodeIds = new Set(wsResult.nodes.map(n => n.nodeId));
            const subNodeIds = new Set(subResult.nodes.map(n => n.nodeId));

            for (const id of [expectedFrame, expectedNote, expectedZone, expectedCanon]) {
              expect(wsNodeIds.has(id)).toBe(true);
              expect(subNodeIds.has(id)).toBe(true);
            }

            // Zone and canon edges target the exact same vertices across both paths
            expect(
              wsResult.edges.some(
                e =>
                  e.predicate === 'ANCHORS_BEAT_IN_ZONE' &&
                  e.fromNodeId === expectedFrame &&
                  e.toNodeId === expectedZone,
              ),
            ).toBe(true);
            expect(
              subResult.edges.some(
                e =>
                  e.predicate === 'ANCHORS_BEAT_IN_ZONE' &&
                  e.fromNodeId === expectedFrame &&
                  e.toNodeId === expectedZone,
              ),
            ).toBe(true);
          } finally {
            rmSync(wsDir, { recursive: true, force: true });
          }
        },
      ),
      { numRuns: 25 },
    );
  });

  it('fast-check property: explicit sourceTag="public" with any prefixed or unprefixed confidential metadata always upgrades out of public_safe', async () => {
    const keySpecArb = fc.constantFrom<
      {
        readonly metaKey: string;
        readonly expectedTag: ConfidentialTagKey;
        readonly expectedTier: 'spoiler_author_only' | 'nda_confidential';
      }
    >(
      { metaKey: 'rpg:authorOnlyNotes', expectedTag: 'rpg:authorOnlyNotes', expectedTier: 'spoiler_author_only' },
      { metaKey: 'authorOnlyNotes', expectedTag: 'rpg:authorOnlyNotes', expectedTier: 'spoiler_author_only' },
      { metaKey: 'cinematic:unreleasedSpoiler', expectedTag: 'cinematic:unreleasedSpoiler', expectedTier: 'nda_confidential' },
      { metaKey: 'unreleasedSpoiler', expectedTag: 'cinematic:unreleasedSpoiler', expectedTier: 'nda_confidential' },
      { metaKey: 'screenplay:ndaLocked', expectedTag: 'screenplay:ndaLocked', expectedTier: 'nda_confidential' },
      { metaKey: 'ndaLocked', expectedTag: 'screenplay:ndaLocked', expectedTier: 'nda_confidential' },
      { metaKey: 'marketing:embargoed', expectedTag: 'marketing:embargoed', expectedTier: 'nda_confidential' },
      { metaKey: 'embargoed', expectedTag: 'marketing:embargoed', expectedTier: 'nda_confidential' },
    );
    const valArb = fc.stringMatching(/^[A-Za-z0-9_]{6,18}$/);

    await fc.assert(
      fc.asyncProperty(keySpecArb, valArb, async (spec, secretVal) => {
        const wsDir = mkdtempSync(join(tmpdir(), 'nexus-fc-upgrade-'));
        try {
          const sandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: true });
          const nodeId = `rpg:fc_upgrade_${secretVal}`;
          await ingestIntoNexus({
            sandbox,
            nodes: [
              {
                nodeId,
                domain: 'rpg',
                projectId: 'fc-proj',
                entityKind: 'beat',
                title: `Node ${secretVal}`,
                summary: `Summary ${secretVal}`,
                bodyText: secretVal,
                sourceTag: 'public',
                visibilityTier: 'public_safe',
                metadata: { [spec.metaKey]: secretVal },
              },
            ],
          });

          const { dbPath } = sandbox.resolveNexusDbPath('read');
          const db = new DatabaseSync(dbPath, { readOnly: true });
          try {
            const row = db
              .prepare('SELECT source_tag, visibility_tier FROM nexus_nodes WHERE node_id = ?')
              .get(nodeId) as { source_tag: string; visibility_tier: string };
            expect(row.source_tag).toBe(spec.expectedTag);
            expect(row.visibility_tier).toBe(spec.expectedTier);
          } finally {
            db.close();
          }

          const cmoRes = await queryNexus({
            sandbox,
            query: secretVal,
            personaId: 'skeptical-cmo',
          });
          expect(cmoRes.hits).toHaveLength(0);
        } finally {
          rmSync(wsDir, { recursive: true, force: true });
        }
      }),
      { numRuns: 20 },
    );
  });

  it('covers canonical ID builders across all domains and edge-case spoiler/metadata classification paths', async () => {
    // 1. Canonical ID helpers across all 6 Nexus domains + idempotency
    expect(nexusDomainPrefix('rpg')).toBe('rpg');
    expect(nexusDomainPrefix('screenplay')).toBe('scr');
    expect(nexusDomainPrefix('cinematic')).toBe('cin');
    expect(nexusDomainPrefix('marketing')).toBe('mkt');
    expect(nexusDomainPrefix('world-forge')).toBe('wf');
    expect(nexusDomainPrefix('canon')).toBe('canon');

    expect(buildFrameNodeId('rpg', 'rpg:already_prefixed')).toBe('rpg:already_prefixed');
    expect(buildVfxSubnodeId('cinematic', 'shot_1', 2)).toBe('cin:shot_1:vfx_2');
    expect(buildVfxSubnodeEdgeId('cin:shot_1:vfx_2')).toBe('edge-vfx-cin:shot_1:vfx_2');
    expect(buildAuthorNoteEdgeId('rpg:f1:note_0')).toBe('edge-subnote-rpg:f1:note_0');
    expect(buildWorldForgeDistrictNodeId('wf:district:harbor')).toBe('wf:district:harbor');
    expect(buildWorldForgeLandmarkNodeId('lighthouse')).toBe('wf:landmark:lighthouse');
    expect(buildWorldForgeEntityNodeId('npc:morwen')).toBe('wf:entity:morwen');
    expect(buildWorldForgeEntityNodeId('wf:entity:morwen')).toBe('wf:entity:morwen');
    expect(buildWorldForgeItemNodeId('prop:salt_bell')).toBe('wf:item:salt_bell');
    expect(buildWorldForgeGateNodeId('sluice_gate')).toBe('wf:gate:sluice_gate');
    expect(buildStateAnchorNodeId('flag:tide_high')).toBe('state:flag:tide_high');
    expect(buildClaimAnchorNodeId('claim.01')).toBe('claim:claim.01');
    expect(buildConnectionEdgeId('screenplay', 'c_1')).toBe('scr:conn:c_1');
    expect(buildZoneAnchorEdgeId('rpg:f1', 'wf:zone:belfry')).toBe('edge-zone-rpg:f1-belfry');
    expect(buildCanonRuleEdgeId('rpg:f1', 'canon:RULE-1')).toBe('edge-canon-rpg:f1-RULE-1');

    // 2. Subgraph edge cases: empty authorOnlyNotes, boolean authorOnlyNotes, nested confidential array, confidentiality value, visibilityTier precedence
    const wsDir = makeTempDir('nexus-edge-cases-');
    const sandbox = new WorkspaceSandbox({ workspaceRoot: wsDir, allowWrite: true });

    const edgeSubgraph: InspectedSubgraphInput = {
      projectId: 'edge-proj',
      domainId: 'rpg',
      canonicalBoardDigest: 'edge-digest',
      focusFrameIds: ['f_empty'],
      frames: [
        {
          role: 'focus',
          frame: {
            id: 'f_empty',
            type: 'beat',
            title: 'Clean Frame With Empty Author Note',
            summary: 'Public frame summary.',
            content: {
              authorOnlyNotes: '   ',
              unreleasedSpoiler: '',
              nestedSafe: [{ tag: 'public' }],
            },
          },
        },
        {
          role: 'downstream',
          frame: {
            id: 'f_bool_author',
            type: 'beat',
            title: 'Boolean Author-Only Marker',
            summary: 'BOOL_AUTHOR_SECRET_99',
            content: {
              authorOnlyNotes: true,
            },
          },
        },
        {
          role: 'downstream',
          frame: {
            id: 'f_array_nested_nda',
            type: 'beat',
            title: 'Array Nested Confidential',
            summary: 'ARRAY_NESTED_NDA_SECRET_88',
            content: {
              items: [{ confidentiality: 'unreleasedSpoiler' }],
            },
          },
        },
      ],
      connections: [],
    };

    await ingestIntoNexus({
      sandbox,
      subgraph: edgeSubgraph,
      nodes: [
        {
          nodeId: 'rpg:explicit_tier_upgrade',
          domain: 'rpg',
          projectId: 'edge-proj',
          entityKind: 'beat',
          title: 'Explicit Tier Upgrade',
          summary: 'TIER_UPGRADE_SECRET_77',
          sourceTag: 'public',
          visibilityTier: 'spoiler_author_only',
          metadata: { visibilityTier: 'public_safe' },
        },
        {
          nodeId: 'cin:explicit_nda_upgrade',
          domain: 'cinematic',
          projectId: 'edge-proj',
          entityKind: 'shot',
          title: 'Explicit NDA Upgrade',
          summary: 'CIN_NDA_SECRET_66',
          sourceTag: 'public',
          visibilityTier: 'nda_confidential',
          metadata: { emptyObj: {} },
        },
      ],
    });

    const { dbPath } = sandbox.resolveNexusDbPath('write');
    const db = new DatabaseSync(dbPath);
    try {
      const rows = Object.fromEntries(
        (
          db
            .prepare('SELECT node_id, source_tag, visibility_tier, metadata_json FROM nexus_nodes')
            .all() as Array<{
            node_id: string;
            source_tag: string;
            visibility_tier: string;
            metadata_json: string;
          }>
        ).map(r => [r.node_id, r]),
      );

      expect(rows['rpg:f_empty']?.source_tag).toBe('public');
      expect(rows['rpg:f_empty']?.visibility_tier).toBe('public_safe');
      expect(rows['rpg:f_empty']?.metadata_json).not.toContain('authorOnlyNotes');
      expect(rows['rpg:f_empty']?.metadata_json).not.toContain('unreleasedSpoiler');
      expect(rows['rpg:f_empty:note_0']).toBeUndefined();

      expect(rows['rpg:f_bool_author']?.source_tag).toBe('rpg:authorOnlyNotes');
      expect(rows['rpg:f_bool_author']?.visibility_tier).toBe('spoiler_author_only');

      expect(rows['rpg:f_array_nested_nda']?.source_tag).toBe('cinematic:unreleasedSpoiler');
      expect(rows['rpg:f_array_nested_nda']?.visibility_tier).toBe('nda_confidential');

      expect(rows['rpg:explicit_tier_upgrade']?.source_tag).toBe('rpg:authorOnlyNotes');
      expect(rows['rpg:explicit_tier_upgrade']?.visibility_tier).toBe('spoiler_author_only');

      expect(rows['cin:explicit_nda_upgrade']?.source_tag).toBe('cinematic:unreleasedSpoiler');
      expect(rows['cin:explicit_nda_upgrade']?.visibility_tier).toBe('nda_confidential');

      // Also verify malformed / non-object metadata_json never crashes queryNexus
      db.prepare(
        `
        INSERT INTO nexus_nodes (
          node_id, domain, project_id, entity_kind, title, summary, body_text,
          source_tag, visibility_tier, metadata_json, content_sha256, updated_at
        ) VALUES
          ('rpg:meta_array', 'rpg', 'edge-proj', 'beat', 'Meta Array', 'META_EDGE_OK', 'META_EDGE_OK', 'public', 'public_safe', '[]', 'aa', ?),
          ('rpg:meta_bad_json', 'rpg', 'edge-proj', 'beat', 'Meta Bad', 'META_EDGE_OK', 'META_EDGE_OK', 'public', 'public_safe', '{bad', 'bb', ?),
          ('rpg:meta_camel_tier', 'rpg', 'edge-proj', 'beat', 'Meta Camel Tier', 'CAMEL_TIER_SECRET', 'CAMEL_TIER_SECRET', 'public', 'public_safe', '{"visibilityTier":"spoiler_author_only"}', 'cc', ?)
      `,
      ).run(new Date().toISOString(), new Date().toISOString(), new Date().toISOString());
    } finally {
      db.close();
    }

    const camelBlocked = await queryNexus({
      sandbox,
      query: 'CAMEL_TIER_SECRET',
      personaId: 'skeptical-cmo',
    });
    expect(camelBlocked.hits).toHaveLength(0);

    const metaEdgeOk = await queryNexus({
      sandbox,
      query: 'META_EDGE_OK',
      personaId: 'skeptical-cmo',
    });
    expect(metaEdgeOk.hits.map(h => h.nodeId).sort()).toEqual([
      'rpg:meta_array',
      'rpg:meta_bad_json',
    ]);
  });
});
