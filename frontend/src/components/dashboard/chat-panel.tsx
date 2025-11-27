'use client'

import {
  ChangeEvent,
  FormEvent,
  useMemo,
  useRef,
  useState,
  useEffect,
  useCallback,
  type CSSProperties,
  type HTMLAttributes,
} from 'react'
import dynamic from 'next/dynamic'
import { Check, ChevronDown, Clock, Download, Film, ImageDown, Loader2, Paperclip, Plus, Search, SendHorizontal, Sparkles, X, Link } from 'lucide-react'
import clsx from 'clsx'
import ReactMarkdown, { type Components as MarkdownComponents } from 'react-markdown'
  import remarkGfm from 'remark-gfm'
  import rehypeSanitize from 'rehype-sanitize'
  import {
    createChatMessage,
    createChatSession,
    fetchChatMessages,
    fetchChatSessions,
    updateChatSession,
    uploadAttachment,
    clearSessionHints,
  } from '../../lib/api'
  import type { ChatMessage, ChatSession, GraphGenerationResponse, AttachmentInfo } from '../../types/api'
  import { captureChartAnimation } from '../../lib/chart-export'

type Role = 'user' | 'assistant'

interface PlotlyFigure {
  data: any[]
  layout?: any
}

  interface Message {
    id: string
    role: Role
    content: string
    createdAt: number
    figure?: PlotlyFigure | null
    response?: any | null
    promptSnapshot?: string | null
    attachments?: AttachmentInfo[] | null
    persisted?: boolean
  }

