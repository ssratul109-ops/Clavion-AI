export type IntelligenceMode = 'auto' | 'deep_think' | 'research' | 'expert' | 'creative' | 'study';

export type ThinkingEffortOption = 'auto' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

export type ResponseStyle = 'balanced' | 'concise' | 'explanatory' | 'formal' | 'direct';

export type SearchFocus = 'all' | 'academic' | 'code_docs' | 'news';

export type ClavionEngineId =
  | 'auto'
  | 'gemini-helium'
  | 'gemini-3.1-flash-lite'
  | 'gemini-3.5-flash-lite'
  | 'gemma-4-26b-a4b-it'
  | 'gemini-4-hydrogen'
  | 'gemini-3.8-flash'
  | 'gemini-3.7-flash'
  | 'gemini-3.6-flash'
  | 'gemini-3.5-flash'
  | 'gemma-4-31b-it';

export interface ProjectWorkspace {
  id: string;
  name: string;
  description: string;
  instructions: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type ToolPreset = 'auto' | 'search' | 'python' | 'maps';

export type ThemePreference = 'light' | 'dark' | 'system';

export type TextSizePreference = 'compact' | 'comfortable' | 'large';

export type MemoryCategory = 'preference' | 'fact' | 'project' | 'style';

export interface CitationItem {
  title: string;
  url: string;
  snippet?: string;
  source?: string;
  imageUrl?: string;
}

export interface PlaceCitationItem {
  title: string;
  url: string;
  snippets: string[];
}

export interface CodeExecutionBlock {
  language: string;
  code: string;
  outcome?: string;
  output?: string;
}

export interface ToolExecutionStep {
  name: string;
  summary: string;
}

export interface VoiceCatalogItem {
  id: string;
  display_name: string;
  description?: string;
  gender?: string;
  language_code?: string;
  accent?: string;
  persona?: string;
  pitch?: string;
}

export interface DecisionAuditResult {
  factuality: {
    score: number;
    normalized: number;
    confidence: number;
    label: string;
  };
  completeness: {
    score: number;
    normalized: number;
    confidence: number;
    label: string;
  };
  groundedness: {
    probability: number;
    confidence: number;
  };
}

export interface AttachmentMeta {
  name: string;
  mimeType: string;
  size: number;
  previewUrl?: string;
}

export interface AttachmentPayload extends AttachmentMeta {
  dataBase64?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface ChatMessageRecord {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  mode: IntelligenceMode;
  detectedIntent: string;
  reasoningSummary: string;
  citations: CitationItem[];
  attachments: AttachmentMeta[];
  createdAtMs: number;
  // Client/session-enriched runtime artifacts (not written to strict Firestore schema)
  codeExecutions?: CodeExecutionBlock[];
  places?: PlaceCitationItem[];
  toolSteps?: ToolExecutionStep[];
  docOps?: DocActivityOp[];
  modelUsed?: string;
}

export interface ConversationRecord {
  id: string;
  userId: string;
  title: string;
  mode: IntelligenceMode;
  pinned: boolean;
  messageCount: number;
  lastMessagePreview: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MemoryItemRecord {
  id: string;
  userId: string;
  content: string;
  category: MemoryCategory;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  theme: ThemePreference;
  defaultMode: IntelligenceMode;
  customInstructions: string;
  memoryEnabled: boolean;
}

export interface MemorySuggestion {
  content: string;
  category: MemoryCategory;
  autoSave?: boolean;
}

export interface RecentThreadContext {
  title: string;
  snippet: string;
  updatedAtMs?: number;
}

export interface DocActivityOp {
  id: string;
  action: 'create' | 'update' | 'add_tab';
  label: string;
  status: 'running' | 'done';
  durationMs?: number;
}

export interface ArtifactTabItem {
  id: string;
  title: string;
  content: string;
  kind?: ArtifactKind;
  language?: string;
}

export interface ArtifactPatchPayload {
  artifactId: string;
  mode: 'replace_placeholder' | 'replace_full' | 'append' | 'add_tab';
  targetMarker?: string;
  targetTabId?: string;
  targetTabTitle?: string;
  sectionLabel?: string;
  delta: string;
  opId?: string;
  opAction?: 'create' | 'update' | 'add_tab';
  opStatus?: 'running' | 'done';
  durationMs?: number;
}

export interface CanvasContextPayload {
  artifactId?: string;
  title: string;
  kind: ArtifactKind;
  language?: string;
  content: string;
  targetNote?: string;
  activeTabId?: string;
  activeTabTitle?: string;
  tabs?: ArtifactTabItem[];
}

export interface StreamEvent {
  type:
    | 'stage'
    | 'brief'
    | 'token'
    | 'citations'
    | 'places'
    | 'code_exec'
    | 'tool_call'
    | 'artifact_open'
    | 'artifact_patch'
    | 'artifact_close'
    | 'memory_suggestion'
    | 'memory_forget'
    | 'mode_state'
    | 'followups'
    | 'done'
    | 'error';
  stage?: string;
  intent?: string;
  resolvedMode?: IntelligenceMode;
  modelUsed?: string;
  text?: string;
  citations?: CitationItem[];
  places?: PlaceCitationItem[];
  codeExec?: CodeExecutionBlock;
  toolCall?: ToolExecutionStep;
  modeState?: {
    conversation_id?: string;
    global_visual_enabled: boolean;
    active_primary_mode: 'godmode' | 'normal';
    active_secondary_modes: string[];
    active_domain?: string;
    active_mode_color?: string;
    mode_persistence: 'conversation' | 'none';
    command_registry_version: string;
    last_successful_mode_change?: number;
    error?: string;
  };
  artifact?: {
    id: string;
    title: string;
    kind: ArtifactKind;
    language?: string;
    content?: string;
    activeTabId?: string;
    tabs?: ArtifactTabItem[];
  };
  artifactPatch?: ArtifactPatchPayload;
  memorySuggestion?: MemorySuggestion;
  forgetQuery?: string;
  followUps?: string[];
  error?: string;
}

export type ArtifactKind = 'html' | 'svg' | 'js' | 'csv' | 'json' | 'markdown' | 'code';

export interface ArtifactItem {
  id: string;
  title: string;
  kind: ArtifactKind;
  content: string;
  language?: string;
  tabs?: ArtifactTabItem[];
  activeTabId?: string;
  isStreaming?: boolean;
  activeSectionLabel?: string;
  docOps?: DocActivityOp[];
}

export interface YouTubeRecentVideo {
  title: string;
  videoId: string;
  url: string;
  publishedAt: string;
  views: number | null;
  descriptionExcerpt: string;
  isShort?: boolean;
}

export interface YouTubeViralTopic {
  id: string;
  title: string;
  subNiche: string;
  recommendedFormat: 'shorts' | 'long';
  viralScore: number;
  hookAngle: string;
  whyItWorks: string;
  searchKeywords: string[];
}

export interface YouTubeChannelProfile {
  channelId: string | null;
  channelTitle: string;
  channelUrl: string;
  handle?: string;
  description: string;
  avatarUrl?: string;
  coreNiche: string;
  subNiches: string[];
  detectedLanguage: string;
  audiencePersona: string;
  voiceAndHookSignature: string;
  winningPatterns: string[];
  growthBottlenecks: string[];
  dominantFormat: 'shorts' | 'long' | 'hybrid';
  recentVideos: YouTubeRecentVideo[];
  avgViewsRecentUploads: number | null;
  avgUploadIntervalDays: number | null;
  viralTopics: YouTubeViralTopic[];
  clonedAtMs: number;
}

export type YouTubePromptType = 'image' | 'video' | 'both';

export interface YouTubeProductionScene {
  sceneNumber: number;
  timecode: string;
  sectionLabel: string;
  voiceoverLine: string;
  deliveryAndSfxCue: string;
  onScreenText: string;
  imagePrompt?: string;
  videoPrompt?: string;
}

export interface YouTubeMetadataPackage {
  viralTitles: Array<{
    title: string;
    angle: string;
    ctrReason: string;
  }>;
  seoDescription: string;
  tags: string[];
  hashtags: string[];
  pinnedComment: string;
  chapters: Array<{
    timestamp: string;
    label: string;
  }>;
  thumbnailConcepts: Array<{
    conceptTitle: string;
    overlayText: string;
    composition: string;
    thumbnailImagePrompt: string;
  }>;
}

export interface YouTubeProductionPackage {
  topic: string;
  format: 'shorts' | 'long';
  promptType: YouTubePromptType;
  language: string;
  visualStyle: string;
  estimatedDuration: string;
  hookVariations: Array<{
    style: string;
    hookLine: string;
  }>;
  fullScriptMarkdown: string;
  cleanVoiceoverText: string;
  scenes: YouTubeProductionScene[];
  metadata: YouTubeMetadataPackage;
  generatedAtMs: number;
}

export interface YouTubeAssistantContext {
  channelTitle: string;
  channelUrl: string;
  coreNiche: string;
  subNiches: string[];
  detectedLanguage: string;
  audiencePersona: string;
  voiceAndHookSignature: string;
  winningPatterns: string[];
  growthBottlenecks: string[];
  topRecentTitles: string[];
}

export interface VideoEditingSceneItem {
  sceneNumber: number;
  timecode: string;
  assetType: 'image' | 'video' | 'text_overlay';
  assetName: string;
  scriptSnippet: string;
  voiceoverCue: string;
  selectedTransition: string;
  selectedEffect: string;
  colorGrade: string;
  motionInstruction: string;
}

export interface VideoEditingProject {
  projectTitle: string;
  totalEstimatedDuration: string;
  aspectRatio: string;
  styleVibe: string;
  audioDuckingNote: string;
  scenes: VideoEditingSceneItem[];
  appliedFreeEffects: string[];
  appliedTransitions: string[];
  exportFormats: string[];
  renderedMarkdownScript: string;
  generatedAtMs: number;
  hyperframesHtml?: string;
  hyperframesStats?: {
    sceneCount: number;
    durationSec: number;
    resolution: string;
    gradingPreset: string;
    vfxNodes: string[];
  };
}

export type ClavionCorePluginCategory =
  | 'search'
  | 'video'
  | 'youtube'
  | 'audio'
  | 'compute'
  | 'developer'
  | 'documents'
  | 'apex';

export type ClavionEcosystemPluginCategory =
  | 'popular'
  | 'new_noteworthy'
  | 'small_business'
  | 'real_estate'
  | 'productivity'
  | 'communication'
  | 'creativity'
  | 'developer_tools'
  | 'healthcare'
  | 'finance'
  | 'travel'
  | 'entertainment'
  | 'education'
  | 'sales'
  | 'marketing'
  | 'legal'
  | 'accounting'
  | 'business_ops'
  | 'data_analytics'
  | 'scientific_research'
  | 'security'
  | 'other';

export type ClavionPluginCategory = ClavionCorePluginCategory | ClavionEcosystemPluginCategory;

export interface ClavionPluginDefinition {
  id: string;
  name: string;
  category: ClavionPluginCategory;
  tagline: string;
  description: string;
  badge: string;
  directive: string;
  quickPrompt: string;
  targetTab?:
    | 'frontier'
    | 'plugins'
    | 'apex_core'
    | 'youtube'
    | 'video_editor'
    | 'tts'
    | 'deep_research'
    | 'visual_studio'
    | 'agents'
    | 'vision_ui'
    | 'structured'
    | 'decision'
    | 'podcast'
    | 'autopilot';
  recommendedTool?: ToolPreset;
  isDefaultEnabled: boolean;
  sourceGroup?: 'core' | 'ecosystem';
  directorySections?: ClavionEcosystemPluginCategory[];
  brandColor?: string;
  brandGlyph?: string;
}

export type FrontierToolProfile = 'fusion' | 'python' | 'maps' | 'none';
export type FrontierThinkingDepth = 'low' | 'medium' | 'high' | 'xhigh';

export interface FrontierStreamEvent {
  type:
    | 'interaction_id'
    | 'round'
    | 'thought_delta'
    | 'text_delta'
    | 'tool_call'
    | 'tool_result'
    | 'code_exec_call'
    | 'code_exec_result'
    | 'citations'
    | 'usage'
    | 'done'
    | 'error';
  interactionId?: string;
  round?: number;
  text?: string;
  name?: string;
  args?: Record<string, unknown>;
  summary?: string;
  code?: string;
  language?: string;
  outcome?: string;
  citations?: CitationItem[];
  usage?: {
    inputTokens: number;
    outputTokens: number;
    thoughtTokens: number;
    cachedTokens: number;
    totalTokens: number;
  };
  modelUsed?: string;
  error?: string;
}

export type ApexCircuitStatus = 'closed' | 'open' | 'half_open';

export interface ApexModelCircuitState {
  model: string;
  status: ApexCircuitStatus;
  consecutiveFailures: number;
  totalSuccesses: number;
  totalFailures: number;
  healCount: number;
  lastError?: string;
  lastSuccessMs?: number;
  cooldownUntilMs?: number;
}

export interface ApexMetaRule {
  id: string;
  lesson: string;
  category: 'reasoning' | 'formatting' | 'workflow' | 'safety' | 'personalization';
  confidence: number;
  appliedCount: number;
  createdAtMs: number;
}

export interface ApexSyntheticSample {
  id: string;
  instruction: string;
  input: string;
  expectedOutput: string;
  difficulty: 'standard' | 'hard' | 'adversarial';
  domain: string;
}

export interface ApexSafetyAuditReport {
  safe: boolean;
  riskLevel: 'none' | 'low' | 'medium' | 'high' | 'critical';
  flags: string[];
  piiDetected: string[];
  redactedText: string;
  policyVersion: string;
  evaluatedBy: 'deterministic+decisions' | 'deterministic';
  notes: string;
}

export interface ApexVectorSearchHit {
  content: string;
  category: MemoryCategory;
  similarity: number;
  method: 'gemini-embedding-2' | 'edge-trigram';
}

export interface ApexPredictionResult {
  nextIntents: Array<{
    title: string;
    prompt: string;
    reason: string;
    confidence: number;
  }>;
  recommendedTool: 'chat' | 'video_editor' | 'youtube' | 'tts' | 'deep_research';
}

export interface EdgeHardwareCapabilities {
  webGpuAvailable: boolean;
  wasmSupported: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  indexedDbAvailable: boolean;
  online: boolean;
  timezone: string;
  locale: string;
}

export type CouncilSeatRole = 'architect' | 'skeptic' | 'lateral';

export interface CouncilSeatOutput {
  role: CouncilSeatRole;
  title: string;
  modelUsed: string;
  stanceSummary: string;
  content: string;
  durationMs: number;
  failed?: boolean;
}

export interface CouncilConflictItem {
  topic: string;
  agreements: string;
  tensions: string;
  resolution: string;
}

export interface CouncilStreamEvent {
  type:
    | 'stage'
    | 'citations'
    | 'seat_ready'
    | 'synthesis_delta'
    | 'conflicts'
    | 'audit'
    | 'done'
    | 'error';
  stage?: string;
  citations?: CitationItem[];
  seat?: CouncilSeatOutput;
  text?: string;
  conflicts?: CouncilConflictItem[];
  audit?: DecisionAuditResult;
  canvasHtml?: string;
  modelUsed?: string;
  inputTokens?: number;
  outputTokens?: number;
  error?: string;
}

export interface FactoryBundleResult {
  title: string;
  language: string;
  aspectRatio: string;
  styleVibe: string;
  estimatedDuration: string;
  hooks: Array<{ angle: string; line: string }>;
  fullScriptMarkdown: string;
  cleanVoiceoverScript: string;
  srtSubtitles: string;
  seo: {
    titles: string[];
    description: string;
    tags: string[];
    thumbnailPrompt: string;
  };
  videoProject: VideoEditingProject;
  citations: CitationItem[];
  audioBase64?: string;
  audioMimeType?: string;
  audioModelUsed?: string;
  audit?: DecisionAuditResult;
  modelUsed: string;
}

export interface FactoryStreamEvent {
  type: 'stage' | 'citations' | 'blueprint' | 'media_ready' | 'audit' | 'done' | 'error';
  stage?: string;
  percent?: number;
  citations?: CitationItem[];
  bundle?: FactoryBundleResult;
  audit?: DecisionAuditResult;
  error?: string;
}


