import type {
  AnimationPreset,
  AnimationPresetCreate,
  AnimationPresetListResponse,
  AuthResponse,
  AuthenticatedUser,
  ChatMessage,
  ChatMessageCreateInput,
  ChatMessageListResponse,
  ChatSession,
  ChatSessionCreateInput,
  ChatSessionListResponse,
  ChatSessionUpdateInput,
  Graph,
  GraphCreateInput,
  GraphGenerationResponse,
  GraphListResponse,
  GraphUpdateInput,
  ModelInfo,
  ModelListResponse,
  Project,
  ProjectSnapshotCreate,
  ProjectUpdateInput,
  SessionEvent,
  SessionListResponse,
  AttachmentUploadResponse,
} from '../types/api'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000'

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

interface ApiFetchOptions extends RequestInit {
  token?: string
}

async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { token, headers, ...rest } = options

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers ?? {}),
    },
  })

  if (!response.ok) {
    const message = await response.text()
    throw new ApiError(message || 'Request failed', response.status)
  }

  const contentType = response.headers.get('content-type') ?? ''
  const hasJson = contentType.toLowerCase().includes('application/json')
  const contentLength = response.headers.get('content-length')

  if (response.status === 204 || (!hasJson && (!contentLength || contentLength === '0'))) {
    return null as T
  }

  if (!hasJson) {
    const text = await response.text()
    return (text ? (JSON.parse(text) as T) : (null as T))
  }

  return (await response.json()) as T
}

export async function signIn(body: { email: string; password: string }): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/sign-in', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function signUp(body: { email: string; password: string; metadata?: Record<string, unknown> | null }): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/sign-up', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function signOut(token: string): Promise<void> {
  await apiFetch<void>('/api/auth/sign-out', {
    method: 'POST',
    token,
  })
}

export async function fetchCurrentUser(token: string): Promise<AuthenticatedUser> {
  return apiFetch<AuthenticatedUser>('/api/auth/me', { token })
}

export async function fetchModels(token: string): Promise<ModelInfo[]> {
  const data = await apiFetch<ModelListResponse>('/api/models', { token })
  return data.items
}

export async function generateGraph(
  token: string,
  body: {
    model: string
    prompt: string
    temperature?: number
    chart_type?: string | null
    system_prompt?: string | null
    dataset_hints?: Record<string, unknown> | null
    history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
    stream_channel?: string | null
    client_request_id?: string | null
  },
): Promise<GraphGenerationResponse> {
  // Console log request being sent to backend
  if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
    console.group('🟡 Frontend Request to Backend')
    console.log('Model:', body.model)
    console.log('Prompt:', body.prompt)
    console.log('Chart Type (requested):', body.chart_type)
    console.log('Temperature:', body.temperature)
    console.log('Full Request Body:', JSON.parse(JSON.stringify(body)))
    console.groupEnd()
  }
  
  const response = await apiFetch<GraphGenerationResponse>('/api/models/generate', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  })
  
  // Console log response received from backend
  if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
    console.group('🟣 Backend HTTP Response')
    console.log('Response:', JSON.parse(JSON.stringify(response)))
    console.log('Chart Type (returned):', response.chart_type)
    console.log('Payload:', response.payload)
    if (response.payload) {
      console.log('Payload Data:', response.payload.data)
      console.log('Payload Layout:', response.payload.layout)
    }
    console.groupEnd()
  }
  
  return response
}

export async function clearSessionHints(token: string, channel: string): Promise<void> {
  await apiFetch<void>(`/api/models/session-hints/${encodeURIComponent(channel)}`,
    { method: 'DELETE', token })
}

export async function fetchGraphs(token: string): Promise<Graph[]> {
  const data = await apiFetch<GraphListResponse>('/api/graphs', { token })
  return data.items
}

export async function createGraph(token: string, body: GraphCreateInput): Promise<Graph> {
  return apiFetch<Graph>('/api/graphs', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  })
}

export async function updateGraph(token: string, graphId: string, body: GraphUpdateInput): Promise<Graph> {
  return apiFetch<Graph>(`/api/graphs/${graphId}`, {
    method: 'PUT',
    token,
    body: JSON.stringify(body),
  })
}

export async function deleteGraph(token: string, graphId: string): Promise<void> {
  await apiFetch<void>(`/api/graphs/${graphId}`, {
    method: 'DELETE',
    token,
  })
}

