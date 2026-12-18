// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/server.ts ───────────────────────────
//
// Stdio-only MCP server (`io.github.mcp-tool-shop-org/sensor-dramaturg`)
// exposing 11 evidence-grounded, Feature Pass C3-safe creative tools (v0.2.0):
//   1. dramaturg_mode_set
//   2. dramaturg_mode_get
//   3. dramaturg_status
//   4. dramaturg_critique_subgraph
//   5. dramaturg_pitch_variants
//   6. dramaturg_punch_up_inspector
//   7. dramaturg_motif_track
//   8. dramaturg_canon_check
//   9. dramaturg_table_read
//  10. dramaturg_nexus_ingest
//  11. dramaturg_nexus_query
//
// Dynamic 4-hint `ToolAnnotations` (`openWorldHint: false` in default
// `deterministic` and `ollama` modes; `true` on cloud-capable tools when
// `neon` or `colab` is active), Category B structured errors, and zero
// Project Pack auto-mutation tools.
//
// ─────────────────────────────────────────────────────────────────────────────

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { AutonomyLevel, InspectedSubgraphInput } from './contracts/boundary.js';
import {
  critiqueSubgraph,
  pitchContrastiveVariants,
  punchUpFrameInspector,
  trackSubgraphMotifs,
} from './engine.js';
import { evaluateCanonCheck4D, type TasteCanonBundle } from './integrations/tasteEngine.js';
import { generateDramaturgTableRead } from './integrations/voiceSoundboard.js';
import {
  CONFIDENTIAL_TAG_KEYS,
  NEXUS_DOMAINS,
  NEXUS_EDGE_PREDICATES,
  NEXUS_VISIBILITY_TIERS,
  type ConfidentialTagKey,
  type NexusDomain,
  type NexusEdgeInput,
  type NexusNodeInput,
} from './nexus/contracts.js';
import { WorkspaceSandbox, WorkspaceSandboxError } from './nexus/sandbox.js';
import { ingestIntoNexus, queryNexus } from './nexus/store.js';
import { getOllamaHost } from './ollama.js';
import { DRAMATURG_PERSONAS } from './personas/profiles.js';
import {
  getEmbedderKind,
  getModel,
  getProvider,
  isCloudEmbeddingActive,
  isCloudGenerationActive,
} from './providers/config.js';
import {
  createConfiguredNexusEmbedder,
  inspectDramaturgProviderStatus,
} from './providers/router.js';
import { getDramaturgSession, updateDramaturgMode } from './session.js';
import { VERSION } from './version.js';

export const DRAMATURG_MCP_NAME = 'io.github.mcp-tool-shop-org/sensor-dramaturg';

export const DRAMATURG_TOOL_NAMES = [
  'dramaturg_mode_set',
  'dramaturg_mode_get',
  'dramaturg_status',
  'dramaturg_critique_subgraph',
  'dramaturg_pitch_variants',
  'dramaturg_punch_up_inspector',
  'dramaturg_motif_track',
  'dramaturg_canon_check',
  'dramaturg_table_read',
  'dramaturg_nexus_ingest',
  'dramaturg_nexus_query',
] as const;

export type DramaturgToolName = (typeof DRAMATURG_TOOL_NAMES)[number];

export interface CreateSensorDramaturgServerOptions {
  readonly workspaceRoot?: string;
  readonly allowWrite?: boolean;
}

const DomainEnum = z.enum(['rpg', 'marketing', 'cinematic', 'screenplay']);
const NexusDomainEnum = z.enum(NEXUS_DOMAINS);
const NexusPredicateEnum = z.enum(NEXUS_EDGE_PREDICATES);
const NexusVisibilityTierEnum = z.enum(NEXUS_VISIBILITY_TIERS);
const ConfidentialTagEnum = z.enum(CONFIDENTIAL_TAG_KEYS);

