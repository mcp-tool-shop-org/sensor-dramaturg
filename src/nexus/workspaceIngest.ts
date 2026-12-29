// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/workspaceIngest.ts ────────────
//
// Schema-Driven Multi-Vertical Workspace Artifact Decomposer:
//   - Reads `.storyboard.json` Project Packs (RPG, Screenplay, Cinematic,
//     Marketing), `.wfproject.json` World Forge v1.1.0 spatial projects, and
//     frozen Taste Engine canon bundles strictly through `WorkspaceSandbox`.
//   - Isolates confidential sub-notes (`authorOnlyNotes` -> `:note_0`,
//     NDA `vfxRequirements` -> `:vfx_<i>`, restricted `customerStateBefore`)
//     into separate child vertices with 4-tier `visibilityTier`.
//   - Materializes deduplicated canonical state/prop/claim anchor vertices and
//     `NexusStateFact` tuples for 3-chain cross-domain contradiction detection.
//   - Computes sorted-key canonical JSON SHA-256 digests per file and folds
//     their domain-separated binary Merkle root (`merkleRootSha256`).
//
// ─────────────────────────────────────────────────────────────────────────────

import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { relative } from 'node:path';
import type {
  NexusArtifactDigest,
  NexusDomain,
  NexusEdgeInput,
  NexusNodeInput,
  NexusSourceTag,
  NexusStateFact,
  NexusVisibilityTier,
} from './contracts.js';
import { NEXUS_VISIBILITY_TIERS } from './contracts.js';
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
} from './ids.js';
import {
  canonicalizeSortedJson,
  compareUtf8Bytewise,
  computeArtifactMerkleRoot,
  sha256Hex,
} from './rrf.js';
import { MAX_SANDBOX_PAYLOAD_BYTES, type WorkspaceSandbox } from './sandbox.js';

export interface WorkspaceDecompositionResult {
  readonly nodes: NexusNodeInput[];
  readonly edges: NexusEdgeInput[];
  readonly stateFacts: NexusStateFact[];
  readonly artifactDigests: NexusArtifactDigest[];
  readonly merkleRootSha256: string;
}

function toPosixRelative(rootReal: string, resolvedFile: string): string {
  return relative(rootReal, resolvedFile).replace(/\\/g, '/');
}

function parseVisibilityTier(
  raw: unknown,
  fallback: NexusVisibilityTier,
): NexusVisibilityTier {
  if (
    typeof raw === 'string' &&
    (NEXUS_VISIBILITY_TIERS as readonly string[]).includes(raw)
  ) {
    return raw as NexusVisibilityTier;
  }
  return fallback;
}

function mapVisibilityToSourceTag(
  tier: NexusVisibilityTier,
  domain: NexusDomain,
): NexusSourceTag {
  if (tier === 'spoiler_author_only') return 'rpg:authorOnlyNotes';
  if (tier === 'nda_confidential') {
    if (domain === 'cinematic') return 'cinematic:unreleasedSpoiler';
    if (domain === 'screenplay') return 'screenplay:ndaLocked';
    return 'cinematic:unreleasedSpoiler';
  }
  return 'public';
}

function parseStateAssignment(expr: string): { key: string; value: string } | null {
  const trimmed = expr.trim();
  if (!trimmed) return null;
  const eqIdx = trimmed.indexOf('=');
  if (eqIdx <= 0) {
    return { key: trimmed, value: 'true' };
  }
  const key = trimmed.slice(0, eqIdx).trim();
  const value = trimmed.slice(eqIdx + 1).trim();
  if (!key) return null;
  return { key, value: value || 'true' };
}

