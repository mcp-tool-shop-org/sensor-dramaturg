// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/ids.ts ────────────────────────
//
// Canonical Cross-Domain Nexus Node & Edge ID Builders:
//   - Single source of truth shared by `workspaceIngest.ts` and `store.ts`
//     (`extractNexusGraphFromSubgraph`) so Storyboard OS subgraphs,
//     `.storyboard.json` Project Packs, `.wfproject.json` World Forge worlds,
//     and Taste Engine canon rules join deterministically to identical vertices:
//       * Frames:            `<prefix>:<frameId>`
//       * Author sub-notes:  `<prefix>:<frameId>:note_<index>`
//       * NDA VFX sub-notes: `<prefix>:<frameId>:vfx_<index>`
//       * World Forge zones: `wf:zone:<zoneId>`
//       * Canon rules:       `canon:<ruleId>`
//
// ─────────────────────────────────────────────────────────────────────────────

import type { NexusDomain } from './contracts.js';

export function nexusDomainPrefix(domain: NexusDomain): string {
  switch (domain) {
    case 'rpg':
      return 'rpg';
    case 'screenplay':
      return 'scr';
    case 'cinematic':
      return 'cin';
    case 'marketing':
      return 'mkt';
    case 'world-forge':
      return 'wf';
    case 'canon':
      return 'canon';
  }
}

export function buildFrameNodeId(domain: NexusDomain, frameId: string): string {
  const prefix = nexusDomainPrefix(domain);
  const cleanId = frameId.trim();
  return cleanId.startsWith(`${prefix}:`) ? cleanId : `${prefix}:${cleanId}`;
}

export function buildAuthorNoteNodeId(
  domain: NexusDomain,
  frameId: string,
  index: number,
): string {
  return `${buildFrameNodeId(domain, frameId)}:note_${index}`;
}

export function buildVfxSubnodeId(
  domain: NexusDomain,
  frameId: string,
  index: number,
): string {
  return `${buildFrameNodeId(domain, frameId)}:vfx_${index}`;
}

export function normalizeWorldForgeZoneKey(rawZoneId: string): string {
  return rawZoneId.trim().replace(/^wf:zone:/, '').replace(/^zone:/, '');
}

export function buildWorldForgeZoneNodeId(rawZoneId: string): string {
  return `wf:zone:${normalizeWorldForgeZoneKey(rawZoneId)}`;
}

export function buildWorldForgeDistrictNodeId(rawDistrictId: string): string {
  return `wf:district:${rawDistrictId.trim().replace(/^wf:district:/, '')}`;
}

export function buildWorldForgeLandmarkNodeId(rawLandmarkId: string): string {
  return `wf:landmark:${rawLandmarkId.trim().replace(/^wf:landmark:/, '')}`;
}

export function buildWorldForgeEntityNodeId(rawEntityId: string): string {
  const clean = rawEntityId.trim();
  return clean.startsWith('wf:') ? clean : `wf:entity:${clean.replace(/^npc:/, '')}`;
}

export function buildWorldForgeItemNodeId(rawItemId: string): string {
  const clean = rawItemId.trim().replace(/^wf:item:/, '').replace(/^prop:/, '');
  return `wf:item:${clean}`;
}

export function buildWorldForgeGateNodeId(rawGateId: string): string {
  return `wf:gate:${rawGateId.trim().replace(/^wf:gate:/, '')}`;
}

export function normalizeCanonRuleKey(rawRuleId: string): string {
  return rawRuleId.trim().replace(/^canon:/, '');
}

export function buildCanonRuleNodeId(rawRuleId: string): string {
  return `canon:${normalizeCanonRuleKey(rawRuleId)}`;
}

export function buildStateAnchorNodeId(stateKey: string): string {
  return `state:${stateKey.trim().replace(/^state:/, '')}`;
}

export function buildClaimAnchorNodeId(claimId: string): string {
  return `claim:${claimId.trim().replace(/^claim:/, '')}`;
}

export function buildConnectionEdgeId(domain: NexusDomain, connectionId: string): string {
  return `${nexusDomainPrefix(domain)}:conn:${connectionId.trim()}`;
}

export function buildAuthorNoteEdgeId(noteNodeId: string): string {
  return `edge-subnote-${noteNodeId}`;
}

export function buildVfxSubnodeEdgeId(vfxNodeId: string): string {
  return `edge-vfx-${vfxNodeId}`;
}

export function buildZoneAnchorEdgeId(frameNodeId: string, rawZoneId: string): string {
  return `edge-zone-${frameNodeId}-${normalizeWorldForgeZoneKey(rawZoneId)}`;
}

export function buildCanonRuleEdgeId(frameNodeId: string, rawRuleId: string): string {
  return `edge-canon-${frameNodeId}-${normalizeCanonRuleKey(rawRuleId)}`;
}