const SubgraphFrameSchema = z
  .object({
    id: z.string().min(1),
    type: z.string().min(1),
    title: z.string(),
    summary: z.string(),
    parentFrameId: z.string().nullable().optional(),
    content: z.record(z.string(), z.unknown()).optional(),
    annotations: z
      .array(z.object({ id: z.string().optional(), type: z.string(), text: z.string() }))
      .optional(),
  })
  .passthrough();

const AnnotatedFrameSchema = z.object({
  frame: SubgraphFrameSchema,
  role: z
    .enum([
      'focus',
      'upstream',
      'downstream',
      'bidirectional_loop',
      'branch_sibling',
      'parent_container',
    ])
    .optional(),
  hopDistance: z.number().optional(),
  upstreamDistance: z.number().nullable().optional(),
  downstreamDistance: z.number().nullable().optional(),
  matchesStatusFilter: z.boolean().optional(),
});

const SubgraphConnectionSchema = z
  .object({
    id: z.string().min(1),
    fromFrameId: z.string().min(1),
    toFrameId: z.string().min(1),
    type: z.string().min(1),
    label: z.string().optional(),
  })
  .passthrough();

const InspectedSubgraphSchema = z.object({
  projectId: z.string().min(1),
  domainId: DomainEnum,
  canonicalBoardDigest: z.string().min(1),
  subgraphDigest: z.string().optional(),
  focusFrameIds: z.array(z.string()),
  frames: z.array(AnnotatedFrameSchema),
  connections: z.array(SubgraphConnectionSchema),
  upstreamEntryConditions: z
    .array(
      z.object({
        sourceFrameId: z.string(),
        targetFrameId: z.string(),
        connectionId: z.string().optional(),
        kind: z.enum(['horizon_cut_edge', 'connection_guard', 'frame_gate']),
        stateKey: z.string().optional(),
        conditionSummary: z.string(),
        sourceInsideSubgraph: z.boolean(),
      }),
    )
    .optional(),
  downstreamStateConsumers: z
    .array(
      z.object({
        producerFrameId: z.string(),
        consumerFrameId: z.string(),
        connectionId: z.string().optional(),
        stateKey: z.string().optional(),
        consumerInsideSubgraph: z.boolean(),
        impactSummary: z.string(),
      }),
    )
    .optional(),
  truncated: z.boolean().optional(),
});

const CanonBundleSchema = z.object({
  canonId: z.string().min(1),
  version: z.string().min(1),
  domainId: DomainEnum,
  rules: z
    .array(
      z.object({
        ruleId: z.string().min(1),
        dimension: z.enum([
          'doctrineAlignment',
          'continuityCoherence',
          'voiceDistinctiveness',
          'thematicPayoff',
        ]),
        polarity: z.enum(['must', 'must_not', 'prefer']),
        statement: z.string().min(1),
        weight: z.number().min(0).max(5).optional(),
        prohibitedTerms: z.array(z.string().min(1)).max(32).optional(),
      }),
    )
    .min(1),
});

