// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/server.ts ───────────────────────────
//
// Stdio-only MCP server (`io.github.mcp-tool-shop-org/sensor-dramaturg`)
// exposing 8 evidence-grounded, Feature Pass C3-safe creative tools:
//   1. dramaturg_mode_set
//   2. dramaturg_mode_get
//   3. dramaturg_critique_subgraph
//   4. dramaturg_pitch_variants
//   5. dramaturg_punch_up_inspector
//   6. dramaturg_motif_track
//   7. dramaturg_canon_check
//   8. dramaturg_table_read
//
// Zero pack-mutating tools, zero cloud spend (`openWorldHint: false`), and
// non-contradictory 4-hint `ToolAnnotations` across all 8 tools.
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
import { getOllamaHost, getOllamaModel, getProviderMode } from './ollama.js';
import { DRAMATURG_PERSONAS } from './personas/profiles.js';
import { getDramaturgSession, updateDramaturgMode } from './session.js';
import { VERSION } from './version.js';

export const DRAMATURG_MCP_NAME = 'io.github.mcp-tool-shop-org/sensor-dramaturg';

export const DRAMATURG_TOOL_NAMES = [
  'dramaturg_mode_set',
  'dramaturg_mode_get',
  'dramaturg_critique_subgraph',
  'dramaturg_pitch_variants',
  'dramaturg_punch_up_inspector',
  'dramaturg_motif_track',
  'dramaturg_canon_check',
  'dramaturg_table_read',
] as const;

export type DramaturgToolName = (typeof DRAMATURG_TOOL_NAMES)[number];

const DomainEnum = z.enum(['rpg', 'marketing', 'cinematic', 'screenplay']);

const SubgraphFrameSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  title: z.string(),
  summary: z.string(),
  parentFrameId: z.string().nullable().optional(),
  content: z.record(z.string(), z.unknown()).optional(),
  annotations: z
    .array(z.object({ id: z.string().optional(), type: z.string(), text: z.string() }))
    .optional(),
}).passthrough();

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

const SubgraphConnectionSchema = z.object({
  id: z.string().min(1),
  fromFrameId: z.string().min(1),
  toFrameId: z.string().min(1),
  type: z.string().min(1),
  label: z.string().optional(),
}).passthrough();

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
      }),
    )
    .min(1),
});

const GenericOutputSchema = z.object({
  ok: z.boolean(),
}).passthrough();