export async function fetchAnimationPresets(token: string): Promise<AnimationPreset[]> {
  const data = await apiFetch<AnimationPresetListResponse>('/api/animations/presets', { token })
  return data.items
}

export async function createAnimationPreset(token: string, body: AnimationPresetCreate): Promise<AnimationPreset> {
  return apiFetch<AnimationPreset>('/api/animations/presets', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  })
}

export async function deleteAnimationPreset(token: string, presetId: string): Promise<void> {
  await apiFetch<void>(`/api/animations/presets/${presetId}`, {
    method: 'DELETE',
    token,
  })
}

export async function fetchSessionHistory(token: string): Promise<SessionEvent[]> {
  const data = await apiFetch<SessionListResponse>('/api/sessions', { token })
  return data.items
}

export async function ensureProject(token: string): Promise<Project> {
  return apiFetch<Project>('/api/projects/current', { token })
}

export async function updateProject(token: string, projectId: string, body: ProjectUpdateInput): Promise<Project> {
  return apiFetch<Project>(`/api/projects/${projectId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(body),
  })
}

export async function createProjectSnapshot(token: string, projectId: string, body: ProjectSnapshotCreate): Promise<void> {
  await apiFetch<void>(`/api/projects/${projectId}/snapshots`, {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  })
}

export async function fetchChatSessions(token: string, projectId: string): Promise<ChatSession[]> {
  const data = await apiFetch<ChatSessionListResponse>(`/api/projects/${projectId}/sessions`, { token })
  return data.items
}

export async function createChatSession(token: string, projectId: string, body: ChatSessionCreateInput): Promise<ChatSession> {
  return apiFetch<ChatSession>(`/api/projects/${projectId}/sessions`, {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  })
}

export async function updateChatSession(token: string, sessionId: string, body: ChatSessionUpdateInput): Promise<ChatSession> {
  return apiFetch<ChatSession>(`/api/projects/sessions/${sessionId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(body),
  })
}

export async function fetchChatMessages(token: string, sessionId: string): Promise<ChatMessage[]> {
  const data = await apiFetch<ChatMessageListResponse>(`/api/projects/sessions/${sessionId}/messages`, { token })
  return data.items
}

export async function createChatMessage(token: string, sessionId: string, body: ChatMessageCreateInput): Promise<ChatMessage> {
  return apiFetch<ChatMessage>(`/api/projects/sessions/${sessionId}/messages`, {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  })
}

export async function uploadAttachment(token: string, file: File): Promise<AttachmentUploadResponse> {
  const form = new FormData()
  form.append('file', file)

  const response = await fetch(`${API_BASE_URL}/api/attachments/upload`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: form,
  })

  if (!response.ok) {
    const message = await response.text()
    throw new ApiError(message || 'Upload failed', response.status)
  }

  const data = (await response.json()) as AttachmentUploadResponse
  return data
}

// Upload attachment by URL (supports Google Sheets CSV export and direct CSV/XLSX URLs)
export async function uploadAttachmentFromUrl(token: string, url: string): Promise<AttachmentUploadResponse> {
  const response = await fetch(`${API_BASE_URL}/api/attachments/upload-url`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ url }),
  })

  if (!response.ok) {
    // Fallback: fetch URL in-browser and upload as a file
    try {
      const fileResponse = await fetch(url, { method: 'GET' })
      if (!fileResponse.ok) {
        const message = await fileResponse.text()
        throw new ApiError(message || 'Failed to fetch URL', fileResponse.status)
      }
      const blob = await fileResponse.blob()
      // Infer file name from URL
      const urlObj = new URL(url)
      const pathname = urlObj.pathname.split('/').filter(Boolean).pop() || 'download'
      const name = pathname.includes('.') ? pathname : (
        urlObj.hostname.includes('docs.google.com') ? 'google-sheets.csv' : 'attachment'
      )
      const file = new File([blob], name, { type: blob.type || 'application/octet-stream' })
      return uploadAttachment(token, file)
    } catch (err) {
      const message = await response.text()
      throw new ApiError(message || (err instanceof Error ? err.message : 'URL import failed'), response.status)
    }
  }

  const data = (await response.json()) as AttachmentUploadResponse
  return data
}

export { ApiError }