export function decomposeWorkspaceArtifacts(
  sandbox: WorkspaceSandbox,
  artifactPaths: readonly string[],
): WorkspaceDecompositionResult {
  const nodeMap = new Map<string, NexusNodeInput>();
  const edges: NexusEdgeInput[] = [];
  const stateFacts: NexusStateFact[] = [];
  const artifactDigests: NexusArtifactDigest[] = [];

  const upsertNode = (node: NexusNodeInput): void => {
    if (!nodeMap.has(node.nodeId)) {
      nodeMap.set(node.nodeId, node);
    }
  };

  const ensureAnchorNode = (
    anchorId: string,
    entityKind: 'state_anchor' | 'prop_anchor' | 'claim_anchor',
    title: string,
    summary: string,
    projectId: string,
    visibilityTier: NexusVisibilityTier = 'public_safe',
    metadata: Readonly<Record<string, unknown>> = {},
  ): string => {
    upsertNode({
      nodeId: anchorId,
      domain: entityKind === 'claim_anchor' ? 'marketing' : 'world-forge',
      projectId,
      entityKind,
      title,
      summary,
      bodyText: `${title} ${summary}`,
      visibilityTier,
      sourceTag: mapVisibilityToSourceTag(visibilityTier, entityKind === 'claim_anchor' ? 'marketing' : 'world-forge'),
      metadata,
    });
    return anchorId;
  };

  for (const relOrAbs of artifactPaths) {
    const resolved = sandbox.resolvePath(relOrAbs);
    const fd = openSync(resolved, 'r');
    let rawText: string;
    try {
      const st = fstatSync(fd);
      if (st.size > MAX_SANDBOX_PAYLOAD_BYTES) {
        throw new Error(
          `Artifact "${relOrAbs}" exceeds MAX_SANDBOX_PAYLOAD_BYTES (${st.size} > ${MAX_SANDBOX_PAYLOAD_BYTES}).`,
        );
      }
      const buf = Buffer.alloc(st.size);
      const bytesRead = st.size > 0 ? readSync(fd, buf, 0, st.size, 0) : 0;
      rawText = buf.subarray(0, bytesRead).toString('utf8');
    } finally {
      closeSync(fd);
    }
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const posixPath = toPosixRelative(sandbox.rootRealPath, resolved);
    const contentSha256 = sha256Hex(canonicalizeSortedJson(parsed));
    artifactDigests.push({ posixPath, contentSha256 });

    // ── Case 1: Storyboard OS Project Pack (`kind === 'storyboard-project-pack'`) ──
    if (parsed.kind === 'storyboard-project-pack' && parsed.project && typeof parsed.project === 'object') {
      const rawDomain = String(parsed.domain ?? 'rpg').toLowerCase();
      const domain: NexusDomain =
        rawDomain === 'screenplay' || rawDomain.includes('screenplay')
          ? 'screenplay'
          : rawDomain === 'cinematic' || rawDomain.includes('cinematic')
            ? 'cinematic'
            : rawDomain === 'marketing' || rawDomain.includes('marketing')
              ? 'marketing'
              : 'rpg';
      const proj = parsed.project as Record<string, unknown>;
      const projectId = String(proj.id ?? 'project');
      const boardsList: Array<Record<string, unknown>> =
        Array.isArray(proj.storyboards) && proj.storyboards.length > 0
          ? (proj.storyboards as Array<Record<string, unknown>>)
          : proj.storyboard && typeof proj.storyboard === 'object'
            ? [proj.storyboard as Record<string, unknown>]
            : [proj];
      const frames: Array<Record<string, unknown>> = [];
      const conns: Array<Record<string, unknown>> = [];
      for (const b of boardsList) {
        if (Array.isArray(b.frames)) {
          frames.push(...(b.frames as Array<Record<string, unknown>>));
        }
        if (Array.isArray(b.connections)) {
          conns.push(...(b.connections as Array<Record<string, unknown>>));
        }
      }
      const defaultTier: NexusVisibilityTier =
        domain === 'screenplay' ? 'internal_production' : 'public_safe';

      for (const frame of frames) {
        const fid = String(frame.id ?? '');
        if (!fid) continue;
        const content =
          frame.content && typeof frame.content === 'object'
            ? (frame.content as Record<string, unknown>)
            : {};
        const frameTier = parseVisibilityTier(
          content.visibility_tier ?? frame.visibility_tier,
          defaultTier,
        );
        const nodeId = buildFrameNodeId(domain, fid);

        // Build clean searchable prose bodyText + lean metadata (avoiding 3x JSON duplication in SQLite + FTS5)
        const proseParts: string[] = [];
        for (const fieldKey of [
          'designerNotes',
          'playerVisibleText',
          'stakes',
          'intent',
          'visualDescription',
          'objective',
          'coreMessage',
          'messageClaim',
          'slugline',
          'dramaticGoal',
          'conflict',
          'turn',
        ] as const) {
          const fv = content[fieldKey];
          if (typeof fv === 'string' && fv.trim()) proseParts.push(fv.trim());
        }
        if (Array.isArray(content.actionLines)) {
          for (const al of content.actionLines) {
            if (typeof al === 'string' && al.trim()) proseParts.push(al.trim());
          }
        }
        if (Array.isArray(content.dialogue)) {
          for (const dl of content.dialogue) {
            if (typeof dl === 'string' && dl.trim()) proseParts.push(dl.trim());
          }
        }
        if (Array.isArray(content.dialogueBlocks)) {
          for (const blk of content.dialogueBlocks.slice(0, 3)) {
            if (blk && typeof blk === 'object') {
              const rec = blk as Record<string, unknown>;
              if (Array.isArray(rec.lines)) {
                proseParts.push(rec.lines.filter((x): x is string => typeof x === 'string').join(' '));
              } else if (typeof rec.dialogue === 'string') {
                proseParts.push(rec.dialogue);
              }
            }
          }
        }

        const leanMeta: Record<string, unknown> = {
          frameId: fid,
          visibility_tier: frameTier,
          ...(typeof content.zoneId === 'string' ? { zoneId: content.zoneId } : {}),
          ...(content.requiresProof === true ? { requiresProof: true } : {}),
          ...(content.hasTransitionGate === true ? { hasTransitionGate: true } : {}),
          ...(content.allowZoneJump === true ? { allowZoneJump: true } : {}),
          ...(typeof content.claimId === 'string' ? { claimId: content.claimId } : {}),
        };

        upsertNode({
          nodeId,
          domain,
          projectId,
          entityKind: String(frame.type ?? 'frame'),
          title: String(frame.title ?? fid),
          summary: String(frame.summary ?? ''),
          bodyText: proseParts.join(' '),
          visibilityTier: frameTier,
          sourceTag: mapVisibilityToSourceTag(frameTier, domain),
          metadata: leanMeta,
        });

        // Sub-note isolation 1: RPG `authorOnlyNotes` (string or string[])
        const rawAuthorNotes: string[] =
          typeof content.authorOnlyNotes === 'string' && content.authorOnlyNotes.trim().length > 0
            ? [content.authorOnlyNotes.trim()]
            : Array.isArray(content.authorOnlyNotes)
              ? content.authorOnlyNotes
                  .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
                  .map(x => x.trim())
              : [];
        rawAuthorNotes.forEach((noteText, nIdx) => {
          const noteId = buildAuthorNoteNodeId(domain, fid, nIdx);
          upsertNode({
            nodeId: noteId,
            domain,
            projectId,
            entityKind: 'author_only_note',
            title: `${String(frame.title ?? fid)} — Author Secret Note`,
            summary: noteText,
            bodyText: noteText,
            visibilityTier: 'spoiler_author_only',
            sourceTag: 'rpg:authorOnlyNotes',
            metadata: {
              parentFrameId: fid,
              authorOnlyNotes: noteText,
            },
          });
          edges.push({
            edgeId: buildAuthorNoteEdgeId(noteId),
            predicate: 'CONTINUITY_DEPENDS_ON',
            fromNodeId: noteId,
            toNodeId: nodeId,
          });
        });

        // Sub-note isolation 2: NDA `vfxRequirements`
        const vfxRaw = content.vfxRequirements;
        const vfxItems: Array<{ text: string; nda: boolean }> = [];
        if (typeof vfxRaw === 'string' && vfxRaw.trim().length > 0) {
          vfxItems.push({
            text: vfxRaw.trim(),
            nda: vfxRaw.includes('NDA_') || content.vfxVisibilityTier === 'nda_confidential',
          });
        } else if (Array.isArray(vfxRaw)) {
          for (const item of vfxRaw) {
            if (typeof item === 'string' && item.trim().length > 0) {
              vfxItems.push({ text: item.trim(), nda: item.includes('NDA_') });
            } else if (item && typeof item === 'object') {
              const rec = item as Record<string, unknown>;
              const txt = String(rec.spec ?? rec.description ?? rec.text ?? '').trim();
              if (txt) {
                vfxItems.push({
                  text: txt,
                  nda:
                    rec.visibility_tier === 'nda_confidential' ||
                    txt.includes('NDA_'),
                });
              }
            }
          }
        }
        vfxItems.forEach((vfx, vIdx) => {
          if (vfx.nda) {
            const vfxNodeId = buildVfxSubnodeId(domain, fid, vIdx);
            upsertNode({
              nodeId: vfxNodeId,
              domain,
              projectId,
              entityKind: 'vfx_nda_spec',
              title: `${String(frame.title ?? fid)} — NDA VFX Spec #${vIdx + 1}`,
              summary: vfx.text,
              bodyText: vfx.text,
              visibilityTier: 'nda_confidential',
              sourceTag: 'cinematic:unreleasedSpoiler',
              metadata: {
                parentFrameId: fid,
                ndaConfidential: true,
                vfxSpec: vfx.text,
              },
            });
            edges.push({
              edgeId: buildVfxSubnodeEdgeId(vfxNodeId),
              predicate: 'CONTINUITY_DEPENDS_ON',
              fromNodeId: nodeId,
              toNodeId: vfxNodeId,
            });
          }
        });

        // Zone link (`zoneId`)
        if (typeof content.zoneId === 'string' && content.zoneId.trim().length > 0) {
          const wfZoneNodeId = buildWorldForgeZoneNodeId(content.zoneId);
          edges.push({
            edgeId: buildZoneAnchorEdgeId(nodeId, content.zoneId),
            predicate: 'ANCHORS_BEAT_IN_ZONE',
            fromNodeId: nodeId,
            toNodeId: wfZoneNodeId,
          });
        }

        // State mutations (`stateChanges` / `mutatesState`)
        const mutList = Array.isArray(content.stateChanges)
          ? content.stateChanges
          : Array.isArray(content.mutatesState)
            ? content.mutatesState
            : [];
        for (const rawExpr of mutList) {
          if (typeof rawExpr !== 'string') continue;
          const kv = parseStateAssignment(rawExpr);
          if (!kv) continue;
          stateFacts.push({
            nodeId,
            op: 'mutates',
            stateKey: kv.key,
            stateValue: kv.value,
          });
          if (content.materializeStateAnchors !== false) {
            const isProp = kv.key.startsWith('prop:');
            const anchorId = buildStateAnchorNodeId(kv.key);
            ensureAnchorNode(
              anchorId,
              isProp ? 'prop_anchor' : 'state_anchor',
              `State Anchor ${kv.key}`,
              `Canonical cross-domain state key ${kv.key}.`,
              projectId,
            );
            edges.push({
              edgeId: `edge-mut-${nodeId}-${kv.key}`,
              predicate: 'mutates_state',
              fromNodeId: nodeId,
              toNodeId: anchorId,
              metadata: { stateKey: kv.key, stateValue: kv.value },
            });
          }
        }

        // State prerequisites (`entryConditions` / `requiresState`)
        const reqList = Array.isArray(content.entryConditions)
          ? content.entryConditions
          : Array.isArray(content.requiresState)
            ? content.requiresState
            : [];
        for (const rawExpr of reqList) {
          if (typeof rawExpr !== 'string') continue;
          const kv = parseStateAssignment(rawExpr);
          if (!kv) continue;
          stateFacts.push({
            nodeId,
            op: 'requires',
            stateKey: kv.key,
            stateValue: kv.value,
          });
          if (content.materializeStateAnchors !== false) {
            const isProp = kv.key.startsWith('prop:');
            const anchorId = buildStateAnchorNodeId(kv.key);
            ensureAnchorNode(
              anchorId,
              isProp ? 'prop_anchor' : 'state_anchor',
              `State Anchor ${kv.key}`,
              `Canonical cross-domain state key ${kv.key}.`,
              projectId,
            );
            edges.push({
              edgeId: `edge-req-${nodeId}-${kv.key}`,
              predicate: 'requires_state',
              fromNodeId: nodeId,
              toNodeId: anchorId,
              metadata: { stateKey: kv.key, stateValue: kv.value },
            });
          }
        }

        // Depicted characters & props (`depictsEntities` / `requiredProps`)
        const depicts = Array.isArray(content.depictsEntities) ? content.depictsEntities : [];
        for (const rawEnt of depicts) {
          if (typeof rawEnt !== 'string' || !rawEnt.trim()) continue;
          const entId = rawEnt.trim();
          const targetId = buildWorldForgeEntityNodeId(entId);
          edges.push({
            edgeId: `edge-depicts-${nodeId}-${targetId}`,
            predicate: 'depicts_entity',
            fromNodeId: nodeId,
            toNodeId: targetId,
          });
          if (entId.startsWith('npc:') || entId.startsWith('wf:entity:')) {
            const cleanSlug = entId.replace(/^wf:entity:/, '').replace(/^npc:/, '');
            stateFacts.push({
              nodeId,
              op: 'requires',
              stateKey: `entity:${cleanSlug}`,
              stateValue: 'alive',
            });
          }
        }

        const reqProps = Array.isArray(content.requiredProps) ? content.requiredProps : [];
        for (const rawProp of reqProps) {
          if (typeof rawProp !== 'string' || !rawProp.trim()) continue;
          const propSlug = rawProp.trim().replace(/^prop:/, '').replace(/^wf:item:/, '');
          const propKey = `prop:${propSlug}`;
          stateFacts.push({
            nodeId,
            op: 'requires',
            stateKey: propKey,
            stateValue: 'intact',
          });
          edges.push({
            edgeId: `edge-prop-${nodeId}-${propSlug}`,
            predicate: 'depicts_entity',
            fromNodeId: nodeId,
            toNodeId: buildWorldForgeItemNodeId(rawProp),
          });
        }

        // Cross-vertical beat adaptation (`adaptsBeats`)
        const adapts = Array.isArray(content.adaptsBeats) ? content.adaptsBeats : [];
        for (const targetBeat of adapts) {
          if (typeof targetBeat !== 'string' || !targetBeat.trim()) continue;
          edges.push({
            edgeId: `edge-adapts-${nodeId}-${targetBeat.trim()}`,
            predicate: 'adapts_beat',
            fromNodeId: nodeId,
            toNodeId: targetBeat.trim(),
          });
        }

        // Canon rule bindings (`governedByCanon`)
        const canonIds = Array.isArray(content.governedByCanon) ? content.governedByCanon : [];
        for (const cid of canonIds) {
          if (typeof cid !== 'string' || !cid.trim()) continue;
          const ruleTarget = buildCanonRuleNodeId(cid);
          edges.push({
            edgeId: buildCanonRuleEdgeId(nodeId, cid),
            predicate: 'governed_by_canon',
            fromNodeId: nodeId,
            toNodeId: ruleTarget,
          });
        }

        // Marketing claims & evidence anchors (`claimId`, `evidenceLockId`, `referencesVisualBeat`)
        if (typeof content.claimId === 'string' && content.claimId.trim().length > 0) {
          const claimId = buildClaimAnchorNodeId(content.claimId);
          const hasProof =
            typeof content.evidenceLockSha256 === 'string' &&
            content.evidenceLockSha256.trim().length > 0;
          ensureAnchorNode(
            claimId,
            'claim_anchor',
            `Marketing Claim ${content.claimId.trim()}`,
            String(content.coreMessage ?? frame.summary ?? ''),
            projectId,
            'public_safe',
            {
              sourceFrameId: nodeId,
              evidenceLockSha256: hasProof ? String(content.evidenceLockSha256).trim() : null,
              referencedNdaNodeId:
                typeof content.referencedNdaNodeId === 'string'
                  ? content.referencedNdaNodeId
                  : null,
            },
          );
          if (hasProof) {
            edges.push({
              edgeId: `edge-claim-ev-${nodeId}-${claimId}`,
              predicate: 'claims_evidence',
              fromNodeId: nodeId,
              toNodeId: claimId,
            });
          }
          if (typeof content.referencedNdaNodeId === 'string' && content.referencedNdaNodeId.trim()) {
            edges.push({
              edgeId: `edge-promotes-${nodeId}-${content.referencedNdaNodeId.trim()}`,
              predicate: 'PROMOTES_BEAT_IN_TOUCHPOINT',
              fromNodeId: nodeId,
              toNodeId: content.referencedNdaNodeId.trim(),
            });
          }
        }
      }

      for (const conn of conns) {
        const cid = String(conn.id ?? '');
        const fromId = String(conn.fromFrameId ?? '');
        const toId = String(conn.toFrameId ?? '');
        if (!cid || !fromId || !toId) continue;
        edges.push({
          edgeId: buildConnectionEdgeId(domain, cid),
          predicate: 'CONTINUITY_DEPENDS_ON',
          fromNodeId: buildFrameNodeId(domain, fromId),
          toNodeId: buildFrameNodeId(domain, toId),
          metadata: { type: String(conn.type ?? 'sequence') },
        });
      }
      continue;
    }

    // ── Case 2: World Forge Project (`.wfproject.json`, `zones` + `map`) ──
    if (Array.isArray(parsed.zones) && parsed.map && typeof parsed.map === 'object') {
      const projectId = String(parsed.id ?? 'world-forge-project');
      const zones = parsed.zones as Array<Record<string, unknown>>;
      const districts = Array.isArray(parsed.districts)
        ? (parsed.districts as Array<Record<string, unknown>>)
        : [];
      const landmarks = Array.isArray(parsed.landmarks)
        ? (parsed.landmarks as Array<Record<string, unknown>>)
        : [];
      const entities = Array.isArray(parsed.entityPlacements)
        ? (parsed.entityPlacements as Array<Record<string, unknown>>)
        : [];
      const items = Array.isArray(parsed.itemPlacements)
        ? (parsed.itemPlacements as Array<Record<string, unknown>>)
        : [];
      const gates = Array.isArray(parsed.gates)
        ? (parsed.gates as Array<Record<string, unknown>>)
        : Array.isArray(parsed.connections)
          ? (parsed.connections as Array<Record<string, unknown>>).filter(c => Boolean(c.gateId || c.requiresFlag))
          : [];

      for (const z of zones) {
        const zid = String(z.id ?? '');
        if (!zid) continue;
        const wfNodeId = buildWorldForgeZoneNodeId(zid);
        const zTier = parseVisibilityTier(z.visibility_tier, 'public_safe');
        upsertNode({
          nodeId: wfNodeId,
          domain: 'world-forge',
          projectId,
          entityKind: 'zone',
          title: String(z.name ?? zid),
          summary: String(z.description ?? ''),
          bodyText: `${String(z.name ?? zid)} ${String(z.description ?? '')}`.trim(),
          visibilityTier: zTier,
          sourceTag: mapVisibilityToSourceTag(zTier, 'world-forge'),
          metadata: { ...z },
        });
        const reqFlags = Array.isArray(z.requiredFlags) ? z.requiredFlags : [];
        for (const rf of reqFlags) {
          if (typeof rf !== 'string') continue;
          const kv = parseStateAssignment(rf);
          if (!kv) continue;
          stateFacts.push({
            nodeId: wfNodeId,
            op: 'requires',
            stateKey: kv.key,
            stateValue: kv.value,
          });
          const anchorId = ensureAnchorNode(
            buildStateAnchorNodeId(kv.key),
            'state_anchor',
            `State Anchor ${kv.key}`,
            `Spatial entry prerequisite ${kv.key}.`,
            projectId,
          );
          edges.push({
            edgeId: `edge-wf-req-${wfNodeId}-${kv.key}`,
            predicate: 'requires_state',
            fromNodeId: wfNodeId,
            toNodeId: anchorId,
          });
        }
      }

      for (const d of districts) {
        const did = String(d.id ?? '');
        if (!did) continue;
        const dTier = parseVisibilityTier(d.visibility_tier, 'public_safe');
        upsertNode({
          nodeId: buildWorldForgeDistrictNodeId(did),
          domain: 'world-forge',
          projectId,
          entityKind: 'district',
          title: String(d.name ?? did),
          summary: String(d.description ?? `District ${did}`),
          bodyText: `${String(d.name ?? did)} ${String(d.description ?? '')}`.trim(),
          visibilityTier: dTier,
          sourceTag: mapVisibilityToSourceTag(dTier, 'world-forge'),
          metadata: { ...d },
        });
      }

      for (const lm of landmarks) {
        const lid = String(lm.id ?? '');
        if (!lid) continue;
        const lTier = parseVisibilityTier(lm.visibility_tier, 'public_safe');
        upsertNode({
          nodeId: buildWorldForgeLandmarkNodeId(lid),
          domain: 'world-forge',
          projectId,
          entityKind: 'landmark',
          title: String(lm.name ?? lid),
          summary: String(lm.description ?? `Landmark ${lid}`),
          bodyText: `${String(lm.name ?? lid)} ${String(lm.description ?? '')}`.trim(),
          visibilityTier: lTier,
          sourceTag: mapVisibilityToSourceTag(lTier, 'world-forge'),
          metadata: { ...lm },
        });
      }

      for (const ent of entities) {
        const eid = String(ent.entityId ?? ent.id ?? '');
        if (!eid) continue;
        const eTier = parseVisibilityTier(ent.visibility_tier, 'internal_production');
        upsertNode({
          nodeId: buildWorldForgeEntityNodeId(eid),
          domain: 'world-forge',
          projectId,
          entityKind: String(ent.role ?? 'npc'),
          title: String(ent.name ?? eid),
          summary: String(ent.description ?? `World Forge entity ${eid}`),
          bodyText: JSON.stringify(ent),
          visibilityTier: eTier,
          sourceTag: mapVisibilityToSourceTag(eTier, 'world-forge'),
          metadata: { ...ent },
        });
      }

      for (const item of items) {
        const iid = String(item.itemId ?? item.id ?? '');
        if (!iid) continue;
        const iTier = parseVisibilityTier(item.visibility_tier, 'public_safe');
        upsertNode({
          nodeId: buildWorldForgeItemNodeId(iid),
          domain: 'world-forge',
          projectId,
          entityKind: 'item',
          title: String(item.name ?? iid),
          summary: String(item.description ?? `World Forge item ${iid}`),
          bodyText: `${String(item.name ?? iid)} ${String(item.description ?? '')}`.trim(),
          visibilityTier: iTier,
          sourceTag: mapVisibilityToSourceTag(iTier, 'world-forge'),
          metadata: { ...item },
        });
      }

      for (const gate of gates) {
        const gid = String(gate.gateId ?? gate.id ?? '');
        if (!gid) continue;
        const gTier = parseVisibilityTier(gate.visibility_tier, 'internal_production');
        const gNodeId = buildWorldForgeGateNodeId(gid);
        upsertNode({
          nodeId: gNodeId,
          domain: 'world-forge',
          projectId,
          entityKind: 'gate',
          title: String(gate.name ?? gid),
          summary: String(gate.description ?? `Spatial gate ${gid}`),
          bodyText: JSON.stringify(gate),
          visibilityTier: gTier,
          sourceTag: mapVisibilityToSourceTag(gTier, 'world-forge'),
          metadata: { ...gate },
        });
        if (typeof gate.requiresFlag === 'string' && gate.requiresFlag.trim()) {
          const kv = parseStateAssignment(gate.requiresFlag);
          if (kv) {
            stateFacts.push({
              nodeId: gNodeId,
              op: 'requires',
              stateKey: kv.key,
              stateValue: kv.value,
            });
            const anchorId = ensureAnchorNode(
              buildStateAnchorNodeId(kv.key),
              'state_anchor',
              `State Anchor ${kv.key}`,
              `Gate prerequisite ${kv.key}.`,
              projectId,
            );
            edges.push({
              edgeId: `edge-gate-req-${gNodeId}-${kv.key}`,
              predicate: 'requires_state',
              fromNodeId: gNodeId,
              toNodeId: anchorId,
            });
          }
        }
      }
      continue;
    }

    // ── Case 3: Taste Engine Canon Ruleset (`rules` array) ──
    if (Array.isArray(parsed.rules)) {
      const canonId = String(parsed.canonId ?? 'canon');
      const projectId = String(parsed.projectId ?? canonId);
      const rules = parsed.rules as Array<Record<string, unknown>>;
      for (const r of rules) {
        const rid = String(r.ruleId ?? r.id ?? '');
        if (!rid) continue;
        const polarity = String(r.polarity ?? r.kind ?? 'must');
        const statement = String(r.statement ?? '');
        const title = String(r.title ?? `${rid} (${polarity})`);
        upsertNode({
          nodeId: buildCanonRuleNodeId(rid),
          domain: 'canon',
          projectId,
          entityKind: `canon_${polarity}`,
          title,
          summary: statement,
          bodyText: `${title} ${statement}`,
          visibilityTier: 'public_safe',
          sourceTag: 'public',
          metadata: {
            canonId,
            ruleId: rid,
            polarity,
            dimension: String(r.dimension ?? 'doctrineAlignment'),
          },
        });
      }
      continue;
    }
  }

  artifactDigests.sort((a, b) => compareUtf8Bytewise(a.posixPath, b.posixPath));
  const merkleRootSha256 = computeArtifactMerkleRoot(artifactDigests);

  return {
    nodes: [...nodeMap.values()],
    edges,
    stateFacts,
    artifactDigests,
    merkleRootSha256,
  };
}
