import type { Config, Data, Layout } from 'plotly.js-basic-dist'

export interface AuthenticatedUser {
  id: string
  email?: string | null
  raw_app_metadata?: Record<string, unknown> | null
  raw_user_metadata?: Record<string, unknown> | null
}

export interface AuthTokens {
  access_token: string
  refresh_token?: string | null
  token_type: string
  expires_in?: number | null
}

export interface AuthResponse {
  tokens: AuthTokens
  user: AuthenticatedUser
}

export interface PlotlyFigure {
  data: Data[]
  layout?: Partial<Layout>
  frames?: Partial<Data>[]
  config?: Partial<Config>
}

export interface GraphGenerationResponse {
  model: string
  chart_type: string | null
  payload?: PlotlyFigure | null
  summary?: string | null
  raw_response?: Record<string, unknown>
  agent_stage?: 'clarifying' | 'graph_generated'
  follow_up_question?: string | null
  client_request_id?: string | null
}

export interface Graph {
  id: string
  user_id: string
  title: string
  description?: string | null
  chart_type: string
  model: string
  prompt: string
  payload: PlotlyFigure
  animation_config?: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

export interface GraphCreateInput {
  title: string
  description?: string | null
  chart_type: string
  model: string
  prompt: string
  payload: PlotlyFigure
  animation_config?: Record<string, unknown> | null
}

export type GraphUpdateInput = Partial<GraphCreateInput>

export interface GraphListResponse {
  items: Graph[]
}

export interface ModelInfo {
  id: string
  name?: string | null
  provider?: string | null
  description?: string | null
  context_length?: number | null
  pricing?: Record<string, unknown> | null
  modifiers?: string[] | null
  architecture?: Record<string, unknown> | null
}

export interface ModelListResponse {
  items: ModelInfo[]
}

export interface AnimationPreset {
  id: string
  name: string
  description: string
  category: string
  properties: Record<string, unknown>
}

export interface AnimationPresetCreate {
  id?: string
  name: string
  description: string
  category: string
  properties: Record<string, unknown>
}

export interface AnimationPresetListResponse {
  items: AnimationPreset[]
}

export interface SessionEvent {
  id: string
  user_id: string
  model?: string | null
  operation: string
  prompt?: string | null
  graph_id?: string | null
  metadata?: Record<string, unknown> | null
  created_at: string
}

export interface SessionListResponse {
  items: SessionEvent[]
}

export interface CanvasPosition {
  x: number
  y: number
}

export interface CanvasSize {
  width: number
  height: number
}

export interface CanvasTemplateNode {
  id: string
  title: string
  chartType?: string
  summary?: string | null
  model?: string | null
  prompt?: string | null
  position: CanvasPosition
  size?: CanvasSize
  metadata?: Record<string, unknown> | null
}

export interface ProjectCanvasState {
  positions?: Record<string, CanvasPosition>
  sizes?: Record<string, CanvasSize>
  templates?: CanvasTemplateNode[]
  draft?: Record<string, unknown> | null
  selectedGraphId?: string | null
  selectedModel?: string | null
  [key: string]: unknown
}

export interface Project {
  id: string
  user_id: string
  name: string
  description?: string | null
  cover_graph_id?: string | null
  canvas?: ProjectCanvasState | null
  metadata?: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

export interface ProjectUpdateInput {
  name?: string
  description?: string | null
  cover_graph_id?: string | null
  canvas?: ProjectCanvasState | null
  metadata?: Record<string, unknown> | null
}

export interface ProjectSnapshotCreate {
  event_type: string
  payload: Record<string, unknown>
}

export interface ChatSession {
  id: string
  project_id: string
  user_id: string
  title: string
  metadata?: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

export interface ChatSessionCreateInput {
  title: string
  metadata?: Record<string, unknown> | null
}

export interface ChatSessionUpdateInput {
  title?: string
  metadata?: Record<string, unknown> | null
}

export interface ChatSessionListResponse {
  items: ChatSession[]
}

export interface ChatMessage {
  id: string
  session_id: string
  user_id?: string | null
  role: 'user' | 'assistant' | 'system'
  content: string
  attachments?: Array<Record<string, unknown>> | null
  metadata?: Record<string, unknown> | null
  created_at: string
}

export interface ChatMessageCreateInput {
  role: 'user' | 'assistant' | 'system'
  content: string
  attachments?: Array<Record<string, unknown>> | null
  metadata?: Record<string, unknown> | null
}

export interface ChatMessageListResponse {
  items: ChatMessage[]
}

export interface AttachmentInfo {
  name: string
  content_type?: string | null
  size: number
  url: string
  metadata?: Record<string, unknown> | null
}

export interface AttachmentUploadResponse {
  attachment: AttachmentInfo
  dataset_hints?: Record<string, unknown> | null
}