// Lightweight inline component to import attachments from a public URL.
function AttachFromUrlButton({ disabled, onImport }: { disabled?: boolean; onImport: (url: string) => Promise<void> | void }) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleConfirm = async () => {
    const value = url.trim()
    if (!value) return
    // Transform Google Sheets URLs to CSV export
    const transformed = (() => {
      try {
        const u = new URL(value)
        if (u.hostname.includes('docs.google.com') && u.pathname.includes('/spreadsheets/d/')) {
          const parts = u.pathname.split('/').filter(Boolean)
          const idIndex = parts.indexOf('d') + 1
          const sheetId = parts[idIndex] ?? ''
          const gid = u.searchParams.get('gid') ?? undefined
          const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`)
          exportUrl.searchParams.set('format', 'csv')
          if (gid) exportUrl.searchParams.set('gid', gid)
          return exportUrl.toString()
        }
        // Google Drive file direct download (public files)
        if (u.hostname.includes('drive.google.com') && u.pathname.includes('/file/d/')) {
          const parts = u.pathname.split('/').filter(Boolean)
          const idIndex = parts.indexOf('d') + 1
          const fileId = parts[idIndex] ?? ''
          const dl = new URL('https://drive.google.com/uc')
          dl.searchParams.set('export', 'download')
          dl.searchParams.set('id', fileId)
          return dl.toString()
        }
        return value
      } catch {
        return value
      }
    })()

    setBusy(true)
    setError(null)
    try {
      await onImport(transformed)
      setOpen(false)
      setUrl('')
    } catch (e: any) {
      setError(e?.message || 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={clsx(
          'inline-flex items-center gap-2 rounded-xl border panel-border panel-bg px-3 py-2 text-xs font-medium text-app transition-all hover:border-indigo-500/50',
          disabled && 'opacity-50 cursor-not-allowed',
        )}
      >
        <Link className="h-3.5 w-3.5" />
        <span>Attach URL</span>
      </button>
      {open && (
        <div className="absolute z-10 mt-2 w-[300px] rounded-xl border panel-border panel-bg p-2 shadow">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-app opacity-60 mb-1">Public CSV/XLSX or Google Sheet link</label>
          <input
            type="url"
            value={url}
            placeholder="https://docs.google.com/spreadsheets/d/..."
            onChange={(e) => setUrl(e.target.value)}
            className="w-full rounded-lg border panel-border bg-transparent px-2 py-1 text-xs text-app focus:border-indigo-500/60 focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border panel-border px-2 py-1 text-[10px] text-app"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !url.trim()}
              onClick={handleConfirm}
              className="rounded-lg bg-indigo-600 px-2 py-1 text-[10px] text-white disabled:opacity-50"
            >
              {busy ? 'Importing…' : 'Import'}
            </button>
          </div>
          {error && (
            <div className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-2 py-1 text-[10px] text-red-200">{error}</div>
          )}
          <p className="mt-2 text-[10px] text-app opacity-60">
            Allowed: .csv or .xlsx. Google Sheets links are auto-converted to CSV.
          </p>
        </div>
      )}
    </div>
  )
}

  export interface ChatSendValues {
    prompt: string
    temperature: number
    history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
    dataset_hints?: Record<string, unknown> | null
  }

export type SizePreset = 'auto' | '16:9' | '9:16' | '3:4' | '4:3' | '1:1' | 'custom'

export const SIZE_PRESETS: Array<{ value: SizePreset; label: string; ratio?: [number, number] }> = [
  { value: 'auto', label: 'Auto Fit' },
  { value: '16:9', label: '16 : 9', ratio: [16, 9] },
  { value: '9:16', label: '9 : 16', ratio: [9, 16] },
  { value: '3:4', label: '3 : 4', ratio: [3, 4] },
  { value: '4:3', label: '4 : 3', ratio: [4, 3] },
  { value: '1:1', label: '1 : 1', ratio: [1, 1] },
  { value: 'custom', label: 'Custom' },
]

export type ChartControlState = {
  height: number
  sizePreset: SizePreset
  customHeight: number
  customWidth: number
  titleText: string
  titleColor: string
  axisLabelColor: string
  axisTitleColor: string
  xAxisTitle: string
  yAxisTitle: string
  backgroundColor: string
}

export type PlotControlsDataSummary =
  | {
      kind: 'bar'
      orientation: 'horizontal' | 'vertical'
      points: Array<{ index: number; label: string; value: number }>
    }
  | {
      kind: 'pie'
      slices: Array<{ index: number; label: string; value: number }>
    }
  | {
      kind: 'heatmap'
      xLabels: string[]
      yLabels: string[]
      values: number[][]
    }
  | { kind: 'unsupported' }

export interface PlotControlsPayload {
  messageId: string
  controls: ChartControlState
  meta: {
    displayWidth: string
    displayHeight: string
  }
  animation?: {
    hasAnimation: boolean
    label: string | null
  }
  actions: {
    updateControls: (next: Partial<ChartControlState>) => void
    setPreset: (preset: SizePreset) => void
    resetControls: () => void
    closePanel: () => void
    exportPNG?: () => void
    exportSVG?: () => void
    exportJSON?: () => void
    exportGIF?: () => void
    exportMP4?: () => void
    applyAnimation?: (styleText: string | null, keyframes?: string | null, label?: string) => void
    updatePointValue?: (index: number, value: number) => void
    updatePointLabel?: (index: number, label: string) => void
    updateHeatmapCell?: (xIndex: number, yIndex: number, value: number) => void
    updateXAxisLabel?: (index: number, label: string) => void
    updateYAxisLabel?: (index: number, label: string) => void
  }
  dataSummary: PlotControlsDataSummary
}

interface ChatPanelProps {
  models: any[]
  selectedModel: string | null
  onSelectModel: (modelId: string) => void
  onSend: (
    values: ChatSendValues & { model: string; stream_channel?: string | null; client_request_id?: string | null },
  ) => Promise<GraphGenerationResponse>
  history: any[]
  historyLoading?: boolean
  onRefreshHistory?: () => void
  loading?: boolean
  onApply?: (response: any, ctx: { prompt: string; temperature: number }) => void
  onPlotControlsChange?: (payload: PlotControlsPayload | null) => void
  authToken?: string | null
  projectId?: string | null
}

// Lazy load the Highcharts component
const MiniHighchartsPlot = dynamic(() => import('./highcharts-plot'), { ssr: false })

const createDefaultChartControls = (): ChartControlState => ({
  height: 400,
  sizePreset: 'auto',
  customHeight: 400,
  customWidth: 720,
  titleText: '',
  // Theme-aware defaults: use CSS variables so light theme renders black text
  titleColor: 'var(--app-text)',
  axisLabelColor: 'var(--app-text)',
  axisTitleColor: 'var(--app-text)',
  xAxisTitle: '',
  yAxisTitle: '',
  // Chart background should match panel background in light theme
  backgroundColor: 'var(--panel-bg)',
})

export const ChatPanel = ({ 
  models, 
  selectedModel, 
  onSelectModel, 
  onSend, 
  history, 
  historyLoading, 
  onRefreshHistory, 
  loading, 
  onApply,
  onPlotControlsChange,
  authToken,
  projectId,
}: ChatPanelProps) => {
  const [input, setInput] = useState('')
  const [temperature, setTemperature] = useState(0.2)
  const [busy, setBusy] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const modelDropdownRef = useRef<HTMLDivElement | null>(null)

  interface SessionMeta {
    id: string
    name: string
    createdAt: number
    updatedAt: number
  }

  const [sessions, setSessions] = useState<SessionMeta[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [sessionMessages, setSessionMessages] = useState<Record<string, Message[]>>({})
  const [showHistoryPanel, setShowHistoryPanel] = useState(false)
  const [pendingAttachment, setPendingAttachment] = useState<string | null>(null)
  const [pendingAttachmentInfo, setPendingAttachmentInfo] = useState<AttachmentInfo | null>(null)
  const [pendingDatasetHints, setPendingDatasetHints] = useState<Record<string, unknown> | null>(null)
  const [chartControls, setChartControls] = useState<Record<string, ChartControlState>>({})
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null)
  const plotContainerRefs = useRef<Map<string, HTMLDivElement | null>>(new Map())
  const plotObservers = useRef<Map<string, ResizeObserver>>(new Map())
  const [plotWidths, setPlotWidths] = useState<Record<string, number>>({})
  const chartRefs = useRef<Map<string, any>>(new Map())
  const [previewAnimations, setPreviewAnimations] = useState<
    Record<string, { styleText: string; keyframes?: string | null; label?: string } | null>
  >({})
  type DownloadState = {
    status: 'recording' | 'error'
    format?: 'png' | 'svg' | 'gif' | 'mp4'
    progress?: number
    error?: string
  }
  const [downloadStates, setDownloadStates] = useState<Record<string, DownloadState>>({})
  const [modelMenuOpen, setModelMenuOpen] = useState(false)
  const [modelQuery, setModelQuery] = useState('')
  const defaultControls = useMemo(() => createDefaultChartControls(), [])
  const markdownRemarkPlugins = useMemo(() => [remarkGfm], [])
  const markdownRehypePlugins = useMemo(() => [rehypeSanitize], [])
  type MarkdownCodeProps = HTMLAttributes<HTMLElement> & { inline?: boolean }
  const markdownComponents = useMemo<MarkdownComponents>(
    () => ({
      p({ node: _node, className, children, ...props }) {
        return (
          <p
            {...props}
            className={clsx(
              'mb-2 last:mb-0 whitespace-pre-wrap text-xs leading-relaxed text-app',
              className,
            )}
          >
            {children}
          </p>
        )
      },
      ul({ node: _node, className, children, ...props }) {
        return (
          <ul
            {...props}
            className={clsx(
              'mb-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-app',
              className,
            )}
          >
            {children}
          </ul>
        )
      },
      ol({ node: _node, className, children, ...props }) {
        return (
          <ol
            {...props}
            className={clsx(
              'mb-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-app',
              className,
            )}
          >
            {children}
          </ol>
        )
      },
      a({ node: _node, className, children, ...props }) {
        return (
          <a
            {...props}
            className={clsx(
              'font-semibold text-indigo-300 underline-offset-2 hover:text-indigo-200 hover:underline',
              className,
            )}
          >
            {children}
          </a>
        )
      },
      code(componentProps) {
        const { inline = false, className, children, ...props } = componentProps as MarkdownCodeProps
        if (inline) {
          return (
            <code
              {...props}
              className={clsx(
                'rounded bg-slate-800/60 px-1 py-0.5 font-mono text-[11px] text-indigo-200',
                className,
              )}
            >
              {children}
            </code>
          )
        }
        return (
          <code
            {...props}
            className={clsx(
              'block font-mono text-[11px] leading-relaxed text-indigo-100',
              className,
            )}
          >
            {children}
          </code>
        )
      },
      pre({ node: _node, className, children, ...props }) {
        return (
          <pre
            {...props}
            className={clsx(
              'mb-2 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 p-3',
              className,
            )}
          >
            {children}
          </pre>
        )
      },
      blockquote({ node: _node, className, children, ...props }) {
        return (
          <blockquote
            {...props}
            className={clsx(
              'mb-2 border-l-2 border-indigo-500/60 pl-3 text-xs italic leading-relaxed text-app',
              className,
            )}
          >
            {children}
          </blockquote>
        )
      },
      strong({ node: _node, className, children, ...props }) {
        return (
          <strong
            {...props}
            className={clsx('font-semibold text-app', className)}
          >
            {children}
          </strong>
        )
      },
      em({ node: _node, className, children, ...props }) {
        return (
          <em
            {...props}
            className={clsx('italic text-app', className)}
          >
            {children}
          </em>
        )
      },
    }),
    [],
  )
  const updateDownloadState = useCallback((messageId: string, next: Partial<DownloadState> | null) => {
    setDownloadStates((prev) => {
      if (next === null) {
        if (!prev[messageId]) return prev
        const { [messageId]: _removed, ...rest } = prev
        return rest
      }
      const previous = prev[messageId]
      const hasFormat = Object.prototype.hasOwnProperty.call(next, 'format')
      const hasProgress = Object.prototype.hasOwnProperty.call(next, 'progress')
      const hasError = Object.prototype.hasOwnProperty.call(next, 'error')
      const merged: DownloadState = {
        status: next.status ?? previous?.status ?? 'recording',
        format: hasFormat ? next.format : previous?.format,
        progress: hasProgress ? next.progress : previous?.progress,
        error: hasError
          ? next.error
          : next.status === 'recording' || (!next.status && previous?.status === 'recording')
          ? undefined
          : previous?.error,
      }
      return {
        ...prev,
        [messageId]: merged,
      }
    })
  }, [])
  const clearDownloadState = useCallback((messageId: string) => updateDownloadState(messageId, null), [updateDownloadState])
  const lastControlsSignatureRef = useRef<string | null>(null)
  const activeRequestStreamsRef = useRef<Map<string, WebSocket>>(new Map())
  const pendingRequestsRef = useRef<Map<string, { sessionId: string; prompt: string }>>(new Map())
  const resolvedRequestsRef = useRef<Set<string>>(new Set())
  const pendingAssistantMessagesRef = useRef<Map<string, { sessionId: string; messageId: string }>>(new Map())
  const [streamStatus, setStreamStatus] = useState<string | null>(null)
  const apiBaseUrl = useMemo(() => (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000').replace(/\/$/, ''), [])
  const [sessionsInitialized, setSessionsInitialized] = useState(false)
  const lastHydratedProjectRef = useRef<string | null>(null)

  const normalizeSession = useCallback(
    (session: ChatSession): SessionMeta => {
      const created = session.created_at ? Date.parse(session.created_at) : Date.now()
      const updated = session.updated_at ? Date.parse(session.updated_at) : created
      return {
        id: session.id,
        name: session.title || 'Untitled Session',
        createdAt: Number.isNaN(created) ? Date.now() : created,
        updatedAt: Number.isNaN(updated) ? Date.now() : updated,
      }
    },
    [],
  )

  const normalizeMessage = useCallback((message: ChatMessage): Message => {
    const created = message.created_at ? Date.parse(message.created_at) : Date.now()
    const parseJson = (val: unknown): unknown => {
      if (val == null) return null
      if (typeof val === 'string') {
        try {
          return JSON.parse(val)
        } catch {
          return val
        }
      }
      return val
    }
    const rawMeta = parseJson(message.metadata) as Record<string, unknown> | null
    const rawAtt = parseJson(message.attachments)
    const figure = rawMeta && Object.prototype.hasOwnProperty.call(rawMeta, 'figure') ? (rawMeta.figure as any) : null
    const response = rawMeta && Object.prototype.hasOwnProperty.call(rawMeta, 'response') ? (rawMeta.response as any) : null
    const promptSnapshotRaw = rawMeta && Object.prototype.hasOwnProperty.call(rawMeta, 'promptSnapshot') ? (rawMeta.promptSnapshot as any) : null
    const attachments = Array.isArray(rawAtt) ? (rawAtt as AttachmentInfo[]) : null
    const role: Role = message.role === 'user' ? 'user' : 'assistant'
    return {
      id: message.id,
      role,
      content: message.content,
      createdAt: Number.isNaN(created) ? Date.now() : created,
      figure: figure != null ? (figure as PlotlyFigure | null) ?? undefined : undefined,
      response: (response as GraphGenerationResponse | null) ?? undefined,
      promptSnapshot: typeof promptSnapshotRaw === 'string' ? promptSnapshotRaw : null,
      attachments,
      persisted: true,
    }
  }, [])

  const activeMessages = activeSessionId ? sessionMessages[activeSessionId] ?? [] : []
  const filteredModels = useMemo(() => {
    if (!modelQuery.trim()) return models
    const lowered = modelQuery.trim().toLowerCase()
    return models.filter((model) => {
      const name = (model.name ?? '').toLowerCase()
      const provider = (model.provider ?? '').toLowerCase()
      const id = model.id.toLowerCase()
      return name.includes(lowered) || provider.includes(lowered) || id.includes(lowered)
    })
  }, [modelQuery, models])
  const activeModel = useMemo(
    () => filteredModels.find((model) => model.id === selectedModel) ?? models.find((model) => model.id === selectedModel) ?? null,
    [filteredModels, models, selectedModel],
  )
  const canSend = useMemo(
    () => !!input.trim() && !!selectedModel && !busy && !!activeSessionId && !!authToken,
    [activeSessionId, authToken, busy, input, selectedModel],
  )

  useEffect(() => {
    if (!modelMenuOpen) return
    const handleClick = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (target && modelDropdownRef.current && !modelDropdownRef.current.contains(target)) {
        setModelMenuOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModelMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [modelMenuOpen])

  useEffect(() => {
    setModelMenuOpen(false)
  }, [selectedModel, loading])

  useEffect(() => {
    if (!filteredModels.length) {
      setModelMenuOpen(false)
    }
  }, [filteredModels.length])

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    
    textarea.style.height = 'auto'
    const newHeight = Math.min(textarea.scrollHeight, 200) // max 200px
    textarea.style.height = `${newHeight}px`
  }, [input])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [activeMessages])

  useEffect(() => {
    setStreamStatus(null)
  }, [activeSessionId])

  useEffect(() => {
    if (!authToken || !projectId) {
      setSessions([])
      setSessionMessages({})
      setActiveSessionId(null)
      setSessionsInitialized(false)
      lastHydratedProjectRef.current = null
      return
    }

    if (sessionsInitialized && lastHydratedProjectRef.current === projectId) {
      return
    }

    let cancelled = false
    const hydrate = async () => {
      try {
        let remoteSessions = await fetchChatSessions(authToken, projectId)
        if (cancelled) return
        if (!remoteSessions.length) {
          const created = await createChatSession(authToken, projectId, {
            title: 'New Session',
            metadata: null,
          })
          remoteSessions = [created]
        }
        if (cancelled) return
        const metas = remoteSessions.map(normalizeSession)
        const sortedMetas = [...metas].sort((a, b) => b.updatedAt - a.updatedAt)
        const messageEntries = await Promise.all(
          remoteSessions.map(async (session) => {
            try {
              const messages = await fetchChatMessages(authToken, session.id)
              return [session.id, messages.map(normalizeMessage)] as const
            } catch (error) {
              console.error('Failed to load messages for session', session.id, error)
              return [session.id, []] as const
            }
          }),
        )
        if (cancelled) return
        const messageMap = messageEntries.reduce<Record<string, Message[]>>((acc, [id, msgs]) => {
          acc[id] = [...msgs]
          return acc
        }, {})
        setSessions(sortedMetas)
        setSessionMessages(messageMap)
        setActiveSessionId((current) => current && messageMap[current] ? current : sortedMetas[0]?.id ?? null)
        setSessionsInitialized(true)
        lastHydratedProjectRef.current = projectId
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to hydrate chat sessions', error)
        }
      } finally {
      }
    }

    void hydrate()

    return () => {
      cancelled = true
    }
  }, [
    authToken,
    projectId,
    normalizeSession,
    normalizeMessage,
    sessionsInitialized,
  ])

  const persistSessionRename = useCallback(
    async (sessionId: string, title: string) => {
      if (!authToken) return
      try {
        await updateChatSession(authToken, sessionId, { title })
      } catch (error) {
        console.error('Failed to rename chat session', error)
      }
    },
    [authToken],
  )

  const updateSessionMeta = (sessionId: string | null, role: Role, content: string) => {
    if (!sessionId) return
    const createTitle = () => {
      if (role !== 'user') return undefined
      const firstMeaningfulLine = content
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.length > 0)
      if (!firstMeaningfulLine) return undefined
      const snippet = firstMeaningfulLine.slice(0, 48)
      return firstMeaningfulLine.length > 48 ? `${snippet}…` : snippet
    }

    const nextTitle = createTitle()
    const timestamp = Date.now()

    setSessions((prev) => {
      const mapped = prev.map((session) => {
        if (session.id !== sessionId) return session
        const shouldRename = role === 'user' && (session.name === 'New Session' || session.name === 'Untitled Session')
        if (shouldRename && nextTitle) {
          void persistSessionRename(sessionId, nextTitle)
        }
        return {
          ...session,
          name: shouldRename && nextTitle ? nextTitle : session.name,
          updatedAt: timestamp,
        }
      })
      return [...mapped].sort((a, b) => b.updatedAt - a.updatedAt)
    })
  }

  const appendMessageToSession = useCallback((sessionId: string | null, message: Message) => {
    if (!sessionId) return
    setSessionMessages((prev) => ({
      ...prev,
      [sessionId]: [...(prev[sessionId] ?? []), message],
    }))
  }, [])

  const persistChatMessage = useCallback(
    async (sessionId: string | null, localMessageId: string, message: Message, role: Role) => {
      if (!sessionId || !authToken || message.persisted) return
      try {
        const created = await createChatMessage(authToken, sessionId, {
          role,
          content: message.content,
          attachments: message.attachments
            ? (message.attachments as unknown as Record<string, unknown>[])
            : null,
          metadata: {
            figure: message.figure ?? null,
            response: message.response ?? null,
            promptSnapshot: message.promptSnapshot ?? null,
          },
        })
        setSessionMessages((prev) => {
          const session = prev[sessionId] ?? []
          const createdAt = created.created_at ? Date.parse(created.created_at) : message.createdAt
          const next = session.map((msg) =>
            msg.id === localMessageId
              ? {
                  ...msg,
                  id: created.id,
                  createdAt: Number.isNaN(createdAt) ? message.createdAt : createdAt,
                  persisted: true,
                }
              : msg,
          )
          return { ...prev, [sessionId]: next }
        })
      } catch (error) {
        console.error('Failed to persist chat message', error)
      }
    },
    [authToken],
  )
  const deriveFilenameForMessage = useCallback(
    (messageId: string): string => {
      const session = activeSessionId ? sessionMessages[activeSessionId] ?? [] : []
      const target = session.find((msg) => msg.id === messageId)
      const candidateSource =
        target?.promptSnapshot ??
        target?.content
          ?.split('\n')
          .map((line) => line.trim())
          .find((line) => line.length > 0) ??
        'graph-studio-export'
      const base = candidateSource.slice(0, 80).toLowerCase()
      const sanitized = base.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
      return sanitized || 'graph-studio-export'
    },
    [activeSessionId, sessionMessages],
  )
  const handleStaticDownload = useCallback(
    (messageId: string, format: 'png' | 'svg') => {
      const chart = chartRefs.current.get(messageId)
      if (!chart || typeof chart.exportChartLocal !== 'function') {
        updateDownloadState(messageId, {
          status: 'error',
          format,
          error: 'Chart not ready for export.',
        })
        return
      }
      try {
        const filename = deriveFilenameForMessage(messageId)
        chart.exportChartLocal({
          type: format === 'png' ? 'image/png' : 'image/svg+xml',
          filename,
        })
        clearDownloadState(messageId)
      } catch (error) {
        updateDownloadState(messageId, {
          status: 'error',
          format,
          error: error instanceof Error ? error.message : 'Failed to export image.',
        })
      }
    },
    [clearDownloadState, deriveFilenameForMessage, updateDownloadState],
  )
  const triggerBlobDownload = useCallback((blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }, [])
  const handleAnimatedDownload = useCallback(
    async (messageId: string, format: 'gif' | 'mp4') => {
      const animation = previewAnimations[messageId]
      const chart = chartRefs.current.get(messageId)
      if (!animation || !chart) {
        updateDownloadState(messageId, {
          status: 'error',
          format,
          error: 'Animation needs to be applied before exporting.',
        })
        return
      }
      updateDownloadState(messageId, { status: 'recording', format, progress: 0 })
      try {
        const msg = activeSessionId ? (sessionMessages[activeSessionId] || []).find((mm) => mm.id === messageId) : undefined
        const chartType = String(msg?.response?.chart_type ?? msg?.figure?.data?.[0]?.type ?? '')
        const isPie = chartType.toLowerCase().includes('pie')
        const { blob, mimeType } = await captureChartAnimation(chart, animation.styleText, format, {
          cssClassToken: `gs-anim-${messageId}`,
          keyframesText: animation.keyframes,
          progressCallback: (progress) => {
            updateDownloadState(messageId, { status: 'recording', format, progress })
          },
          fps: isPie ? 16 : 24,
          staggerPointMs: isPie ? 48 : 80,
          staggerSeriesMs: isPie ? 140 : 180,
        })
        const filename = deriveFilenameForMessage(messageId)
        const extension = format === 'gif' ? 'gif' : mimeType.includes('mp4') ? 'mp4' : 'mp4'
        triggerBlobDownload(blob, `${filename}.${extension}`)
        clearDownloadState(messageId)
      } catch (error) {
        updateDownloadState(messageId, {
          status: 'error',
          format,
          progress: undefined,
          error:
            error instanceof Error
              ? error.message
              : format === 'mp4'
              ? 'Video export failed.'
              : 'GIF export failed.',
        })
      }
    },
    [activeSessionId, clearDownloadState, deriveFilenameForMessage, previewAnimations, sessionMessages, triggerBlobDownload, updateDownloadState],
  )

  const push = (role: Role, content: string, sessionIdOverride?: string): Message | null => {
    const sessionId = sessionIdOverride ?? activeSessionId
    if (!sessionId) return null
    const message: Message = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role,
      content,
      createdAt: Date.now(),
      attachments: pendingAttachmentInfo ? [pendingAttachmentInfo] : null,
    }
    appendMessageToSession(sessionId, message)
    updateSessionMeta(sessionId, role, content)
    return message
  }

  const appendAssistantResponse = useCallback(
    (sessionId: string, res: GraphGenerationResponse, promptSnapshot?: string) => {
      const agentStage = res.agent_stage ?? 'graph_generated'
      const isClarifying = agentStage === 'clarifying'
      const followUp = res.follow_up_question ?? res.summary ?? 'Could you clarify what you need in the chart?'
      const figure = isClarifying ? null : res.payload ?? null
      const summary = isClarifying ? followUp : res.summary ?? 'Generated a visualization draft.'
      const descriptor = res.chart_type ? ` (${res.chart_type})` : ''
      const content = isClarifying ? followUp : `Model: ${res.model}${descriptor}\n\n${summary}`
      
      // Console log backend response for debugging
      if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
        console.group('🔵 Backend Graph Generation Response')
        console.log('Model:', res.model)
        console.log('Chart Type:', res.chart_type)
        console.log('Agent Stage:', agentStage)
        console.log('Summary:', summary)
        console.log('Full Response:', JSON.parse(JSON.stringify(res)))
        if (figure) {
          console.log('Payload Data:', figure.data)
          console.log('Payload Layout:', figure.layout)
        }
        console.groupEnd()
      }
      const message: Message = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'assistant',
        content,
        createdAt: Date.now(),
        figure: figure ?? undefined,
        response: res,
        promptSnapshot: promptSnapshot ?? null,
        persisted: true, // Backend handles persistence, mark as persisted to prevent frontend save
      }
      appendMessageToSession(sessionId, message)
      updateSessionMeta(sessionId, 'assistant', isClarifying ? followUp : content)
      // Backend now handles persistence, so we don't call persistChatMessage here
    },
    [appendMessageToSession, updateSessionMeta],
  )

  const updateMessageContent = useCallback((sessionId: string, messageId: string, content: string) => {
    setSessionMessages((prev) => {
      const session = prev[sessionId] ?? []
      const next = session.map((msg) => (msg.id === messageId ? { ...msg, content } : msg))
      return { ...prev, [sessionId]: next }
    })
  }, [])

  const applyAssistantResponseToMessage = useCallback(
    (sessionId: string, messageId: string, res: GraphGenerationResponse, promptSnapshot?: string) => {
      let finalMessage: Message | null = null
      setSessionMessages((prev) => {
        const session = prev[sessionId] ?? []
        const agentStage = res.agent_stage ?? 'graph_generated'
        const isClarifying = agentStage === 'clarifying'
        const followUp = res.follow_up_question ?? res.summary ?? 'Could you clarify what you need in the chart?'
        const figure = isClarifying ? null : res.payload ?? null
        const summary = isClarifying ? followUp : res.summary ?? 'Generated a visualization draft.'
        const descriptor = res.chart_type ? ` (${res.chart_type})` : ''
        const content = isClarifying ? followUp : `Model: ${res.model}${descriptor}\n\n${summary}`
        const next = session.map((msg) =>
          msg.id === messageId
            ? {
                ...msg,
                content,
                figure: figure ?? undefined,
                response: res,
                promptSnapshot: promptSnapshot ?? msg.promptSnapshot ?? null,
                persisted: true, // Backend handles persistence, mark as persisted to prevent frontend save
              }
            : msg,
        )
        finalMessage = next.find((msg) => msg.id === messageId) ?? null
        return { ...prev, [sessionId]: next }
      })
      const agentStage = res.agent_stage ?? 'graph_generated'
      const isClarifying = agentStage === 'clarifying'
      const followUp = res.follow_up_question ?? res.summary ?? ''
      const descriptor = res.chart_type ? ` (${res.chart_type})` : ''
      const content = isClarifying ? followUp : `Model: ${res.model}${descriptor}\n\n${res.summary ?? ''}`
      updateSessionMeta(sessionId, 'assistant', content)
      // Backend now handles persistence, so we don't call persistChatMessage here
    },
    [updateSessionMeta],
  )

  const stopStreamForRequest = useCallback((requestId: string) => {
    const ws = activeRequestStreamsRef.current.get(requestId)
    if (!ws) return
    try {
      ws.close()
    } catch {
      // ignore
    }
    activeRequestStreamsRef.current.delete(requestId)
  }, [])

  const startStreamForRequest = useCallback(
    (requestId: string, sessionId: string) => {
      if (!authToken) return
      const wsBase = apiBaseUrl.replace(/^http/, 'ws')
      const url = `${wsBase}/ws/stream?channel=${encodeURIComponent(sessionId)}&token=${encodeURIComponent(authToken)}`
      const ws = new WebSocket(url)
      activeRequestStreamsRef.current.set(requestId, ws)
      ws.onopen = () => {
        setStreamStatus('Generating response...')
        const ph = pendingAssistantMessagesRef.current.get(requestId)
        if (ph) updateMessageContent(ph.sessionId, ph.messageId, 'Generating response...')
      }
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string)
          if (data.type === 'status') {
            if (data.payload?.message) {
              setStreamStatus(data.payload.message)
              const ph = pendingAssistantMessagesRef.current.get(requestId)
              if (ph) updateMessageContent(ph.sessionId, ph.messageId, data.payload.message)
            }
            return
          }
          if (data.type === 'response' && data.payload?.response) {
            const response = data.payload.response as GraphGenerationResponse
            
            // Console log websocket response for debugging
            if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
              console.group('🟢 WebSocket Response Received')
              console.log('Response:', JSON.parse(JSON.stringify(response)))
              console.log('Chart Type:', response.chart_type)
              console.log('Payload:', response.payload)
              if (response.payload) {
                console.log('Payload Data:', response.payload.data)
                console.log('Payload Layout:', response.payload.layout)
              }
              console.groupEnd()
            }
            
            const responseId = response.client_request_id ?? null
            const resolvedRequestId = responseId ?? requestId
            if (resolvedRequestsRef.current.has(resolvedRequestId)) return
            if (responseId && responseId !== requestId) {
              // Response for another request; let its own stream handle it
              return
            }
            const pending = pendingRequestsRef.current.get(requestId)
            const promptSnapshot = pending?.prompt
            const ph = pendingAssistantMessagesRef.current.get(resolvedRequestId)
            if (ph) {
              applyAssistantResponseToMessage(ph.sessionId, ph.messageId, response, promptSnapshot)
              pendingAssistantMessagesRef.current.delete(resolvedRequestId)
            } else {
              appendAssistantResponse(sessionId, response, promptSnapshot)
            }
            resolvedRequestsRef.current.add(resolvedRequestId)
            pendingRequestsRef.current.delete(requestId)
            setStreamStatus(null)
            stopStreamForRequest(requestId)
          }
        } catch {
          // ignore malformed stream payloads
        }
      }
      ws.onerror = () => {
        setStreamStatus('Stream connection lost')
        const ph = pendingAssistantMessagesRef.current.get(requestId)
        if (ph) updateMessageContent(ph.sessionId, ph.messageId, 'Stream connection lost')
      }
      ws.onclose = () => {
        activeRequestStreamsRef.current.delete(requestId)
      }
    },
    [apiBaseUrl, appendAssistantResponse, applyAssistantResponseToMessage, authToken, stopStreamForRequest, updateMessageContent],
  )

  const computeHeightForPreset = useCallback(
    (preset: SizePreset, width: number, fallback: number, customHeight: number): number => {
      const safeFallback = Math.max(240, fallback || 400)
      if (!width || width < 120) return safeFallback
      const presetDef = SIZE_PRESETS.find((item) => item.value === preset)
      if (!presetDef) return safeFallback
      if (presetDef.value === 'auto') {
        const autoHeight = Math.round(width * (9 / 16))
        return Math.max(240, autoHeight)
      }
      if (presetDef.value === 'custom') return customHeight || fallback
      const ratio = presetDef.ratio ?? [16, 9]
      const [rx, ry] = ratio
      if (rx <= 0 || ry <= 0) return safeFallback
      return Math.max(240, Math.round((width * ry) / rx))
    },
    [],
  )

  const mergeChartControls = useCallback(
    (messageId: string, next: Partial<ChartControlState>) => {
      setChartControls((prev) => {
        const existing = prev[messageId] ?? createDefaultChartControls()
        const updated: ChartControlState = {
          ...existing,
          ...next,
        }
        if (typeof next.customHeight === 'number' && updated.sizePreset === 'custom') {
          updated.height = Math.max(240, Math.round(next.customHeight))
        }
        if (typeof next.height === 'number') {
          updated.height = Math.max(240, Math.round(next.height))
        }
        return {
          ...prev,
          [messageId]: updated,
        }
      })
    },
    [],
  )

  const resetChartControls = (messageId: string) => {
    setChartControls((prev) => {
      if (!prev[messageId]) return prev
      const next = { ...prev }
      delete next[messageId]
      return next
    })
  }

  const updateMessageFigure = useCallback(
    (messageId: string, updater: (figure: PlotlyFigure) => PlotlyFigure | void) => {
      const sessionId = activeSessionId
      if (!sessionId) return
      setSessionMessages((prev) => {
        const session = prev[sessionId] ?? []
        let changed = false
        const nextSession = session.map((msg: Message) => {
          if (msg.id !== messageId || !msg.figure) return msg
          const cloned: PlotlyFigure = JSON.parse(JSON.stringify(msg.figure))
          const result = updater(cloned)
          const nextFigure = (result ?? cloned) as PlotlyFigure
          changed = true
          return {
            ...msg,
            figure: nextFigure,
          }
        })
        if (!changed) return prev
        return {
          ...prev,
          [sessionId]: nextSession,
        }
      })
    },
    [activeSessionId],
  )

  const handleSizePresetChange = useCallback(
    (messageId: string, preset: SizePreset) => {
      setChartControls((prev) => {
        const existing = prev[messageId] ?? createDefaultChartControls()
        const width = plotWidths[messageId] ?? existing.customWidth ?? 720
        const fallbackHeight = existing.sizePreset === 'custom' ? existing.customHeight : existing.height
        const nextHeight =
          preset === 'custom'
            ? existing.customHeight || fallbackHeight
            : computeHeightForPreset(preset, width, fallbackHeight, existing.customHeight)

        const updated: ChartControlState = {
          ...existing,
          sizePreset: preset,
          height: Math.max(240, Math.round(nextHeight)),
        }

        return {
          ...prev,
          [messageId]: updated,
        }
      })
    },
    [computeHeightForPreset, plotWidths],
  )

  const emitPlotControls = useCallback(() => {
    if (!onPlotControlsChange) return
    if (!selectedPlotId) {
      if (lastControlsSignatureRef.current !== null) {
        lastControlsSignatureRef.current = null
        onPlotControlsChange(null)
      }
      return
    }
    const controls = chartControls[selectedPlotId] ?? defaultControls
    if (!controls) {
      if (lastControlsSignatureRef.current !== null) {
        lastControlsSignatureRef.current = null
        onPlotControlsChange(null)
      }
      return
    }
    const width = plotWidths[selectedPlotId]
    const displayWidth = width ? `${width}px` : 'Auto'
    const displayHeight = `${Math.max(240, controls.height ?? defaultControls.height)}px`

    const session = activeSessionId ? sessionMessages[activeSessionId] ?? [] : []
    const activeMessage = session.find((msg) => msg.id === selectedPlotId) ?? null
    const figure = activeMessage?.figure ?? null

    let dataSummary: PlotControlsDataSummary = { kind: 'unsupported' }
    const baseActions: PlotControlsPayload['actions'] = {
      updateControls: (next: Partial<ChartControlState>) => mergeChartControls(selectedPlotId, next),
      setPreset: (preset: SizePreset) => handleSizePresetChange(selectedPlotId, preset),
      resetControls: () => resetChartControls(selectedPlotId),
    closePanel: () => setSelectedPlotId(null),
    exportPNG: () => handleStaticDownload(selectedPlotId, 'png'),
    exportSVG: () => handleStaticDownload(selectedPlotId, 'svg'),
    exportGIF: () => handleAnimatedDownload(selectedPlotId, 'gif'),
    exportMP4: () => handleAnimatedDownload(selectedPlotId, 'mp4'),
      exportJSON: () => {
        const fig = activeMessage?.figure
        if (!fig) return
        try {
          const filename = (session.find((msg) => msg.id === selectedPlotId)?.content || 'graph-studio-export')
            .replace(/[^a-z0-9]+/gi, '-')
            .toLowerCase()
          const blob = new Blob([JSON.stringify(fig, null, 2)], { type: 'application/json' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = `${filename}.json`
          document.body.appendChild(a)
          a.click()
          document.body.removeChild(a)
          URL.revokeObjectURL(url)
        } catch {
          // ignore
        }
      },
    applyAnimation: (styleText: string | null, keyframes?: string | null, label?: string) => {
        setPreviewAnimations((prev) => ({
          ...prev,
        [selectedPlotId]: styleText ? { styleText, keyframes, label } : null,
        }))
      },
    }

    if (figure && Array.isArray(figure.data) && figure.data.length) {
      const trace: any = figure.data[0]
      if (trace?.type === 'bar') {
        const isHorizontal = trace.orientation === 'h'
        const labelsRaw = isHorizontal ? trace.y ?? [] : trace.x ?? []
        const valuesRaw = isHorizontal ? trace.x ?? [] : trace.y ?? []
        const points = labelsRaw.map((label: any, index: number) => ({
          index,
          label: String(label ?? `Item ${index + 1}`),
          value: Number(valuesRaw[index] ?? 0),
        }))
        dataSummary = {
          kind: 'bar',
          orientation: isHorizontal ? 'horizontal' : 'vertical',
          points,
        }
        baseActions.updatePointValue = (index: number, value: number) => {
          updateMessageFigure(selectedPlotId, (nextFigure) => {
            const nextTrace: any = Array.isArray(nextFigure.data) ? nextFigure.data[0] : null
            if (!nextTrace) return nextFigure
            if (isHorizontal) {
              const arr = Array.isArray(nextTrace.x) ? [...nextTrace.x] : []
              arr[index] = Number.isFinite(value) ? value : 0
              nextTrace.x = arr
            } else {
              const arr = Array.isArray(nextTrace.y) ? [...nextTrace.y] : []
              arr[index] = Number.isFinite(value) ? value : 0
              nextTrace.y = arr
            }
            return nextFigure
          })
        }
        baseActions.updatePointLabel = (index: number, label: string) => {
          updateMessageFigure(selectedPlotId, (nextFigure) => {
            const nextTrace: any = Array.isArray(nextFigure.data) ? nextFigure.data[0] : null
            if (!nextTrace) return nextFigure
            if (isHorizontal) {
              const arr = Array.isArray(nextTrace.y) ? [...nextTrace.y] : []
              arr[index] = label
              nextTrace.y = arr
            } else {
              const arr = Array.isArray(nextTrace.x) ? [...nextTrace.x] : []
              arr[index] = label
              nextTrace.x = arr
            }
            return nextFigure
          })
        }
      } else if (trace?.type === 'pie') {
        const labelsRaw = trace.labels ?? trace.x ?? []
        const valuesRaw = trace.values ?? trace.y ?? []
        const slices = labelsRaw.map((label: any, index: number) => ({
          index,
          label: String(label ?? `Slice ${index + 1}`),
          value: Number(valuesRaw[index] ?? 0),
        }))
        dataSummary = {
          kind: 'pie',
          slices,
        }
        baseActions.updatePointValue = (index: number, value: number) => {
          updateMessageFigure(selectedPlotId, (nextFigure) => {
            const nextTrace: any = Array.isArray(nextFigure.data) ? nextFigure.data[0] : null
            if (!nextTrace) return nextFigure
            const arr = Array.isArray(nextTrace.values) ? [...nextTrace.values] : []
            arr[index] = Number.isFinite(value) ? value : 0
            nextTrace.values = arr
            return nextFigure
          })
        }
        baseActions.updatePointLabel = (index: number, label: string) => {
          updateMessageFigure(selectedPlotId, (nextFigure) => {
            const nextTrace: any = Array.isArray(nextFigure.data) ? nextFigure.data[0] : null
            if (!nextTrace) return nextFigure
            const arr = Array.isArray(nextTrace.labels) ? [...nextTrace.labels] : []
            arr[index] = label
            nextTrace.labels = arr
            return nextFigure
          })
        }
      } else if (trace?.type === 'heatmap') {
        const xLabels = Array.isArray(trace.x) ? trace.x.map((v: any) => String(v ?? '')) : []
        const yLabels = Array.isArray(trace.y) ? trace.y.map((v: any) => String(v ?? '')) : []
        const valuesMatrix: number[][] = Array.isArray(trace.z)
          ? trace.z.map((row: any[]) => row.map((v) => Number(v ?? 0)))
          : []
        dataSummary = {
          kind: 'heatmap',
          xLabels,
          yLabels,
          values: valuesMatrix,
        }
        baseActions.updateHeatmapCell = (xIndex: number, yIndex: number, value: number) => {
          updateMessageFigure(selectedPlotId, (nextFigure) => {
            const nextTrace: any = Array.isArray(nextFigure.data) ? nextFigure.data[0] : null
            if (!nextTrace) return nextFigure
            const z: number[][] = Array.isArray(nextTrace.z)
              ? nextTrace.z.map((row: any[]) => row.map((v) => Number(v ?? 0)))
              : []
            if (!z[yIndex]) return nextFigure
            z[yIndex][xIndex] = Number.isFinite(value) ? value : 0
            nextTrace.z = z
            return nextFigure
          })
        }
        baseActions.updateXAxisLabel = (index: number, label: string) => {
          updateMessageFigure(selectedPlotId, (nextFigure) => {
            const nextTrace: any = Array.isArray(nextFigure.data) ? nextFigure.data[0] : null
            if (!nextTrace) return nextFigure
            const arr = Array.isArray(nextTrace.x) ? [...nextTrace.x] : []
            arr[index] = label
            nextTrace.x = arr
            return nextFigure
          })
        }
        baseActions.updateYAxisLabel = (index: number, label: string) => {
          updateMessageFigure(selectedPlotId, (nextFigure) => {
            const nextTrace: any = Array.isArray(nextFigure.data) ? nextFigure.data[0] : null
            if (!nextTrace) return nextFigure
            const arr = Array.isArray(nextTrace.y) ? [...nextTrace.y] : []
            arr[index] = label
            nextTrace.y = arr
            return nextFigure
          })
        }
      }
    }

    const animationPreview = selectedPlotId ? previewAnimations[selectedPlotId] ?? null : null
    const signaturePayload = {
      messageId: selectedPlotId,
      controls,
      meta: { displayWidth, displayHeight },
      dataSummary,
      animation: animationPreview
        ? {
            hasAnimation: true,
            label: animationPreview.label ?? null,
          }
        : {
            hasAnimation: false,
            label: null,
          },
    }
    const signature = JSON.stringify(signaturePayload)
    if (signature === lastControlsSignatureRef.current) return
    lastControlsSignatureRef.current = signature
    onPlotControlsChange({
      ...signaturePayload,
      actions: baseActions,
    })
  }, [
    activeSessionId,
    chartControls,
    defaultControls,
    handleSizePresetChange,
    mergeChartControls,
    onPlotControlsChange,
    plotWidths,
    previewAnimations,
    resetChartControls,
    selectedPlotId,
    sessionMessages,
    updateMessageFigure,
  ])

  const handleSubmit = async () => {
    if (!canSend || !selectedModel) return
    const sessionId = activeSessionId
    if (!sessionId) return
    const prompt = input.trim()
    setInput('')
    const userMessage = push('user', prompt, sessionId)
    if (userMessage) {
      void persistChatMessage(sessionId, userMessage.id, userMessage, 'user')
    }
    // Keep the currently attached dataset hints persistent across requests
    // until the user explicitly removes them via the "X" control.
    const datasetHints = pendingDatasetHints ?? null
    // Frontend visibility: log dataset hints included in the outgoing request
    const dh: any = datasetHints
    const dhKeys = dh ? Object.keys(dh) : []
    // Prefer full row_count when available; fall back to sample preview length
    const rowsCount = (typeof dh?.row_count === 'number')
      ? dh.row_count
      : (Array.isArray(dh?.sample_rows)
        ? dh.sample_rows.length
        : (Array.isArray(dh?.rows) ? dh.rows.length : null))
    const colsCount = Array.isArray(dh?.columns)
      ? dh.columns.length
      : (dh?.schema && typeof dh.schema === 'object' ? Object.keys(dh.schema).length : (typeof dh?.column_count === 'number' ? dh.column_count : null))
    console.info('[ChatPanel] Sending request', {
      hasAttachment: !!pendingAttachmentInfo,
      attachmentName: pendingAttachmentInfo?.name ?? null,
      attachmentUrl: pendingAttachmentInfo?.url ?? null,
      dataset_hints_keys: dhKeys,
      dataset_rows: rowsCount,
      dataset_cols: colsCount,
      columns: Array.isArray(dh?.columns) ? dh.columns : (dh?.schema && typeof dh.schema === 'object' ? Object.keys(dh.schema) : []),
      sample_preview: Array.isArray(dh?.sample_rows) ? dh.sample_rows.slice(0, 3) : [],
    })
    const requestId = `${sessionId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
    pendingRequestsRef.current.set(requestId, { sessionId, prompt })
    // create a temporary assistant bubble that will be updated as the stream progresses
    const placeholderId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const placeholder: Message = {
      id: placeholderId,
      role: 'assistant',
      content: 'Generating response...',
      createdAt: Date.now(),
      figure: null,
      response: null,
      promptSnapshot: prompt ?? null,
    }
    appendMessageToSession(sessionId, placeholder)
    pendingAssistantMessagesRef.current.set(requestId, { sessionId, messageId: placeholderId })
    startStreamForRequest(requestId, sessionId)
    setBusy(true)
    try {
      const historyPayload = (sessionMessages[sessionId] ?? []).map((m) => ({ role: m.role, content: m.content }))
      const res = await onSend({
        prompt,
        temperature,
        model: selectedModel,
        history: historyPayload,
        dataset_hints: datasetHints,
        stream_channel: sessionId,
        client_request_id: requestId,
      })
      const resolvedId = res.client_request_id ?? requestId
      if (resolvedRequestsRef.current.has(resolvedId)) {
        // Streamed response already handled
        resolvedRequestsRef.current.add(resolvedId)
      } else {
        resolvedRequestsRef.current.add(resolvedId)
        const ph = pendingAssistantMessagesRef.current.get(resolvedId)
        if (ph && ph.sessionId === sessionId) {
          applyAssistantResponseToMessage(ph.sessionId, ph.messageId, res, prompt)
          pendingAssistantMessagesRef.current.delete(resolvedId)
        } else {
          appendAssistantResponse(sessionId, res, prompt)
        }
      }
      updateSessionMeta(sessionId, 'user', prompt)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate response'
      const ph = pendingAssistantMessagesRef.current.get(requestId)
      if (ph) {
        let finalMessage: Message | null = null
        setSessionMessages((prev) => {
          const session = prev[ph.sessionId] ?? []
          const next = session.map((message: Message) => {
            if (message.id !== ph.messageId) return message
            const updated: Message = {
              ...message,
              content: `Error: ${msg}`,
              figure: undefined,
              response: null,
              promptSnapshot: message.promptSnapshot ?? prompt ?? null,
            }
            finalMessage = updated
            return updated
          })
          return { ...prev, [ph.sessionId]: next }
        })
        pendingAssistantMessagesRef.current.delete(requestId)
        if (finalMessage) {
          void persistChatMessage(ph.sessionId, ph.messageId, finalMessage, 'assistant')
        }
      } else {
        const assistantMessage = push('assistant', `Error: ${msg}`, sessionId)
        if (assistantMessage) {
          void persistChatMessage(sessionId, assistantMessage.id, assistantMessage, 'assistant')
        }
      }
    } finally {
      pendingRequestsRef.current.delete(requestId)
      stopStreamForRequest(requestId)
      pendingAssistantMessagesRef.current.delete(requestId)
      setBusy(false)
    }
  }

  useEffect(() => {
    setSelectedPlotId(null)
  }, [activeSessionId])

  useEffect(() => {
    emitPlotControls()
  }, [emitPlotControls])

  useEffect(() => {
    setChartControls((prev) => {
      let changed = false
      const next = { ...prev }
      activeMessages.forEach((msg) => {
        if (msg.figure && !next[msg.id]) {
          next[msg.id] = createDefaultChartControls()
          changed = true
        }
      })
      return changed ? next : prev
    })
  }, [activeMessages])

  useEffect(() => {
    setChartControls((prev) => {
      let changed = false
      const next = { ...prev }
      Object.entries(plotWidths).forEach(([messageId, width]) => {
        const controls = next[messageId]
        if (!controls) return
        if (controls.sizePreset === 'custom') return
        const fallback = controls.height
        const nextHeight = computeHeightForPreset(controls.sizePreset, width, fallback, controls.customHeight)
        if (Math.abs(nextHeight - controls.height) >= 2) {
          next[messageId] = { ...controls, height: Math.max(240, nextHeight) }
          changed = true
        }
      })
      return changed ? next : prev
    })
  }, [plotWidths, computeHeightForPreset])

  const handleCreateSession = useCallback(async () => {
    if (!authToken || !projectId) return
    try {
      const created = await createChatSession(authToken, projectId, {
        title: 'New Session',
        metadata: null,
      })
      const meta = normalizeSession(created)
      setSessions((prev) => {
        const merged = [meta, ...prev.filter((session) => session.id !== meta.id)]
        return merged.sort((a, b) => b.updatedAt - a.updatedAt)
      })
      setSessionMessages((prev) => ({ ...prev, [meta.id]: [] }))
      setActiveSessionId(meta.id)
      setInput('')
      setPendingAttachment(null)
      setPendingAttachmentInfo(null)
      setPendingDatasetHints(null)
      setSessionsInitialized(true)
    } catch (error) {
      console.error('Failed to create chat session', error)
    }
  }, [authToken, normalizeSession, projectId])

  const handleAttachmentClick = () => {
    setAttachMenuOpen((prev) => !prev)
  }

  const handleAttachmentChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      // Enforce .csv only on client side
      const nameLower = file.name.toLowerCase()
      const typeLower = (file.type || '').toLowerCase()
      const isCsv = nameLower.endsWith('.csv') || ['text/csv', 'application/csv', 'text/tab-separated-values'].includes(typeLower)
      if (!isCsv) {
        setPendingAttachment(file.name)
        setPendingAttachmentInfo(null)
        setPendingDatasetHints(null)
        console.warn('Only .csv files are allowed')
        return
      }
      if (!authToken) {
        setPendingAttachment(file.name)
        setPendingAttachmentInfo(null)
        setPendingDatasetHints(null)
        return
      }
      const res = await uploadAttachment(authToken, file)
      setPendingAttachment(res.attachment.name)
      setPendingAttachmentInfo(res.attachment)
      setPendingDatasetHints(res.dataset_hints ?? null)
      // Log dataset hints parsed on upload for visibility
      const dh: any = res?.dataset_hints ?? null
      const dhKeys = dh ? Object.keys(dh) : []
      const rowsCount = (typeof dh?.row_count === 'number')
        ? dh.row_count
        : (Array.isArray(dh?.sample_rows)
          ? dh.sample_rows.length
          : (Array.isArray(dh?.rows) ? dh.rows.length : null))
      const colsCount = Array.isArray(dh?.columns)
        ? dh.columns.length
        : (dh?.schema && typeof dh.schema === 'object' ? Object.keys(dh.schema).length : (typeof dh?.column_count === 'number' ? dh.column_count : null))
      console.info('[ChatPanel] Attachment uploaded', {
        name: res?.attachment?.name,
        url: res?.attachment?.url,
        keys: dhKeys,
        rows: rowsCount,
        cols: colsCount,
        columns: Array.isArray(dh?.columns) ? dh.columns : (dh?.schema && typeof dh.schema === 'object' ? Object.keys(dh.schema) : []),
        sample_preview: Array.isArray(dh?.sample_rows) ? dh.sample_rows.slice(0, 3) : [],
      })
    } catch (error) {
      console.error('Attachment upload failed', error)
      setPendingAttachment(file.name)
      setPendingAttachmentInfo(null)
      setPendingDatasetHints(null)
    }
  }

  const [attachMenuOpen, setAttachMenuOpen] = useState(false)
  const [googleConnected, setGoogleConnected] = useState(false)
  const [googleSheets, setGoogleSheets] = useState<Array<{ id: string; name: string }>>([])
  const [sheetsLoading, setSheetsLoading] = useState(false)

  const handleConnectGoogleSheets = () => {
    try {
      setAttachMenuOpen(false)
      if (typeof window !== 'undefined') {
        const qs = new URLSearchParams()
        if (authToken) qs.set('token', authToken)
        qs.set('redirect_base', window.location.origin)
        qs.set('redirect_path', window.location.pathname || '/')
        window.location.href = `${apiBaseUrl}/api/google/auth/start?${qs.toString()}`
      }
    } catch (error) {
      console.error('Failed to start Google OAuth', error)
    }
  }

  const fetchGoogleSheetsList = async () => {
    try {
      setSheetsLoading(true)
      const res = await fetch(`${apiBaseUrl}/api/google/sheets/list`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      })
      const data = await res.json()
      if (data.connected) setGoogleConnected(true)
      setGoogleSheets(Array.isArray(data.files) ? data.files : [])
    } catch (error) {
      console.error('Failed to load Google Sheets list', error)
    } finally {
      setSheetsLoading(false)
    }
  }

  const attachGoogleSheet = async (id: string) => {
    try {
      if (!authToken) return
      const channelParam = activeSessionId ? `&channel=${encodeURIComponent(activeSessionId)}` : ''
      const res = await fetch(`${apiBaseUrl}/api/google/sheets/attach?sheet_id=${encodeURIComponent(id)}${channelParam}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      })
      const payload = await res.json()
      const info = payload?.attachment
      setPendingAttachment(info?.name ?? 'Google Sheet')
      setPendingAttachmentInfo(info ?? null)
      setPendingDatasetHints(payload?.dataset_hints ?? null)
    } catch (error) {
      console.error('Failed to attach Google Sheet', error)
    } finally {
      setAttachMenuOpen(false)
    }
  }

  const handleRemoveAttachment = async () => {
    setPendingAttachment(null)
    setPendingAttachmentInfo(null)
    setPendingDatasetHints(null)
    // Also clear backend session-scoped dataset hints so follow-ups don't reuse cached data
    try {
      if (authToken && activeSessionId) {
        await clearSessionHints(authToken, activeSessionId)
        console.info('[ChatPanel] Cleared backend session hints', { sessionId: activeSessionId })
      }
    } catch (error) {
      console.warn('Failed to clear backend session hints', error)
    }
  }

  const registerPlotContainer = useCallback(
    (messageId: string) => (node: HTMLDivElement | null) => {
      const previous = plotContainerRefs.current.get(messageId)
      if (previous === node) return

      const existingObserver = plotObservers.current.get(messageId)
      if (existingObserver) {
        existingObserver.disconnect()
        plotObservers.current.delete(messageId)
      }

      if (!node) {
        plotContainerRefs.current.delete(messageId)
        setPlotWidths((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, messageId)) return prev
          const { [messageId]: _, ...rest } = prev
          return rest
        })
        return
      }

      plotContainerRefs.current.set(messageId, node)

      const observer = new ResizeObserver((entries) => {
        const entry = entries[0]
        if (!entry) return
        const width = Math.round(entry.contentRect.width)
        if (!width) return
        setPlotWidths((prev) => {
          const current = prev[messageId]
          if (current === width) return prev
          return {
            ...prev,
            [messageId]: width,
          }
        })
      })
      observer.observe(node)
      plotObservers.current.set(messageId, observer)
    },
    [],
  )

  useEffect(() => {
    return () => {
      plotObservers.current.forEach((observer) => observer.disconnect())
      plotObservers.current.clear()
      plotContainerRefs.current.clear()
      if (onPlotControlsChange) onPlotControlsChange(null)
    }
  }, [onPlotControlsChange])

  useEffect(() => {
    try {
      if (typeof window === 'undefined') return
      const params = new URLSearchParams(window.location.search)
      if (params.get('gsheets') === 'connected') {
        setGoogleConnected(true)
        fetchGoogleSheetsList()
        // Clean the URL without reloading
        const url = new URL(window.location.href)
        url.searchParams.delete('gsheets')
        window.history.replaceState({}, '', url.toString())
      }
    } catch (error) {
      // ignore
    }
  }, [])

  // Persist Google connection state across refresh by probing the backend
  useEffect(() => {
    if (!authToken) return
    fetchGoogleSheetsList()
  }, [authToken])

  // If user opens the attach menu and we haven't loaded yet, fetch the list
  useEffect(() => {
    if (attachMenuOpen && !googleConnected && !sheetsLoading) {
      fetchGoogleSheetsList()
    }
  }, [attachMenuOpen])

  // Listen for global new-session trigger
  useEffect(() => {
    const onNewSession = () => void handleCreateSession()
    window.addEventListener('graphstudio:new-session', onNewSession as EventListener)
    return () => window.removeEventListener('graphstudio:new-session', onNewSession as EventListener)
  }, [handleCreateSession])

  // Sync sessions state
  useEffect(() => {
    const detail = { sessions, activeSessionId }
    window.dispatchEvent(new CustomEvent('graphstudio:sessions', { detail }))
  }, [sessions, activeSessionId])

  useEffect(() => {
    const onSetActive = (e: Event) => {
      const ce = e as CustomEvent<{ sessionId: string }>
      const id = ce.detail?.sessionId
      if (id) setActiveSessionId(id)
    }
    window.addEventListener('graphstudio:set-active-session', onSetActive as EventListener)
    return () => window.removeEventListener('graphstudio:set-active-session', onSetActive as EventListener)
  }, [])

  return (
    <aside className="relative flex h-full w-full max-w-5xl mx-auto flex-col overflow-hidden rounded-2xl text-slate-100">
      {showHistoryPanel && (
        <div className="absolute inset-0 z-40 flex flex-col gap-4 bg-[#0b0c0f]/98 px-6 py-6 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">Session Activity</h3>
              <p className="text-xs text-slate-400">Recent workspace events captured automatically.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onRefreshHistory?.()}
                className="rounded-xl border border-slate-700/50 bg-slate-800/30 px-3 py-1.5 text-xs font-medium text-slate-200 transition-all hover:border-indigo-500/50 hover:bg-slate-800/50 hover:text-white"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowHistoryPanel(false)}
                className="rounded-xl border border-slate-700/50 bg-slate-800/30 p-2 text-slate-300 transition-all hover:border-indigo-500/50 hover:bg-slate-800/50 hover:text-white"
                aria-label="Close session activity"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 space-y-3 overflow-y-auto rounded-xl border border-slate-800/50 bg-[#111318]/50 p-4 backdrop-blur-sm">
            {historyLoading ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading activity…
              </div>
            ) : history.length ? (
              history.map((event) => (
                <article key={event.id} className="space-y-2 rounded-xl border border-slate-800/50 bg-[#0f1115]/80 p-3 text-xs text-slate-300 backdrop-blur-sm">
                  <header className="flex items-center justify-between uppercase tracking-wide text-slate-500">
                    <span className="text-[10px] font-medium">{event.operation?.replace(/_/g, ' ') || 'Event'}</span>
                    <span className="flex items-center gap-1 text-[10px] text-slate-500">
                      <Clock className="h-3 w-3" />
                      {new Date(event.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </header>
              {event.prompt && <p className="text-xs leading-relaxed text-app">{event.prompt}</p>}
                </article>
              ))
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
                <p>No activity yet.</p>
                <p className="text-xs text-slate-600">Generate a visualization to populate this feed.</p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {/* Messages area */}
        <div className="relative flex-1 min-h-0 px-6 pt-6">
          <div className="flex h-full gap-6">
            <div className="flex min-h-0 flex-1 flex-col">
              <div
                ref={scrollRef}
                className="flex h-full flex-col gap-4 overflow-y-auto overscroll-contain pr-2 pb-4"
                style={{
                  scrollbarWidth: 'thin',
                  scrollbarColor: '#334155 transparent'
                }}
              >
                {!activeMessages.length && (
                  <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
                    <div className="rounded-2xl border panel-border panel-bg p-8 text-app">
                      <p className="mb-2 text-sm">Ask for a visualization</p>
                      <p className="text-xs opacity-70 text-app">The assistant will respond with a summary and update the canvas.</p>
                    </div>
                    {/* Centered input area when there are no messages */}
                    <div className="w-full">
                      <div className="panel-border panel-bg px-6 py-4 rounded-2xl">
                        {pendingAttachment && (
                          <div className="mb-3 flex items-center justify-between rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs text-app">
                            <span className="truncate flex items-center gap-2">
                              <span className="font-semibold text-app">Attached:</span>
                              <span className="truncate max-w-[60vw] sm:max-w-[50%]">{pendingAttachment}</span>
                              {(() => {
                                const dh: any = pendingDatasetHints ?? null
                                // Prefer backend-provided full row_count; fall back to sample preview length
                                const rowsCount = (typeof dh?.row_count === 'number')
                                  ? dh.row_count
                                  : (Array.isArray(dh?.sample_rows)
                                    ? dh.sample_rows.length
                                    : (Array.isArray(dh?.rows) ? dh.rows.length : null))
                                const colsCount = Array.isArray(dh?.columns)
                                  ? dh.columns.length
                                  : (dh?.schema && typeof dh.schema === 'object' ? Object.keys(dh.schema).length : (typeof dh?.column_count === 'number' ? dh.column_count : null))
                                const hasSummary = rowsCount != null || colsCount != null
                                return hasSummary ? (
                                  <span className="text-app opacity-70 block sm:inline">• rows: {rowsCount ?? '—'} • cols: {colsCount ?? '—'}</span>
                                ) : null
                              })()}
                            </span>
                            <button
                              type="button"
                              onClick={handleRemoveAttachment}
                              className="ml-3 rounded-lg border border-indigo-500/30 p-1 text-app transition-all hover:border-indigo-400 hover:bg-indigo-500/20"
                              aria-label="Remove attachment"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        )}

                        <div className="mb-3 flex flex-wrap items-center gap-3">
                          <div className="relative">
                            <button
                              type="button"
                              onClick={handleAttachmentClick}
                              className="inline-flex items-center gap-2 rounded-xl border panel-border panel-bg px-3 py-2 text-xs font-medium text-app transition-all hover:border-indigo-500/50"
                            >
                              <Paperclip className="h-3.5 w-3.5" />
                              <span>Attach</span>
                            </button>
                            {attachMenuOpen && (
                              <div className="absolute z-10 mt-2 w-[300px] rounded-xl border panel-border panel-bg p-2 shadow">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAttachMenuOpen(false)
                                    uploadInputRef.current?.click()
                                  }}
                                  className="flex w-full items-center justify-between rounded-lg border panel-border px-2 py-1 text-[10px] text-app hover:border-indigo-500/50"
                                >
                                  <span>Upload from computer (.csv)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleConnectGoogleSheets}
                                  className="mt-1 flex w-full items-center justify-between rounded-lg border panel-border px-2 py-1 text-[10px] text-app hover:border-indigo-500/50"
                                >
                                  <span>Connect Google Sheets</span>
                                </button>
                                {googleConnected && (
                                  <div className="mt-2 rounded-lg border panel-border p-2">
                                    <div className="text-[10px] font-semibold text-app mb-1">Your Google Sheets</div>
                                    {sheetsLoading ? (
                                      <div className="text-[10px] text-app opacity-60">Loading…</div>
                                    ) : (
                                      <div className="flex flex-col gap-1 max-h-40 overflow-auto">
                                        {googleSheets.length === 0 ? (
                                          <div className="text-[10px] text-app opacity-60">No spreadsheets found</div>
                                        ) : (
                                          googleSheets.map((f) => (
                                            <button
                                              key={f.id}
                                              type="button"
                                              onClick={() => attachGoogleSheet(f.id)}
                                              className="text-left text-[10px] text-app rounded-md border panel-border px-2 py-1 hover:border-indigo-500/50 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                                            >
                                              {f.name}
                                            </button>
                                          ))
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}
                                <p className="mt-2 text-[10px] text-app opacity-60">Only .csv uploads or private Google Sheets via connect.</p>
                              </div>
                            )}
                          </div>

                          <div className="relative flex-1 min-w-[220px]" ref={modelDropdownRef}>
                            <button
                              type="button"
                              disabled={loading || !models.length}
                              onClick={() => {
                                if (loading || !models.length) return
                                setModelMenuOpen((prev) => !prev)
                              }}
                              className={clsx(
                                'flex w-full items-center justify-between rounded-xl border panel-border panel-bg px-3 py-2 text-left transition-all focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20',
                                'disabled:cursor-not-allowed disabled:opacity-50',
                                modelMenuOpen && 'border-indigo-500/60',
                              )}
                            >
                              <span className="flex flex-col text-left">
                                <span className="text-[9px] font-semibold uppercase tracking-widest text-app opacity-60">Model</span>
                                <span className="text-xs font-semibold text-app">
                                  {activeModel?.name ?? 'Select a model'}
                                </span>
                                {activeModel?.provider && (
                                  <span className="text-[10px] text-app opacity-60">{activeModel.provider}</span>
                                )}
                              </span>
                              <ChevronDown
                                className={clsx(
                                  'ml-3 h-4 w-4 text-app transition-transform duration-150 opacity-60',
                                  modelMenuOpen && 'rotate-180',
                                )}
                              />
                            </button>
                            {modelMenuOpen && (
                              <div className="absolute bottom-[calc(100%+0.5rem)] left-0 z-40 w-full rounded-2xl border panel-border menu-bg p-2 shadow-2xl backdrop-blur-xl">
                                <div className="mb-2 flex items-center gap-2 rounded-xl border panel-border panel-bg px-3 py-2 text-xs text-app shadow-inner">
                                  <Search className="h-3.5 w-3.5 text-slate-500" />
                                  <input
                                    type="text"
                                    value={modelQuery}
                                    onChange={(event) => setModelQuery(event.target.value)}
                                    placeholder="Search models"
                                    className="w-full rounded-md bg-transparent text-xs text-app placeholder-slate-500 outline-none"
                                  />
                                  {modelQuery && (
                                    <button
                                      type="button"
                                      onClick={() => setModelQuery('')}
                                      className="text-[11px] font-semibold uppercase tracking-wide text-indigo-300 transition hover:text-indigo-100"
                                    >
                                      Clear
                                    </button>
                                  )}
                                </div>
                                <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                                  {filteredModels.map((model) => {
                                    const isSelectedModel = model.id === selectedModel
                                    return (
                                      <button
                                        key={model.id}
                                        type="button"
                                        onClick={() => {
                                          onSelectModel(model.id)
                                          setModelMenuOpen(false)
                                        }}
                                        className={clsx(
                                          'w-full rounded-xl border px-3 py-1.5 text-left text-xs transition',
                                          isSelectedModel
                                            ? 'border-indigo-500/80 bg-indigo-500/10 text-app'
                                            : 'border-transparent text-app hover:border-indigo-500/50 hover:bg-indigo-500/10',
                                        )}
                                      >
                                        <div className="flex items-center justify-between text-sm font-semibold text-app">
                                          <span>{model.name ?? model.id}</span>
                                          {isSelectedModel && <Check className="h-4 w-4 text-indigo-400" />}
                                        </div>
                                      </button>
                                    )
                                  })}
                                  {!models.length && (
                                    <div className="rounded-xl border panel-border panel-bg px-3 py-2 text-center text-xs text-slate-500">
                                      No compatible models available.
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Creativity slider removed per request; using default temperature internally */}
                        </div>

                        <div className="relative">
                          <div className="chat-input relative rounded-2xl border panel-border panel-bg shadow-lg backdrop-blur-sm transition-all focus-within:border-indigo-500/50 focus-within:ring-2 focus-within:ring-indigo-500/20">
                            <textarea
                              ref={textareaRef}
                              className="w-full resize-none bg-transparent px-5 py-4 pr-14 text-sm text-app placeholder-slate-500 outline-none"
                              placeholder="Ask me anything about visualizations..."
                              value={input}
                              onChange={(e) => setInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault()
                                  handleSubmit()
                                }
                              }}
                              rows={1}
                              style={{ minHeight: '56px', maxHeight: '200px' }}
                            />
                            <button
                              type="button"
                              onClick={handleSubmit}
                              disabled={!canSend}
                              className="absolute bottom-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500 to-indigo-600 text-white shadow-lg shadow-indigo-500/25 transition-all hover:from-indigo-400 hover:to-indigo-500 hover:shadow-xl hover:shadow-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                              title={selectedModel ? 'Send message' : 'Select a model first'}
                            >
                              {busy ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                              ) : (
                                <SendHorizontal className="h-5 w-5" />
                              )}
                            </button>
                          </div>
                          <p className="mt-2 text-[10px] text-slate-600">
                            Press <kbd className="rounded bg-slate-800/70 px-1.5 py-0.5 font-mono text-white">Enter</kbd> to send, <kbd className="rounded bg-slate-800/70 px-1.5 py-0.5 font-mono text-white">Shift+Enter</kbd> for new line
                          </p>
                        </div>
          <input ref={uploadInputRef} type="file" accept=".csv" className="hidden" onChange={handleAttachmentChange} />
                      </div>
                    </div>
                  </div>
                )}
                {activeMessages.map((m) => {
                  const controls = chartControls[m.id] ?? defaultControls
                  const resolvedHeight = Math.max(240, controls.height ?? defaultControls.height)
                  const isSelected = selectedPlotId === m.id
                  const downloadState = downloadStates[m.id]

                  return (
                    <article
                      key={m.id}
                      className={clsx(
                        'rounded-2xl border px-4 py-3 text-sm shadow-sm transition-all',
                        m.figure ? 'max-w-full' : m.role === 'user' ? 'ml-auto max-w-[85%]' : 'mr-auto max-w-[85%]',
                        m.role === 'assistant'
                          ? 'panel-border panel-bg text-app'
                          : 'panel-border accent-bg accent-hover text-app',
                        isSelected && 'ring-1 ring-indigo-500/60',
                      )}
                    >
                      <header
                        className={clsx(
                          'flex items-center justify-between gap-3 pb-2 text-[10px] uppercase tracking-wider',
                          'text-app opacity-70',
                        )}
                      >
                        <span className={clsx('font-semibold', 'text-app')}>
                          {m.role === 'user' ? 'You' : 'Assistant'}
                        </span>
                        <time className={clsx('text-app opacity-60')}>
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </time>
                      </header>
                      {!m.figure && (
                        <ReactMarkdown
                          className="markdown-chat space-y-2"
                          remarkPlugins={markdownRemarkPlugins}
                          rehypePlugins={markdownRehypePlugins}
                          components={markdownComponents}
                        >
                          {m.content}
                        </ReactMarkdown>
                      )}

                      {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {m.attachments.map((att, idx) => {
                            const href = `${process.env.NEXT_PUBLIC_API_BASE_URL ?? ''}${(att as any)?.url ?? ''}`
                            return (
                              <a
                                key={`${m.id}-att-${idx}`}
                                href={href || undefined}
                                target={href ? '_blank' : undefined}
                                rel={href ? 'noopener noreferrer' : undefined}
                                className={clsx(
                                  'group inline-flex items-center gap-2 truncate rounded-md border px-2 py-1 text-[10px]',
                                  m.role === 'assistant'
                                    ? 'panel-border panel-bg text-app hover:border-indigo-500/50'
                                    : 'panel-border accent-bg accent-hover text-app',
                                )}
                              >
                                <Paperclip size={12} className="text-app opacity-70" />
                                <span className="truncate max-w-[50vw] sm:max-w-[200px]">{(att as any)?.name ?? 'Attachment'}</span>
                              </a>
                            )
                          })}
                        </div>
                      )}

                      {/* UPDATED ANIMATION BLOCK */}
                      {m.figure && (() => {
                        const animation = previewAnimations[m.id] ?? null
                        // Estimate per-point count from first trace
                        const primaryTrace: any = Array.isArray(m.figure.data) ? m.figure.data[0] : null
                        const pointCount =
                          (Array.isArray(primaryTrace?.y) && primaryTrace.y.length) ||
                          (Array.isArray(primaryTrace?.x) && primaryTrace.x.length) ||
                          12

                        const isPie = String(m.response?.chart_type ?? primaryTrace?.type ?? '').toLowerCase().includes('pie')
                        const staggerMs = isPie ? 48 : 80
                        const classToken = `gs-anim-${m.id}`

                        const cssForPoints =
                          animation && pointCount > 0
                            ? Array.from({ length: pointCount })
                                .map((_, idx) => {
                                  const delay = idx * staggerMs
                                  return `
.${classToken} .highcharts-series .highcharts-point:nth-child(${idx + 1}),
.${classToken} .highcharts-heatmap-series .highcharts-point:nth-child(${idx + 1}),
.${classToken} .highcharts-pie-series .highcharts-point:nth-child(${idx + 1}) {
  ${animation.styleText};
  animation-delay:${delay}ms; transform-box: fill-box; transform-origin: center; backface-visibility: hidden; will-change: opacity, transform;
}`
                                })
                                .join('\n')
                            : ''

                        // Series-level stagger for line/area graphs
                        const seriesCount = Array.isArray(m.figure.data) ? m.figure.data.length : 1
                        const seriesStaggerMs = isPie ? 140 : 180
                        const cssForSeriesGraphs =
                          animation && seriesCount > 0
                            ? Array.from({ length: seriesCount })
                                .map((_, sidx) => {
                                  const delay = sidx * seriesStaggerMs
                                  // Target both robust series-specific class and nth-child as fallback.
                                  // Highcharts assigns classes like `highcharts-series-0`, `highcharts-series-1`, ...
                                  return `
.${classToken} .highcharts-series.highcharts-series-${sidx} .highcharts-graph,
.${classToken} .highcharts-series.highcharts-series-${sidx} .highcharts-area,
.${classToken} .highcharts-series-group > .highcharts-series:nth-child(${sidx + 1}) .highcharts-graph,
.${classToken} .highcharts-series-group > .highcharts-series:nth-child(${sidx + 1}) .highcharts-area {
  ${animation.styleText};
  animation-delay:${delay}ms; transform-box: fill-box; transform-origin: center; backface-visibility: hidden; will-change: opacity, transform;
}`
                                })
                                .join('\n')
                            : ''

                        // Labels for data points and axis labels
                        const baseStyle = animation?.styleText || ''
                        const animateAxisLabels =
                          !!animation && !/(transform|opacity|filter|translate|scale)/i.test(baseStyle)
                        const cssForLabels =
                          animation && pointCount > 0
                            ? Array.from({ length: pointCount })
                                .map((_, idx) => {
                                  const delay = idx * staggerMs
                                  const xAxisRule = animateAxisLabels
                                    ? `\n.${classToken} .highcharts-xaxis-labels text:nth-child(${idx + 1}) { ${baseStyle}; animation-delay:${delay}ms; backface-visibility:hidden; will-change:opacity,transform; }`
                                    : ''
                                  return `
.${classToken} .highcharts-data-labels .highcharts-data-label:nth-child(${idx + 1}) { ${baseStyle}; animation-delay:${delay}ms; }
${xAxisRule}
`
                                })
                                .join('\n')
                            : ''
                        const cssForAxisYLabels =
                          animateAxisLabels && animation
                            ? `
.${classToken} .highcharts-yaxis-labels text { ${baseStyle}; backface-visibility:hidden; will-change:opacity,transform; }
`
                            : ''

                        const fullCss =
                          animation && animation.keyframes
                            ? `${animation.keyframes}\n${cssForPoints}\n${cssForSeriesGraphs}\n${cssForLabels}\n${cssForAxisYLabels}`
                            : `${cssForPoints}\n${cssForSeriesGraphs}\n${cssForLabels}\n${cssForAxisYLabels}`

                        const isDownloading = downloadState?.status === 'recording'

                        const downloadToolbar = (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border panel-border panel-bg px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-app">
                            <span className="text-[10px] font-semibold text-app opacity-60">Download</span>
                            <div className="flex flex-wrap items-center gap-2">
                              {animation ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isDownloading}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      void handleAnimatedDownload(m.id, 'gif')
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border panel-border panel-bg px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-app transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    <Sparkles className="h-3 w-3" /> GIF
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDownloading}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      void handleAnimatedDownload(m.id, 'mp4')
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border panel-border panel-bg px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-app transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    <Film className="h-3 w-3" /> MP4
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={isDownloading}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      handleStaticDownload(m.id, 'png')
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border panel-border panel-bg px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-app transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    <ImageDown className="h-3 w-3" /> PNG
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDownloading}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      handleStaticDownload(m.id, 'svg')
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border panel-border panel-bg px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-app transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    <Download className="h-3 w-3" /> SVG
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setChartControls((prev) => {
                                    if (prev[m.id]) return prev
                                    return { ...prev, [m.id]: createDefaultChartControls() }
                                  })
                                  setSelectedPlotId(m.id)
                                }}
                                className={clsx(
                                  'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide transition',
                                  'panel-border panel-bg text-app hover:border-indigo-500',
                                  isSelected && 'border-indigo-500',
                                )}
                              >
                                {isSelected ? 'Editing' : 'Edit Plot'}
                              </button>
                            </div>
                          </div>
                        )

                        const downloadStatus = (
                          <>
                            {downloadState?.status === 'recording' && (
                              <div className="mt-2 flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-[10px] text-indigo-100">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>{downloadState.format === 'gif' ? 'Rendering GIF…' : 'Recording MP4…'}</span>
                                {typeof downloadState.progress === 'number' && Number.isFinite(downloadState.progress) && (
                                  <span className="ml-auto text-[10px] font-semibold text-indigo-200">
                                    {Math.min(100, Math.max(0, Math.round(downloadState.progress * 100)))}%
                                  </span>
                                )}
                              </div>
                            )}

                            {downloadState?.status === 'error' && downloadState.error && (
                              <div className="mt-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-[10px] text-red-200">
                                {downloadState.error}
                              </div>
                            )}
                          </>
                        )

                        return (
                          <>
                            {downloadToolbar}
                            {downloadStatus}
                            <div
                              className={clsx(
                                'relative mt-3 overflow-hidden rounded-xl border panel-border panel-bg',
                                animation && classToken,
                              )}
                            >
                              {fullCss && <style dangerouslySetInnerHTML={{ __html: fullCss }} />}

                              <div className="px-3 pb-3 pt-3">
                                <div
                                  ref={registerPlotContainer(m.id)}
                                  className={clsx('cursor-pointer', isSelected ? 'ring-1 ring-indigo-500/60' : '')}
                                  onClick={() => setSelectedPlotId(m.id)}
                                  style={{
                                    backgroundColor: 'var(--panel-bg)',
                                  }}
                                >
                                  <div
                                    className="w-full"
                                    style={{ height: `${resolvedHeight}px` }}
                                  >
                                    <MiniHighchartsPlot
                                      figure={m.figure}
                                      chartType={m.response?.chart_type ?? null}
                                      interactive={false}
                                      axisTitlesOverride={{
                                        x: controls.xAxisTitle,
                                        y: controls.yAxisTitle,
                                      }}
                                      styleOverrides={{
                                        titleText: controls.titleText,
                                        titleColor: controls.titleColor,
                                        axisLabelColor: controls.axisLabelColor,
                                        axisTitleColor: controls.axisTitleColor,
                                        backgroundColor: controls.backgroundColor,
                                      }}
                                      onChartReady={(chart) => {
                                        chartRefs.current.set(m.id, chart)
                                      }}
                                      className="h-full w-full"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </>
                        )
                      })()}
                    </article>
                  )
                })}
              </div>
            </div>

          </div>
        </div>

        {/* Input area - modernized */}
        {activeMessages.length > 0 && (
        <div className="border-t panel-border panel-bg px-6 py-4 rounded-2xl">
          {pendingAttachment && (
            <div className="mb-3 flex items-center justify-between rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs text-app">
              <span className="truncate flex items-center gap-2">
                <span className="font-semibold text-app">Attached:</span>
                <span className="truncate max-w-[60vw] sm:max-w-[50%]">{pendingAttachment}</span>
                {(() => {
                  const dh: any = pendingDatasetHints ?? null
                  const rowsCount = (typeof dh?.row_count === 'number')
                    ? dh.row_count
                    : (Array.isArray(dh?.sample_rows)
                      ? dh.sample_rows.length
                      : (Array.isArray(dh?.rows) ? dh.rows.length : null))
                  const colsCount = Array.isArray(dh?.columns)
                    ? dh.columns.length
                    : (dh?.schema && typeof dh.schema === 'object' ? Object.keys(dh.schema).length : (typeof dh?.column_count === 'number' ? dh.column_count : null))
                  const hasSummary = rowsCount != null || colsCount != null
                  return hasSummary ? (
                    <span className="text-app opacity-70 block sm:inline">• rows: {rowsCount ?? '—'} • cols: {colsCount ?? '—'}</span>
                  ) : null
                })()}
              </span>
              <button
                type="button"
                onClick={handleRemoveAttachment}
                className="ml-3 rounded-lg border border-indigo-500/30 p-1 text-app transition-all hover:border-indigo-400 hover:bg-indigo-500/20"
                aria-label="Remove attachment"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Controls row */}
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="relative">
              <button
                type="button"
                onClick={handleAttachmentClick}
                className="inline-flex items-center gap-2 rounded-xl border panel-border panel-bg px-3 py-2 text-xs font-medium text-app transition-all hover:border-indigo-500/50"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span>Attach</span>
              </button>
              {attachMenuOpen && (
                <div className="absolute z-10 mt-2 w-[300px] rounded-xl border panel-border panel-bg p-2 shadow">
                  <button
                    type="button"
                    onClick={() => {
                      setAttachMenuOpen(false)
                      uploadInputRef.current?.click()
                    }}
                    className="flex w-full items-center justify-between rounded-lg border panel-border px-2 py-1 text-[10px] text-app hover:border-indigo-500/50"
                  >
                    <span>Upload from computer (.csv)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConnectGoogleSheets}
                    className="mt-1 flex w-full items-center justify-between rounded-lg border panel-border px-2 py-1 text-[10px] text-app hover:border-indigo-500/50"
                  >
                    <span>Connect Google Sheets</span>
                  </button>
                  {googleConnected && (
                    <div className="mt-2 rounded-lg border panel-border p-2">
                      <div className="text-[10px] font-semibold text-app mb-1">Your Google Sheets</div>
                      {sheetsLoading ? (
                        <div className="text-[10px] text-app opacity-60">Loading…</div>
                      ) : (
                        <div className="flex flex-col gap-1 max-h-40 overflow-auto">
                          {googleSheets.length === 0 ? (
                            <div className="text-[10px] text-app opacity-60">No spreadsheets found</div>
                          ) : (
                            googleSheets.map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => attachGoogleSheet(f.id)}
                                className="text-left text-[10px] text-app rounded-md border panel-border px-2 py-1 hover:border-indigo-500/50 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                              >
                                {f.name}
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  <p className="mt-2 text-[10px] text-app opacity-60">Only .csv uploads or private Google Sheets via connect.</p>
                </div>
              )}
            </div>
            
            <div className="relative flex-1 min-w-[220px]" ref={modelDropdownRef}>
              <button
                type="button"
                disabled={loading || !models.length}
                onClick={() => {
                  if (loading || !models.length) return
                  setModelMenuOpen((prev) => !prev)
                }}
                className={clsx(
                  'flex w-full items-center justify-between rounded-xl border panel-border panel-bg px-3 py-2 text-left transition-all focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  modelMenuOpen && 'border-indigo-500/60',
                )}
              >
                <span className="flex flex-col text-left">
                  <span className="text-[9px] font-semibold uppercase tracking-widest text-app opacity-60">Model</span>
                  <span className="text-xs font-semibold text-app">
                    {activeModel?.name ?? 'Select a model'}
                  </span>
                  {activeModel?.provider && (
                    <span className="text-[10px] text-app opacity-60">{activeModel.provider}</span>
                  )}
                </span>
                <ChevronDown
                  className={clsx(
                    'ml-3 h-4 w-4 text-app transition-transform duration-150 opacity-60',
                    modelMenuOpen && 'rotate-180',
                  )}
                />
              </button>
              {modelMenuOpen && (
                <div className="absolute bottom-[calc(100%+0.5rem)] left-0 z-40 w-full rounded-2xl border panel-border menu-bg p-2 shadow-2xl backdrop-blur-xl">
                  <div className="mb-2 flex items-center gap-2 rounded-xl border panel-border panel-bg px-3 py-2 text-xs text-app shadow-inner">
                    <Search className="h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="text"
                      value={modelQuery}
                      onChange={(event) => setModelQuery(event.target.value)}
                      placeholder="Search models"
                      className="w-full rounded-md bg-transparent text-xs text-app placeholder-slate-500 outline-none"
                    />
                    {modelQuery && (
                      <button
                        type="button"
                        onClick={() => setModelQuery('')}
                        className="text-[11px] font-semibold uppercase tracking-wide text-indigo-300 transition hover:text-indigo-100"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                    {filteredModels.map((model) => {
                      const isSelectedModel = model.id === selectedModel
                      return (
                        <button
                          key={model.id}
                          type="button"
                          onClick={() => {
                            onSelectModel(model.id)
                            setModelMenuOpen(false)
                          }}
                          className={clsx(
                            'w-full rounded-xl border px-3 py-1.5 text-left text-xs transition',
                            isSelectedModel
                              ? 'border-indigo-500/80 bg-indigo-500/10 text-app'
                              : 'border-transparent text-app hover:border-indigo-500/50 hover:bg-indigo-500/10',
                          )}
                        >
                          <div className="flex items-center justify-between text-sm font-semibold text-app">
                            <span>{model.name ?? model.id}</span>
                            {isSelectedModel && <Check className="h-4 w-4 text-indigo-400" />}
                          </div>
                        </button>
                      )
                    })}
                    {!models.length && (
                      <div className="rounded-xl border panel-border panel-bg px-3 py-2 text-center text-xs text-slate-500">
                        No compatible models available.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Creativity slider removed per request; using default temperature internally */}
          </div>

          {/* Input container */}
          <div className="relative">
            <div className="chat-input relative rounded-2xl border panel-border panel-bg shadow-lg backdrop-blur-sm transition-all focus-within:border-indigo-500/50 focus-within:ring-2 focus-within:ring-indigo-500/20">
              <textarea
                ref={textareaRef}
                className="w-full resize-none bg-transparent px-5 py-4 pr-14 text-sm text-app placeholder-slate-500 outline-none"
                placeholder="Ask me anything about visualizations..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSubmit()
                  }
                }}
                rows={1}
                style={{ minHeight: '56px', maxHeight: '200px' }}
              />
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSend}
                className="absolute bottom-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500 to-indigo-600 text-white shadow-lg shadow-indigo-500/25 transition-all hover:from-indigo-400 hover:to-indigo-500 hover:shadow-xl hover:shadow-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                title={selectedModel ? 'Send message' : 'Select a model first'}
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <SendHorizontal className="h-5 w-5" />
                )}
              </button>
            </div>
            <p className="mt-2 text-[10px] text-slate-600">
              Press <kbd className="rounded bg-slate-800/70 px-1.5 py-0.5 font-mono text-white">Enter</kbd> to send, <kbd className="rounded bg-slate-800/70 px-1.5 py-0.5 font-mono text-white">Shift+Enter</kbd> for new line
            </p>
          </div>
          <input ref={uploadInputRef} type="file" accept=".csv" className="hidden" onChange={handleAttachmentChange} />
        </div>
        )}
      </div>
    </aside>
  )
}