function okResponse(payload: Record<string, unknown>) {
  const structuredContent = { ok: true, ...payload };
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

function errResponse(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const structuredContent = {
    ok: false,
    error: {
      code: 'DRAMATURG_TOOL_ERROR',
      message,
    },
  };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

export function createSensorDramaturgServer(): McpServer {
  const server = new McpServer(
    {
      name: DRAMATURG_MCP_NAME,
      version: VERSION,
    },
    {
      instructions:
        'Evidence-grounded writers-room companion for Storyboard OS across RPG, Marketing, Cinematic, and Screenplay verticals. Feed the output of `storyboard_inspect_subgraph` into `dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, or `dramaturg_table_read`, then pass `patchProposal` directly into `storyboard_propose_patch` for human side-by-side review in `PatchReviewDrawer`. Never mutates user packs directly (Feature Pass C3).',
    },
  );

  // 1. dramaturg_mode_set
  server.registerTool(
    'dramaturg_mode_set',
    {
      title: 'Configure Dramaturg Personas & Autonomy',
      description:
        'Configure active vertical domain, 1..4 five-layer creative personas, autonomy level (0..3), and optional Taste Engine canon bundle for the writers-room session.',
      inputSchema: z.object({
        domainId: DomainEnum.optional(),
        personaIds: z.array(z.string().min(1)).min(1).max(4).optional(),
        autonomy: z.number().int().min(0).max(3).optional(),
        canonBundle: CanonBundleSchema.nullable().optional(),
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
    async ({ domainId, personaIds, autonomy, canonBundle }) => {
      try {
        const session = updateDramaturgMode({
          domainId,
          personaIds,
          autonomy: autonomy as AutonomyLevel | undefined,
          canonBundle: canonBundle as TasteCanonBundle | null | undefined,
        });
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
        'Return current writers-room session state, local provider configuration, and all 12 five-layer vertical personas.',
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
      const personas = Object.values(DRAMATURG_PERSONAS).map(p => ({
        id: p.id,
        domain: p.domain,
        label: p.label,
        defaultStanceLabel: p.defaultStanceLabel,
        coreAttitude: p.coreAttitude,
      }));
      return okResponse({
        session,
        provider: {
          mode: getProviderMode(),
          ollamaHost: getOllamaHost(),
          model: getOllamaModel(),
        },
        personas,
      });
    },
  );

  // 3. dramaturg_critique_subgraph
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
        openWorldHint: false,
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

  // 4. dramaturg_pitch_variants
  server.registerTool(
    'dramaturg_pitch_variants',
    {
      title: 'Pitch Contrastive C3 Patch Variants',
      description:
        'Pitch 2..4 genuinely distinct Feature Pass C3 `PatchVariant` alternatives tagged with `personaId` and `stanceLabel`, ranked via Best-Worst Scaling (BWS), with omitted `position`/`size` ready 1:1 for `storyboard_propose_patch` auto-layout.',
      inputSchema: z.object({
        subgraph: InspectedSubgraphSchema,
        goal: z.string().min(1).max(300),
        variantCount: z.number().int().min(2).max(4).optional(),
        personaIds: z.array(z.string().min(1)).min(1).max(4).optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Pitch Contrastive C3 Patch Variants',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ subgraph, goal, variantCount, personaIds }) => {
      try {
        const res = await pitchContrastiveVariants(subgraph as unknown as InspectedSubgraphInput, {
          goal,
          variantCount,
          personaIds,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 5. dramaturg_punch_up_inspector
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
        openWorldHint: false,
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

  // 6. dramaturg_motif_track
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

  // 7. dramaturg_canon_check
  server.registerTool(
    'dramaturg_canon_check',
    {
      title: 'Run 4D Taste Engine Canon Drift Check',
      description:
        'Score `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness`, and `thematicPayoff` (harmonic-penalized composite 0..100) against a Taste Engine canon bundle.',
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
        openWorldHint: false,
      },
    },
    async ({ subgraph, canonBundle, passThreshold }) => {
      try {
        const session = getDramaturgSession();
        const res = await evaluateCanonCheck4D(subgraph as unknown as InspectedSubgraphInput, {
          canonBundle: (canonBundle as TasteCanonBundle | undefined) ?? session.canonBundle,
          passThreshold,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  // 8. dramaturg_table_read
  server.registerTool(
    'dramaturg_table_read',
    {
      title: 'Generate Voice Soundboard Table-Read Directives',
      description:
        'Emit `ComedicVoiceDirectiveV2` (reciprocal Kokoro/VITS speed, [0.35, 0.78] VITS clarity clamps, Mandarin `zf_`/`zm_` zero-pitch-shift tonal guard), `MusicalVoiceDirective`, and drop-in `cast` + `dialogueScript` for `@mcptoolshop/voice-soundboard-mcp`.',
      inputSchema: z.object({
        subgraph: InspectedSubgraphSchema,
        castOverrides: z.record(z.string(), z.string()).optional(),
        baseTempoBpm: z.number().min(40).max(200).optional(),
        energyMultiplier: z.number().min(0.6).max(1.6).optional(),
      }),
      outputSchema: GenericOutputSchema,
      annotations: {
        title: 'Generate Voice Soundboard Table-Read Directives',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ subgraph, castOverrides, baseTempoBpm, energyMultiplier }) => {
      try {
        const res = generateDramaturgTableRead(subgraph as unknown as InspectedSubgraphInput, {
          castOverrides,
          baseTempoBpm,
          energyMultiplier,
        });
        return okResponse({ ...res });
      } catch (err) {
        return errResponse(err);
      }
    },
  );

  return server;
}
