// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

export { VERSION } from './version.js';

export type {
  DramaturgDomain,
  DramaturgInferenceBackend,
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
  PreBwsVetoCode,
  VetoedVariantRecord,
  PairwiseJaccardRecord,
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

export {
  computeCanonicalVariantFeatureSet,
  jaccardSimilarityAndDistance,
  computePairwiseJaccardMatrix,
  scoreExplicitBwsTuples,
  rankVariantsWithBws,
  rankVariantsWithActiveBws,
} from './bws.js';
export type { BwsTupleVote, BwsVariantScore, BwsRankingResult } from './bws.js';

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
  PROVIDER_KINDS,
  EMBEDDER_KINDS,
  DEGRADED_REASONS,
  DEFAULT_OLLAMA_MODEL,
  DEFAULT_NEON_MODEL,
  DEFAULT_COLAB_MODEL,
  FALLBACK_MODERN_GEMINI_MODEL,
  isDeprecatedGeminiModel,
  getProvider,
  resolveModelConfig,
  getModel,
  getEmbedderKind,
  isCloudGenerationActive,
  isCloudEmbeddingActive,
} from './providers/config.js';
export type { ProviderKind, EmbedderKind, DegradedReason } from './providers/config.js';

export {
  isConfidentialCloudOverrideEnabled,
  scrubSubgraphForPersonas,
  containsEmailAddressLinear,
  containsSecretPrefixLinear,
  checkOutboundConfidentiality,
} from './providers/confidentiality.js';
export type { ConfidentialityVerdict, ConfidentialityCode } from './providers/confidentiality.js';
export {
  foldTextForConfidentialityLinear,
  inspectStructuredProvenanceLinear,
  matchFoldedConfidentialMarkers,
} from './providers/confidentialityNormalizer.js';
export type {
  FoldedTextResult,
  ProvenanceScanFindings,
} from './providers/confidentialityNormalizer.js';

export {
  DEFAULT_GEMINI_BASE_URL,
  GEMINI_API_REVISION,
  DEFAULT_DECISION_MODEL,
  GEMINI_EMBEDDING_2_MODEL,
  GEMINI_EMBEDDING_2_ID,
  THINKING_LEVELS,
  NEON_TOOL_BUDGETS,
  NeonBackendError,
  getGeminiApiKey,
  hasGeminiApiKey,
  getGeminiBaseUrl,
  isInsecureNeonConfig,
  getGeminiStore,
  getDecisionModel,
  isDecisionsApiEnabled,
  clampThinkingLevelForModel,
  resolveThinkingLevel,
  extractNeonOutputText,
  probeNeon,
  chatNeon,
  evaluateDecisionsNeon,
  embedBatchGemini2,
} from './providers/neon.js';
export type {
  ThinkingLevel,
  NeonToolBudgetKey,
  NeonToolBudget,
  NeonChatRequest,
  NeonChatResponse,
  DecisionQuestion,
  DecisionAnswer,
  DecisionsApiResponse,
} from './providers/neon.js';

export {
  DEFAULT_COLAB_SESSION,
  DEFAULT_DRAMATURG_COLAB_CHAIN,
  COLAB_GPUS,
  ColabBackendError,
  scrubColabSecrets,
  parseColabUsage,
  sessionExistsInList,
  getColabSessionName,
  getColabGpuChain,
  getColabGpu,
  getColabHighMem,
  getColabAutoStart,
  getColabStopOnExit,
  getColabMinBalance,
  getColabMaxRate,
  getColabCapCu,
  getColabWallMs,
  setColabExecutorForTest,
  resetColabStateForTest,
  chatColab,
  probeColab,
  getColabStatusSnapshot,
  shutdownColabIfOwned,
} from './providers/colab.js';
export type {
  ColabGpu,
  ColabUsageSnapshot,
  ColabExecResult,
  ColabExecutor,
  ColabChatRequest,
  ColabChatResponse,
  ColabStatusSnapshot,
} from './providers/colab.js';

export {
  resetProviderCircuitsForTest,
  runStructuredDramaturgPrompt,
  createConfiguredNexusEmbedder,
  inspectDramaturgProviderStatus,
} from './providers/router.js';
export type {
  InferenceBackendLabel,
  StructuredPromptOutcome,
} from './providers/router.js';

export {
  NEXUS_DOMAINS,
  NEXUS_EDGE_PREDICATES,
  NEXUS_VISIBILITY_TIERS,
  CONFIDENTIAL_TAG_KEYS,
} from './nexus/contracts.js';
export type {
  NexusDomain,
  NexusEdgePredicate,
  NexusVisibilityTier,
  NexusStateFact,
  NexusArtifactDigest,
  ConfidentialTagKey,
  NexusSourceTag,
  NexusNodeInput,
  NexusEdgeInput,
  NexusReceipt,
  NexusContradictionKind,
  NexusContradiction,
  PersonaNexusOverlay,
  NexusQueryHit,
  NexusQueryResult,
  NexusIngestResult,
} from './nexus/contracts.js';

