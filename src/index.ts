// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

export { VERSION } from './version.js';

export type {
  DramaturgDomain,
  AutonomyLevel,
  MinimalSubgraphFrame,
  MinimalSubgraphConnection,
  AnnotatedSubgraphFrameInput,
  UpstreamEntryConditionInput,
  DownstreamStateConsumerInput,
  InspectedSubgraphInput,
  DramaturgPatchOperation,
  DramaturgPatchVariant,
  DramaturgPatchProposalEnvelope,
  EvidenceCitation,
  DramaturgFinding,
  DramaturgCritiqueOutput,
  DramaturgPitchVariantsOutput,
  DramaturgPunchUpOutput,
  MotifOccurrence,
  DramaturgMotifTrackOutput,
} from './contracts/boundary.js';

export {
  DRAMATURG_VOICE_SCHEMA,
  DramaturgPersonaProfileSchema,
} from './personas/schema.js';
export type { DramaturgPersonaProfile } from './personas/schema.js';

export {
  DRAMATURG_PERSONAS,
  DRAMATURG_PERSONA_IDS,
  normalizePersonaId,
  getPersonaProfile,
  listPersonasForDomain,
} from './personas/profiles.js';

export {
  stripInvisibleAndControls,
  foldConfusablesForDetection,
  hasHarshSlurLeak,
  hasNonLatinCodeSwitch,
  sanitizeForPromptInput,
  clampSingleLineC2,
  runSixStageSafetyGate,
} from './safety.js';

export { rankVariantsWithBws } from './bws.js';
export type { BwsVariantScore, BwsRankingResult } from './bws.js';

export {
  buildExistingEvidenceSet,
  sanitizeVariantOperationsAndCitations,
  sanitizeExistingCitations,
} from './evidence/sanitizePitch.js';
export type { ExistingEvidenceSet, SanitizedVariantResult } from './evidence/sanitizePitch.js';

export {
  CloudEndpointForbiddenError,
  assertLocalOnlyOllamaConfig,
  getOllamaHost,
  getOllamaModel,
  getProviderMode,
  tryLocalOllamaJson,
} from './ollama.js';

export {
  getDramaturgSession,
  resetDramaturgSession,
  updateDramaturgMode,
  resolveActivePersonas,
} from './session.js';
export type { DramaturgSessionState, UpdateDramaturgModeInput } from './session.js';

export {
  buildDefaultCanonBundle,
  evaluateCanonCheck4D,
} from './integrations/tasteEngine.js';
export type {
  CanonDimension4D,
  TasteCanonRule,
  TasteCanonBundle,
  TasteScores4D,
  CanonDriftViolation,
  DramaturgCanonCheckOutput,
} from './integrations/tasteEngine.js';

export {
  buildComedicVoiceDirectiveV2,
  generateDramaturgTableRead,
} from './integrations/voiceSoundboard.js';
export type {
  SoundboardEmotion,
  SoundboardHumorMood,
  SoundboardSfxTag,
  ComedicVoiceDirectiveV2,
  MusicalVoiceDirective,
  TableReadBeatCue,
  DramaturgTableReadOutput,
} from './integrations/voiceSoundboard.js';

export {
  critiqueSubgraph,
  pitchContrastiveVariants,
  punchUpFrameInspector,
  trackSubgraphMotifs,
} from './engine.js';

export {
  DRAMATURG_MCP_NAME,
  DRAMATURG_TOOL_NAMES,
  createSensorDramaturgServer,
} from './server.js';
export type { DramaturgToolName } from './server.js';