const NexusNodeSchema = z.object({
  nodeId: z.string().min(1).max(200),
  domain: NexusDomainEnum,
  projectId: z.string().min(1).max(128),
  entityKind: z.string().min(1).max(64),
  title: z.string().min(1).max(200),
  summary: z.string().max(1000),
  bodyText: z.string().max(20_000).optional(),
  sourceTag: z
    .union([z.literal('public'), ConfidentialTagEnum])
    .optional(),
  visibilityTier: NexusVisibilityTierEnum.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const NexusEdgeSchema = z.object({
  edgeId: z.string().min(1).max(200).optional(),
  predicate: NexusPredicateEnum,
  fromNodeId: z.string().min(1).max(200),
  toNodeId: z.string().min(1).max(200),
  weight: z.number().min(0).max(10).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const GenericOutputSchema = z
  .object({
    ok: z.boolean(),
  })
  .passthrough();

function okResponse(payload: Record<string, unknown>) {
  const structuredContent = { ok: true, ...payload };
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

function errResponse(err: unknown) {
  if (err instanceof WorkspaceSandboxError) {
    const structuredContent = {
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        hint: err.hint,
        retryable: err.retryable,
      },
    };
    return {
      isError: true,
      content: [{ type: 'text' as const, text: JSON.stringify(structuredContent, null, 2) }],
      structuredContent,
    };
  }

  const message = err instanceof Error ? err.message : String(err);
  const structuredContent = {
    ok: false,
    error: {
      code: 'DRAMATURG_TOOL_ERROR',
      message,
      hint: 'Inspect tool arguments against the schema or run dramaturg_status to verify provider and workspace configuration.',
      retryable: false,
    },
  };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

export function createSensorDramaturgServer(
  options: CreateSensorDramaturgServerOptions = {},
): McpServer {
  const initialSession = getDramaturgSession();
  const cloudGen = isCloudGenerationActive(initialSession.forceLocalOnly);
  const cloudEmbed = isCloudEmbeddingActive(initialSession.forceLocalOnly);

  const server = new McpServer(
    {
      name: DRAMATURG_MCP_NAME,
      version: VERSION,
    },
    {
      instructions:
        'Evidence-grounded writers-room companion for Storyboard OS across RPG, Marketing, Cinematic, and Screenplay verticals. Feed the output of `storyboard_inspect_subgraph` into `dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`, or `dramaturg_nexus_ingest`, then pass `patchProposal` (or `pacingPatchProposal`) directly into `storyboard_propose_patch` for human side-by-side review in `PatchReviewDrawer`. Never mutates user packs directly (Feature Pass C3).',
    },
  );

  function resolveSandbox(): WorkspaceSandbox {
    return new WorkspaceSandbox({
      workspaceRoot: options.workspaceRoot,
      allowWrite: options.allowWrite,
    });
  }

  // 1. dramaturg_mode_set
  server.registerTool(
    'dramaturg_mode_set',
    {
      title: 'Configure Dramaturg Personas & Autonomy',
      description:
        'Configure active vertical domain, 1..4 five-layer creative personas, autonomy level (0..3), local-only cloud lock (`forceLocalOnly`), and optional Taste Engine canon bundle.',
      inputSchema: z.object({
        domainId: DomainEnum.optional(),
        personaIds: z.array(z.string().min(1)).min(1).max(4).optional(),
        autonomy: z.number().int().min(0).max(3).optional(),
        canonBundle: CanonBundleSchema.nullable().optional(),
        forceLocalOnly: z.boolean().optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Configure Dramaturg Personas & Autonomy',
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ domainId, personaIds, autonomy, canonBundle, forceLocalOnly }) => {
      try {
        const prevLocal = getDramaturgSession().forceLocalOnly;
        const session = updateDramaturgMode({
          domainId,
          personaIds,
          autonomy: autonomy as AutonomyLevel | undefined,
          canonBundle: canonBundle as TasteCanonBundle | null | undefined,
          forceLocalOnly,
        });
        if (forceLocalOnly !== undefined && forceLocalOnly !== prevLocal) {
          try {
            server.sendToolListChanged();
          } catch {
            // Transport may not be connected yet during pre-connect setup
          }
        }
        return okResponse({ session });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 2. dramaturg_mode_get
  server.registerTool(
    'dramaturg_mode_get',
    {
      title: 'Inspect Dramaturg Session & Available Personas',
      description:
        'Return current writers-room session state, active 4-provider configuration, and all 12 five-layer vertical personas with disjoint Kokoro/Piper voice castings.',
      inputSchema: z.object({}),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Inspect Dramaturg Session & Available Personas',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const session = getDramaturgSession();
      const activeProvider = getProvider(session.forceLocalOnly);
      const personas = Object.values(DRAMATURG_PERSONAS).map(p => ({
        id: p.id,
        domain: p.domain,
        label: p.label,
        defaultStanceLabel: p.defaultStanceLabel,
        coreAttitude: p.coreAttitude,
        kokoroVoiceId: p.voiceCasting.kokoroVoiceId,
        piperVoiceId: p.voiceCasting.piperVoiceId,
      }));
      return okResponse({
        session,
        provider: {
          mode: activeProvider,
          ollamaHost: getOllamaHost(),
          model: getModel(activeProvider),
          embedder: getEmbedderKind(),
        },
        personas,
      });
    },
  );

  // 3. dramaturg_status
  server.registerTool(
    'dramaturg_status',
    {
      title: 'Inspect Provider, Circuit Breaker & Nexus Workspace Status',
      description:
        'Report active 4-provider posture (`deterministic`, `ollama`, `neon` Gemini 4, `colab` Compute Units), circuit breakers, Gemini Decisions/Embedding settings, Colab CU snapshot, and Nexus workspace confinement.',
      inputSchema: z.object({
        probeLive: z.boolean().optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Inspect Provider, Circuit Breaker & Nexus Workspace Status',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: cloudGen,
      },
    },
    async ({ probeLive }) => {
      try {
        const session = getDramaturgSession();
        const providerStatus = await inspectDramaturgProviderStatus({
          probeLive: Boolean(probeLive),
          forceLocalOnly: session.forceLocalOnly,
        });
        let workspaceStatus: Record<string, unknown>;
        try {
          const sb = resolveSandbox();
          const dbInfo = sb.resolveNexusDbPath('read');
          workspaceStatus = {
            configured: true,
            allowWrite: sb.allowWrite,
            nexusInitialized: dbInfo.exists,
          };
        } catch (err) {
          workspaceStatus = {
            configured: false,
            allowWrite: Boolean(options.allowWrite),
            nexusInitialized: false,
            reason: err instanceof WorkspaceSandboxError ? err.code : 'WORKSPACE_UNAVAILABLE',
          };
        }
        return okResponse({
          version: VERSION,
          ...providerStatus,
          workspace: workspaceStatus,
        });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 4. dramaturg_critique_subgraph
  server.registerTool(
    'dramaturg_critique_subgraph',
    {
      title: 'Critique Bounded Storyboard Subgraph',
      description:
        'Run an evidence-grounded multi-persona writers-room critique over an `InspectedSubgraph`. Hallucinated frame/connection citations are stripped server-side.',
      inputSchema: z.object({
        subgraph: InspectedSubgraphSchema,
        personaIds: z.array(z.string().min(1)).min(1).max(4).optional(),
        focusQuestion: z.string().max(400).optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Critique Bounded Storyboard Subgraph',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: cloudGen,
      },
    },
    async ({ subgraph, personaIds, focusQuestion }) => {
      try {
        const res = await critiqueSubgraph(subgraph as unknown as InspectedSubgraphInput, {
          personaIds,
          focusQuestion,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 5. dramaturg_pitch_variants
  server.registerTool(
    'dramaturg_pitch_variants',
    {
      title: 'Pitch Contrastive C3 Patch Variants',
      description:
        'Pitch 2..4 genuinely distinct Feature Pass C3 `PatchVariant` alternatives tagged with `personaId` and `stanceLabel`, pre-vetted against Taste Engine canon blockers and ranked via Active Best-Worst Scaling (BWS), ready 1:1 for `storyboard_propose_patch`.',
      inputSchema: z.object({
        subgraph: InspectedSubgraphSchema,
        goal: z.string().min(1).max(300),
        variantCount: z.number().int().min(2).max(4).optional(),
        personaIds: z.array(z.string().min(1)).min(1).max(4).optional(),
        canonBundle: CanonBundleSchema.optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Pitch Contrastive C3 Patch Variants',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: cloudGen,
      },
    },
    async ({ subgraph, goal, variantCount, personaIds, canonBundle }) => {
      try {
        const res = await pitchContrastiveVariants(subgraph as unknown as InspectedSubgraphInput, {
          goal,
          variantCount,
          personaIds,
          canonBundle: canonBundle as TasteCanonBundle | undefined,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 6. dramaturg_punch_up_inspector
  server.registerTool(
    'dramaturg_punch_up_inspector',
    {
      title: 'Punch Up Frame Inspector Fields (C2-Safe)',
      description:
        'Sharpen deep domain inspector `content.*` fields and C2 single-line glance labels (`title <=80`, `summary <=140`) for a specific frame in the inspected subgraph.',
      inputSchema: z.object({
        subgraph: InspectedSubgraphSchema,
        frameId: z.string().min(1),
        personaId: z.string().min(1).optional(),
        fields: z.array(z.string().min(1)).max(12).optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Punch Up Frame Inspector Fields (C2-Safe)',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: cloudGen,
      },
    },
    async ({ subgraph, frameId, personaId, fields }) => {
      try {
        const res = await punchUpFrameInspector(subgraph as unknown as InspectedSubgraphInput, {
          frameId,
          personaId,
          fields,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 7. dramaturg_motif_track
  server.registerTool(
    'dramaturg_motif_track',
    {
      title: 'Track Setup-Echo-Payoff Motifs Across Subgraph',
      description:
        'Audit thematic motifs, flags, or props across the inspected subgraph to surface dangling setups and unearned payoffs.',
      inputSchema: z.object({
        subgraph: InspectedSubgraphSchema,
        motifs: z.array(z.string().min(1)).max(12).optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Track Setup-Echo-Payoff Motifs Across Subgraph',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ subgraph, motifs }) => {
      try {
        const res = trackSubgraphMotifs(subgraph as unknown as InspectedSubgraphInput, motifs);
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 8. dramaturg_canon_check
  server.registerTool(
    'dramaturg_canon_check',
    {
      title: 'Run 4D Taste Engine Canon Drift Check',
      description:
        'Score `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness`, and `thematicPayoff` (harmonic-penalized composite 0..100) against a Taste Engine canon bundle, with optional calibrated Gemini Decisions API scoring.',
      inputSchema: z.object({
        subgraph: InspectedSubgraphSchema,
        canonBundle: CanonBundleSchema.optional(),
        passThreshold: z.number().min(0).max(100).optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Run 4D Taste Engine Canon Drift Check',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: cloudGen,
      },
    },
    async ({ subgraph, canonBundle, passThreshold }) => {
      try {
        const session = getDramaturgSession();
        const res = await evaluateCanonCheck4D(subgraph as unknown as InspectedSubgraphInput, {
          canonBundle: (canonBundle as TasteCanonBundle | undefined) ?? session.canonBundle,
          passThreshold,
          forceLocalOnly: session.forceLocalOnly,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 9. dramaturg_table_read
  server.registerTool(
    'dramaturg_table_read',
    {
      title: 'Generate Voice Soundboard & OTIO Table-Read Plan',
      description:
        'Emit `ComedicVoiceDirectiveV2` (18/18 zero-collision Kokoro/Piper voices, `SHIP_LIMITS` `batches[]`, O(n) `parseSsmlLite` validation, Mandarin `zf_`/`zm_` zero-pitch-shift guard), OpenTimelineIO (`Timeline.1`) dual-dialogue tracks, and 2-variant C3 `pacingPatchProposal` on shot timing overruns.',
      inputSchema: z.object({
        subgraph: InspectedSubgraphSchema,
        castOverrides: z.record(z.string(), z.string()).optional(),
        baseTempoBpm: z.number().min(40).max(200).optional(),
        energyMultiplier: z.number().min(0.6).max(1.6).optional(),
        shotBudgets: z
          .array(
            z.object({
              frameId: z.string().min(1),
              shotId: z.string().min(1).optional(),
              parentSequenceId: z.string().min(1).optional(),
              targetDomain: DomainEnum.optional(),
              budgetSeconds: z.number().positive(),
            }),
          )
          .max(50)
          .optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Generate Voice Soundboard & OTIO Table-Read Plan',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ subgraph, castOverrides, baseTempoBpm, energyMultiplier, shotBudgets }) => {
      try {
        const res = generateDramaturgTableRead(subgraph as unknown as InspectedSubgraphInput, {
          castOverrides,
          baseTempoBpm,
          energyMultiplier,
          shotBudgets,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 10. dramaturg_nexus_ingest
  server.registerTool(
    'dramaturg_nexus_ingest',
    {
      title: 'Ingest Subgraph or Cross-Domain Entities into Dramaturg Nexus',
      description:
        'Index Storyboard OS subgraphs, World Forge zones/entities, Marketing proof artifacts, and Taste Engine canon rules into `<workspace>/.dramaturg-nexus/nexus.sqlite` (FTS5 + 768-d RRF + SHA-256 `NexusReceipt` ledger + cross-domain contradiction audit). Requires `--workspace` and `--allow-write` unless `dryRun: true`.',
      inputSchema: z.object({
        artifactPaths: z.array(z.string().min(1).max(260)).max(32).optional(),
        subgraph: InspectedSubgraphSchema.optional(),
        canonBundle: CanonBundleSchema.optional(),
        nodes: z.array(NexusNodeSchema).max(500).optional(),
        edges: z.array(NexusEdgeSchema).max(1000).optional(),
        sourceDigest: z.string().max(128).optional(),
        dryRun: z.boolean().optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Ingest Subgraph or Cross-Domain Entities into Dramaturg Nexus',
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: cloudEmbed,
      },
    },
    async ({ artifactPaths, subgraph, canonBundle, nodes, edges, sourceDigest, dryRun }) => {
      try {
        const session = getDramaturgSession();
        const sandbox = resolveSandbox();
        const embedder = createConfiguredNexusEmbedder({
          forceLocalOnly: session.forceLocalOnly,
        });
        const res = await ingestIntoNexus({
          sandbox,
          artifactPaths,
          subgraph: subgraph as unknown as InspectedSubgraphInput | undefined,
          canonBundle: (canonBundle as TasteCanonBundle | undefined) ?? session.canonBundle,
          nodes: nodes as NexusNodeInput[] | undefined,
          edges: edges as NexusEdgeInput[] | undefined,
          sourceDigest,
          dryRun,
          embedder,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 11. dramaturg_nexus_query
  server.registerTool(
    'dramaturg_nexus_query',
    {
      title: 'Query Cross-Domain Dramaturg Nexus (Hybrid FTS5 + 768-d RRF)',
      description:
        'Search across RPG, Marketing, Cinematic, Screenplay, World Forge, and Canon entities using Reciprocal Rank Fusion (`k=60`) weighted by `PersonaNexusOverlay` and pre-filtered by `forbiddenSources` spoiler seawalls.',
      inputSchema: z.object({
        query: z.string().max(500),
        personaId: z.string().max(64).optional(),
        domains: z.array(NexusDomainEnum).max(6).optional(),
        excludeTags: z.array(ConfidentialTagEnum).max(4).optional(),
        topK: z.number().int().min(1).max(50).optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Query Cross-Domain Dramaturg Nexus (Hybrid FTS5 + 768-d RRF)',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: cloudEmbed,
      },
    },
    async ({ query, personaId, domains, excludeTags, topK }) => {
      try {
        const session = getDramaturgSession();
        const sandbox = resolveSandbox();
        const embedder = createConfiguredNexusEmbedder({
          forceLocalOnly: session.forceLocalOnly,
        });
        const res = await queryNexus({
          sandbox,
          query,
          personaId: personaId ?? session.personaIds[0] ?? null,
          domains: domains as NexusDomain[] | undefined,
          excludeTags: excludeTags as ConfidentialTagKey[] | undefined,
          topK,
          embedder,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  return server;
}