export {
  RRF_DEFAULT_K,
  RRF_EPSILON,
  compareUtf8Bytewise,
  computeSymmetricRrfScore,
  roundRrfScore12,
  compareRrfCandidates,
  sortJsonKeysRecursive,
  canonicalizeSortedJson,
  sha256Hex,
  computeArtifactMerkleRoot,
} from './nexus/rrf.js';
export type { ArtifactDigestEntry } from './nexus/rrf.js';

export { decomposeWorkspaceArtifacts } from './nexus/workspaceIngest.js';
export type { WorkspaceDecompositionResult } from './nexus/workspaceIngest.js';

export {
  NEXUS_DIR_NAME,
  NEXUS_DB_FILENAME,
  MAX_SANDBOX_PAYLOAD_BYTES,
  WorkspaceSandboxError,
  WorkspaceSandbox,
} from './nexus/sandbox.js';
export type { SandboxErrorCode, WorkspaceSandboxOptions } from './nexus/sandbox.js';

export {
  PERSONA_NEXUS_OVERLAYS,
  getPersonaNexusOverlay,
} from './nexus/overlays.js';

export {
  NEXUS_VECTOR_DIM,
  normalizeVector768,
  cosineDotNormalized768,
  buildSafeFts5MatchQuery,
  extractNexusGraphFromSubgraph,
  evaluateGraphContradictions,
  ingestIntoNexus,
  queryNexus,
} from './nexus/store.js';
export type { NexusVectorEmbedder } from './nexus/store.js';

export {
  getDramaturgSession,
  resetDramaturgSession,
  updateDramaturgMode,
  resolveActivePersonas,
} from './session.js';
export type { DramaturgSessionState, UpdateDramaturgModeInput } from './session.js';

export {
  buildDefaultCanonBundle,
  extractRuleProhibitedTerms,
  extractMustNotTaboos,
  validateRawCandidatePreBws,
  applyPatchOperationsToShadowSubgraph,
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
  SENSOR_HUMOR_RESERVED_VOICES,
  SENSOR_HUMOR_RESERVED_PIPER_VOICES,
  DRAMATURG_SPARE_VOICES,
  ENSEMBLE_VOICE_POOL,
  MAX_BATCH_CHARS_SAFE,
  MAX_BATCH_CUES_SAFE,
  MAX_BATCH_EMOTION_SPANS_SAFE,
  MAX_BATCH_SSML_NODES_SAFE,
  MAX_BATCH_SFX_SAFE,
  MAX_BATCH_BREAK_MS_SAFE,
  normalizeKokoroVoiceId,
  normalizeSoundboardEmotion,
  assertSafeSoundboardSidecarUrl,
  validateSsmlLiteLinear,
  partitionCuesIntoShipBatches,
  buildComedicVoiceDirectiveV2,
  generateDramaturgTableRead,
} from './integrations/voiceSoundboard.js';
export type {
  SoundboardEmotion,
  LegacySoundboardEmotion,
  SoundboardHumorMood,
  SoundboardSfxTag,
  ComedicVoiceDirectiveV2,
  MusicalVoiceDirective,
  TableReadBeatCue,
  TableReadBatch,
  ShotTimingBudgetInput,
  TableReadPacingOverrun,
  OtioRationalTime,
  OtioTimeRange,
  OtioClip,
  OtioFiller,
  OtioTrackItem,
  OtioTrack,
  OtioTimeline,
  DramaturgTableReadOutput,
} from './integrations/voiceSoundboard.js';

export {
  COMPASS_MODES,
  COMPASS_EMBEDDERS,
  COMPASS_CLIENTS,
  COMPASS_RUNNERS,
  DRAMATURG_COMPASS_PROVIDERS,
  STUDIO_SERVER_IDS,
  DRAMATURG_COMPASS_KEYWORDS,
  DRAMATURG_COMPASS_BACKEND,
  COMPASS_HELP_TEXT,
  CompassOptionError,
  buildDramaturgCompassConfig,
  buildDramaturgCompassClientConfig,
  runCompassCliArgs,
} from './compass.js';
export type {
  CompassMode,
  CompassEmbedder,
  CompassClient,
  CompassRunner,
  DramaturgCompassProvider,
  StudioServerId,
  CompassStdioBackend,
  CompassGatewayConfig,
  BuildDramaturgCompassConfigOptions,
  BuildDramaturgCompassClientOptions,
} from './compass.js';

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
export type {
  DramaturgToolName,
  CreateSensorDramaturgServerOptions,
} from './server.js';

export {
  CLI_HELP_TEXT,
  parseCliStartupArgs,
  runCli,
} from './cli.js';
export type { ParsedServerCliResult } from './cli.js';
