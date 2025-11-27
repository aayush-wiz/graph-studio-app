'use client'

import { memo, useEffect, useMemo, useRef, useState, useCallback } from 'react'
import type { CSSProperties } from 'react'
import dynamic from 'next/dynamic'
import type { MouseEvent } from 'react'
import {
  Background,
  Controls,
  NodeResizer,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type OnNodesChange,
  type NodeMouseHandler,
} from '@xyflow/react'
import type { LucideIcon } from 'lucide-react'
import { BarChart4, Bookmark, Copy, Grid, Layers, LineChart, MoreVertical, PieChart, Trash2, Image as ImageIcon, Loader2 } from 'lucide-react'

import clsx from 'clsx'
import type { PlotlyFigure } from '../../types/api'
import HighchartsPlot from '@/components/dashboard/highcharts-plot'
import type { ChartAnimationConfig } from '../../lib/chart-animations'

export type PlotNodeStatus = 'saved' | 'draft' | 'template'

export interface PlotNodeActionItem {
  id: string
  label: string
  icon: LucideIcon
  description?: string
  tone?: 'default' | 'danger'
}

export type PlotNodeData = {
  title: string
  chartType?: string
  summary?: string | null
  model?: string | null
  graphId?: string
  status: PlotNodeStatus
  templateId?: string
  prompt?: string | null
  figure?: PlotlyFigure | null
  actions?: PlotNodeActionItem[]
  onAction?: (actionId: string) => void
  onFieldChange?: (field: 'title' | 'chartType' | 'summary' | 'prompt', value: string) => void
  onSave?: () => void
  onUpdate?: () => void
  canSave?: boolean
  canUpdate?: boolean
  isSaving?: boolean
  isUpdating?: boolean
  animationLabel?: string
  onSizeChange?: (size: { width: number; height: number }) => void
  isEditing?: boolean
  onApplyVisualChanges?: (changes: PlotVisualChanges) => void
  animationStyle?: CSSProperties | null
  animationKeyframes?: string | null
  animationConfig?: ChartAnimationConfig | null
} & Record<string, unknown>

export interface PlotTemplate {
  id: string
  label: string
  description: string
  chartType: string
  icon: 'bar' | 'line' | 'heatmap' | 'pie'
}

export const PLOT_TEMPLATES: PlotTemplate[] = [
  {
    id: 'heatmap',
    label: 'Heat Map',
    description: 'Highlight density and intensity across two axes.',
    chartType: 'heatmap',
    icon: 'heatmap',
  },
  {
    id: 'bar',
    label: 'Bar Chart',
    description: 'Compare categorical metrics quickly.',
    chartType: 'bar',
    icon: 'bar',
  },
  {
    id: 'line',
    label: 'Line Trend',
    description: 'Reveal series trends over time.',
    chartType: 'line',
    icon: 'line',
  },
  {
    id: 'pie',
    label: 'Donut Mix',
    description: 'Show distribution across categories.',
    chartType: 'pie',
    icon: 'pie',
  },
]

const iconMap = {
  bar: BarChart4,
  line: LineChart,
  heatmap: Grid,
  pie: PieChart,
} as const

const TemplateToolbar = ({
  onSelect,
}: {
  onSelect?: (template: PlotTemplate) => void
}) => (
  <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/60 bg-[#111112]/90 p-3 shadow-lg backdrop-blur">
    <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Templates</span>
    <div className="flex flex-col gap-2">
      {PLOT_TEMPLATES.map((template) => {
        const Icon = iconMap[template.icon]
        return (
          <button
            key={template.id}
            type="button"
            onClick={() => onSelect?.(template)}
            className="flex items-start gap-2 rounded-xl border border-slate-800/60 bg-[#15161a] p-2 text-left text-xs text-slate-200 transition hover:border-indigo-500/60 hover:bg-[#1a1c22] hover:text-white"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-200">
              <Icon className="h-4 w-4" />
            </span>
            <span className="flex-1 space-y-0.5">
              <span className="block font-medium">{template.label}</span>
              <span className="block text-[10px] text-slate-400">{template.description}</span>
            </span>
          </button>
        )
      })}
    </div>
  </div>
)

const DynamicPlot = dynamic(() => import('react-plotly.js'), { ssr: false })

export type PlotVisualChanges = {
  axisTitles?: { x?: string; y?: string }
  categories?: string[]
  values?: number[]
  seriesName?: string
}

const PlotNodeCard = memo(({ data, selected }: NodeProps) => {
  const nodeData = data as PlotNodeData
  const [menuOpen, setMenuOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const lastSizeRef = useRef<{ width: number; height: number } | null>(null)
  const initialSizeRef = useRef<{ width: number; height: number } | null>(null)
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const [customW, setCustomW] = useState<number | ''>('')
  const [customH, setCustomH] = useState<number | ''>('')
  const hcChartRef = useRef<any>(null)
  const [axisTitles, setAxisTitles] = useState<{ x: string; y: string }>({ x: '', y: '' })
  const [categories, setCategories] = useState<string[]>([])
  const [values, setValues] = useState<number[]>([])
  const [seriesName, setSeriesName] = useState<string>('Series')

  // We simplify node rendering: show only the graph, no metadata or extra text.
  const showDetails = false

  const fallbackActions = useMemo<PlotNodeActionItem[]>(
    () => [
      { id: 'duplicate', label: 'Duplicate Node', icon: Layers, description: 'Clone this visualization for tweaks.' },
      { id: 'bookmark', label: 'Bookmark Concept', icon: Bookmark, description: 'Mark for later review.' },
      { id: 'copy-prompt', label: 'Copy Prompt', icon: Copy, description: 'Copy the original prompt.' },
      { id: 'delete', label: 'Delete Node', icon: Trash2, tone: 'danger', description: 'Remove from canvas.' },
    ],
    [],
  )

  const actionItems = nodeData.actions && nodeData.actions.length ? nodeData.actions : fallbackActions

  useEffect(() => {
    if (!menuOpen) return
    const handleClose = () => setMenuOpen(false)
    document.addEventListener('click', handleClose)
    return () => document.removeEventListener('click', handleClose)
  }, [menuOpen])

  const handleToggleMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    setMenuOpen((prev) => !prev)
  }

  const handleActionClick = (event: MouseEvent<HTMLButtonElement>, actionId: string) => {
    event.stopPropagation()
    setMenuOpen(false)
    nodeData.onAction?.(actionId)
  }

  const exportFilename = useMemo(() => {
    return (nodeData.title || 'graph-studio-export').replace(/[^a-z0-9]+/gi, '-').toLowerCase()
  }, [nodeData.title])

  const triggerDownload = useCallback((url: string, filename: string, revoke?: () => void) => {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.rel = 'noopener'
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    if (revoke) revoke()
  }, [])

  const exportImage = useCallback(
    async (format: 'png' | 'svg') => {
      const chart = hcChartRef.current
      if (!chart || typeof window === 'undefined') return

      try {
        if (typeof chart.exportChartLocal === 'function') {
          chart.exportChartLocal({ type: format === 'png' ? 'image/png' : 'image/svg+xml', filename: exportFilename })
          return
        }

        const width = Math.max(Math.round(chart.chartWidth ?? 0), 1)
        const height = Math.max(Math.round(chart.chartHeight ?? 0), 1)
        const getSvg =
          typeof chart.getSVGForExport === 'function'
            ? () => chart.getSVGForExport({ exporting: { sourceWidth: width, sourceHeight: height } }, chart.options.exporting)
            : () => chart.getSVG()
        const svg = getSvg()

        if (format === 'svg') {
          const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
          const svgUrl = URL.createObjectURL(blob)
          triggerDownload(svgUrl, `${exportFilename}.svg`, () => URL.revokeObjectURL(svgUrl))
          return
        }

        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        canvas.width = width
        canvas.height = height

        const image = new Image()
        image.decoding = 'async'
        const svgBase64 = `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`

        await new Promise<void>((resolve, reject) => {
          image.onload = () => resolve()
          image.onerror = (err) => reject(err)
          image.src = svgBase64
        })

        ctx.clearRect(0, 0, width, height)
        ctx.drawImage(image, 0, 0, width, height)
        const pngUrl = canvas.toDataURL('image/png')
        triggerDownload(pngUrl, `${exportFilename}.png`)
      } catch (error) {
        console.error('Failed to export chart image', error)
      }
    },
    [exportFilename, triggerDownload],
  )

  useEffect(() => {
    // Disable internal size sync to avoid feedback loops with ReactFlow's dimensions updates.
    // ReactFlow will emit 'dimensions' changes via onNodesChange which we already handle upstream.
  }, [])

  useEffect(() => {
    // Capture initial node size so we can revert to default later
    if (!initialSizeRef.current) {
      const rect = rootRef.current?.getBoundingClientRect()
      if (rect && rect.width > 0 && rect.height > 0) {
        initialSizeRef.current = { width: Math.round(rect.width), height: Math.round(rect.height) }
      }
    }
  }, [])

  const applyVisualChanges = useCallback(() => {
    nodeData.onApplyVisualChanges?.({
      axisTitles,
      categories,
      values,
      seriesName,
    })
  }, [axisTitles, categories, nodeData, seriesName, values])

  return (
    <div
      ref={rootRef}
      className={clsx(
        'relative h-full w-full box-border rounded-3xl border border-slate-800/70 bg-[#111112]/90 p-2 shadow-xl',
        {
          'ring-2 ring-indigo-500/70': selected || nodeData.status === 'draft',
        },
      )}
      style={nodeData.animationStyle ?? undefined}
    >
      {nodeData.animationKeyframes && <style dangerouslySetInnerHTML={{ __html: nodeData.animationKeyframes }} />}
      {/* Node header actions */}
      <div className="pointer-events-none absolute right-2 top-2 z-20">
        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-md border border-slate-800/60 bg-[#15161a]/80 px-2 py-1 text-[11px] text-slate-200 shadow-lg">
          <button
            type="button"
            className="rounded-sm px-1 text-slate-300 hover:text-white"
            onClick={handleToggleMenu}
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 flex min-w-[160px] flex-col gap-1 rounded-md border border-slate-800/60 bg-[#0f1014]/95 p-1 text-[12px] shadow-xl">
              <button
                type="button"
                className="rounded-md px-2 py-1 text-left text-slate-200 hover:bg-[#1a1c22]"
                onClick={(e) => handleActionClick(e, 'edit')}
              >
                Edit
              </button>
              <div className="my-1 h-px bg-slate-800/60" />
              <button
                type="button"
                className="rounded-md px-2 py-1 text-left text-slate-200 hover:bg-[#1a1c22]"
                onClick={(e) => {
                  e.stopPropagation()
                  setMenuOpen(false)
                  void exportImage('png')
                }}
              >
                Export PNG
              </button>
              <button
                type="button"
                className="rounded-md px-2 py-1 text-left text-slate-200 hover:bg-[#1a1c22]"
                onClick={(e) => {
                  e.stopPropagation()
                  setMenuOpen(false)
                  void exportImage('svg')
                }}
              >
                Export SVG
              </button>
              <div className="my-1 h-px bg-slate-800/60" />
              <button
                type="button"
                className="rounded-md px-2 py-1 text-left text-red-200 hover:bg-[#1a1c22]"
                onClick={(e) => handleActionClick(e, 'delete')}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Edit mode tools */}
      {nodeData.isEditing && (
        <div className="pointer-events-auto absolute left-2 top-2 z-50 nodrag nowheel">
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-md border border-slate-800/60 bg-[#15161a]/85 px-2 py-1 text-[11px] text-slate-200 shadow-lg">
            <span className="text-slate-300">Editing</span>
            <button
              type="button"
              className="rounded-sm border border-slate-700 bg-[#0f1014] px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500/60 hover:text-white"
              onClick={(e) => {
                applyVisualChanges()
                nodeData.onAction?.('done-edit')
              }}
            >
              Done
            </button>
          </div>
          {/* Inline editor panel */}
          <div className="mt-2 w-[320px] rounded-md border border-slate-800/60 bg-[#0f1014]/95 p-2 text-[11px] text-slate-200 shadow-xl nodrag nowheel">
            <div className="mb-2 text-[10px] text-slate-400">Click a point/bar to fine-tune, or edit below.</div>
            <div className="space-y-2">
              <div className="rounded-md border border-slate-800/60 p-2">
                <div className="mb-1 font-medium">Axis Titles</div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1">
                    <span className="text-slate-400">X</span>
                    <input
                      type="text"
                      className="w-32 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-[11px] nodrag nowheel"
                      value={axisTitles.x}
                      onChange={(e) => {
                        const next = e.target.value
                        setAxisTitles((prev) => ({ ...prev, x: next }))
                        const chart = hcChartRef.current
                        const axis = chart?.xAxis?.[0]
                        if (axis?.setTitle) {
                          axis.setTitle({ text: next, style: { color: 'var(--app-text)', fontSize: '11px' } }, false)
                          chart?.redraw()
                        } else {
                          chart?.update({ xAxis: { title: { text: next, style: { color: 'var(--app-text)', fontSize: '11px' } } } }, true, false)
                        }
                      }}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <span className="text-slate-400">Y</span>
                    <input
                      type="text"
                      className="w-32 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-[11px] nodrag nowheel"
                      value={axisTitles.y}
                      onChange={(e) => {
                        const next = e.target.value
                        setAxisTitles((prev) => ({ ...prev, y: next }))
                        const chart = hcChartRef.current
                        const axis = chart?.yAxis?.[0]
                        if (axis?.setTitle) {
                          axis.setTitle({ text: next, style: { color: 'var(--app-text)', fontSize: '11px' } }, false)
                          chart?.redraw()
                        } else {
                          chart?.update({ yAxis: { title: { text: next, style: { color: 'var(--app-text)', fontSize: '11px' } } } }, true, false)
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="rounded-md border border-slate-800/60 p-2">
                <div className="mb-1 font-medium">Categories</div>
                <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                  {categories.map((cat, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-5 text-right text-[10px] text-slate-400">{i + 1}</span>
                      <input
                        type="text"
                        className="w-56 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-[11px] nodrag nowheel"
                        value={cat}
                        onChange={(e) => {
                          const chart = hcChartRef.current
                          const nextValue = e.target.value
                          const next = [...categories]
                          next[i] = nextValue
                          setCategories(next)
                          const type = chart?.series?.[0]?.type
                          // Prefer axis.setCategories for immediate updates
                          if (type === 'bar') {
                            const axis = chart?.yAxis?.[0]
                            if (axis?.setCategories) {
                              axis.setCategories(next as any, false)
                              chart?.redraw()
                            } else {
                              chart?.update({ yAxis: { categories: next } }, true, true)
                            }
                          } else {
                            const axis = chart?.xAxis?.[0]
                            if (axis?.setCategories) {
                              axis.setCategories(next as any, false)
                              chart?.redraw()
                            } else {
                              chart?.update({ xAxis: { categories: next } }, true, true)
                            }
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-md border border-slate-800/60 p-2">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium">Values</span>
                  <input
                    type="text"
                    className="w-36 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-[11px] nodrag nowheel"
                    value={seriesName}
                    onChange={(e) => {
                      setSeriesName(e.target.value)
                      const chart = hcChartRef.current
                      chart?.series?.[0]?.update({ name: e.target.value }, false)
                      chart?.redraw()
                    }}
                    placeholder="Series name"
                  />
                </div>
                <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                  {values.map((val, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-5 text-right text-[10px] text-slate-400">{i + 1}</span>
                      <input
                        type="number"
                        className="w-24 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-[11px] nodrag nowheel"
                        value={val}
                        onChange={(e) => {
                          const chart = hcChartRef.current
                          const nextVal = Number(e.target.value)
                          const next = [...values]
                          next[i] = nextVal
                          setValues(next)
                          const series = chart?.series?.[0]
                          // Use setData for reliability across chart types and renders
                          series?.setData(next as any, true, false)
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <div className="pointer-events-none absolute left-2 top-2 z-20">
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-md border border-slate-800/60 bg-[#15161a]/80 px-2 py-1 text-[11px] text-slate-200 shadow-lg">
            <button
              type="button"
              className="rounded-sm px-1 text-slate-300 hover:text-white"
              onClick={(e) => {
                e.stopPropagation()
                setSizeMenuOpen((p) => !p)
              }}
            >
              Size
            </button>
            {sizeMenuOpen && (
              <div className="absolute left-0 top-full mt-1 flex items-center gap-1 rounded-md border border-slate-800/60 bg-[#0f1014]/95 p-1 shadow-xl">
                <button
                  type="button"
                  className="rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 hover:border-indigo-500/60 hover:text-white"
                  onClick={() => {
                    const rect = rootRef.current?.getBoundingClientRect()
                    const width = Math.max(320, Math.round(rect?.width ?? 360))
                    const height = Math.max(240, Math.round((width * 9) / 16))
                    nodeData.onSizeChange?.({ width, height })
                    setSizeMenuOpen(false)
                  }}
                >
                  16:9
                </button>
                <button
                  type="button"
                  className="rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 hover:border-indigo-500/60 hover:text-white"
                  onClick={() => {
                    const rect = rootRef.current?.getBoundingClientRect()
                    const height = Math.max(240, Math.round(rect?.height ?? 360))
                    const width = Math.max(320, Math.round((height * 9) / 16))
                    nodeData.onSizeChange?.({ width, height })
                    setSizeMenuOpen(false)
                  }}
                >
                  9:16
                </button>
                <button
                  type="button"
                  className="rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 hover:border-indigo-500/60 hover:text-white"
                  onClick={() => {
                    const rect = rootRef.current?.getBoundingClientRect()
                    const width = Math.max(320, Math.round(rect?.width ?? 360))
                    const height = Math.max(240, Math.round(width))
                    nodeData.onSizeChange?.({ width, height })
                    setSizeMenuOpen(false)
                  }}
                >
                  1:1
                </button>
                <button
                  type="button"
                  className="rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 hover:border-indigo-500/60 hover:text-white"
                  onClick={() => {
                    const rect = rootRef.current?.getBoundingClientRect()
                    const width = Math.max(320, Math.round(rect?.width ?? 360))
                    const height = Math.max(240, Math.round((width * 3) / 4))
                    nodeData.onSizeChange?.({ width, height })
                    setSizeMenuOpen(false)
                  }}
                >
                  4:3
                </button>
                <button
                  type="button"
                  className="rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 hover:border-indigo-500/60 hover:text-white"
                  onClick={() => {
                    const rect = rootRef.current?.getBoundingClientRect()
                    const height = Math.max(240, Math.round(rect?.height ?? 320))
                    const width = Math.max(320, Math.round((height * 3) / 4))
                    nodeData.onSizeChange?.({ width, height })
                    setSizeMenuOpen(false)
                  }}
                >
                  3:4
                </button>
                <button
                  type="button"
                  className="rounded-md border border-emerald-600 bg-emerald-600/90 px-2 py-1 text-white"
                  onClick={() => {
                    const def = initialSizeRef.current
                    const width = Math.max(320, Math.round(def?.width ?? 640))
                    const height = Math.max(240, Math.round(def?.height ?? 480))
                    nodeData.onSizeChange?.({ width, height })
                    setSizeMenuOpen(false)
                  }}
                >
                  Default
                </button>
                <button
                  type="button"
                  className="rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 hover:border-indigo-500/60 hover:text-white"
                  onClick={(e) => {
                    e.stopPropagation()
                    setCustomOpen((p) => !p)
                  }}
                >
                  Custom
                </button>
                {customOpen && (
                  <div className="ml-2 flex items-center gap-2">
                    <label className="inline-flex items-center gap-1">
                      <span className="text-slate-400">W</span>
                      <input
                        type="number"
                        min={320}
                        className="w-20 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-[11px] text-slate-200"
                        value={customW}
                        onChange={(e) => setCustomW(e.target.value ? Number(e.target.value) : '')}
                      />
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <span className="text-slate-400">H</span>
                      <input
                        type="number"
                        min={240}
                        className="w-20 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-[11px] text-slate-200"
                        value={customH}
                        onChange={(e) => setCustomH(e.target.value ? Number(e.target.value) : '')}
                      />
                    </label>
                    <button
                      type="button"
                      className="rounded-md border border-indigo-600 bg-indigo-600/90 px-2 py-1 text-white"
                      onClick={() => {
                        const rect = rootRef.current?.getBoundingClientRect()
                        const currW = Math.max(320, Math.round(rect?.width ?? 360))
                        const currH = Math.max(240, Math.round(rect?.height ?? 240))
                        const width = Math.max(320, Number(customW || currW))
                        const height = Math.max(240, Number(customH || currH))
                        nodeData.onSizeChange?.({ width, height })
                        setCustomOpen(false)
                        setSizeMenuOpen(false)
                      }}
                    >
                      Apply
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {nodeData.figure ? (
        <div className="h-full w-full overflow-visible rounded-2xl">
          <HighchartsPlot
            figure={nodeData.figure as PlotlyFigure}
            title={nodeData.title}
            chartType={nodeData.chartType}
            axisTitlesOverride={axisTitles}
            categoryLabelsOverride={categories.length ? categories : null}
            animationConfig={nodeData.animationConfig ?? null}
            onChartReady={useCallback((chart: any) => {
              hcChartRef.current = chart
              // Initialize editing state data (axis titles, categories, values)
              try {
                const type = chart?.series?.[0]?.type
                const cats = type === 'bar' ? chart?.yAxis?.[0]?.categories ?? [] : chart?.xAxis?.[0]?.categories ?? []
                const vals = chart?.series?.[0]?.data?.map((p: any) => Number(p?.y ?? 0)) ?? []
                const sx = (chart?.xAxis?.[0] as any)?.axisTitle?.textStr ?? ''
                const sy = (chart?.yAxis?.[0] as any)?.axisTitle?.textStr ?? ''
                setCategories(cats.map((c: any) => String(c ?? '')))
                setValues(vals)
                setAxisTitles({ x: String(sx ?? ''), y: String(sy ?? '') })
                setSeriesName(String(chart?.series?.[0]?.name ?? 'Series'))
              } catch {
                // noop
              }
            }, [])}
          />
        </div>
      ) : (
        <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-slate-800/70 bg-[#111112] p-6 text-center">
          <ImageIcon className="h-8 w-8 text-slate-600" />
        </div>
      )}

      {showDetails && null}

      {false}
    </div>
  )
})
PlotNodeCard.displayName = 'PlotNodeCard'

interface PlotCanvasProps {
  nodes: Node<PlotNodeData>[]
  edges?: Edge<PlotNodeData>[]
  onNodesChange: OnNodesChange<Node<PlotNodeData>>
  onNodeSelect?: NodeMouseHandler<Node<PlotNodeData>>
  onTemplateSelect?: (template: PlotTemplate) => void
}

export const PlotCanvas = ({
  nodes,
  edges = [],
  onNodesChange,
  onNodeSelect,
  onTemplateSelect,
}: PlotCanvasProps) => {
  const [isResizing, setIsResizing] = useState(false)
  const flowRootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const handler = (e: Event) => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      const resizing = (e as any)?.detail?.resizing === true
      setIsResizing(resizing)
    }
    window.addEventListener('xyflow-resize', handler)
    return () => window.removeEventListener('xyflow-resize', handler)
  }, [])

  // Capture pointer events on resize handles early to prevent node drag start
  useEffect(() => {
    const onPointerDown = (ev: PointerEvent) => {
      const target = ev.target as HTMLElement | null
      if (!target) return
      // react-flow resizer handles use class names like 'react-flow__resize-handle'
      const isHandle = !!target.closest('.react-flow__resize-handle')
      if (isHandle) {
        setIsResizing(true)
        ev.stopPropagation()
      }
    }
    const onPointerUp = () => setIsResizing(false)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerUp, true)
    document.addEventListener('pointercancel', onPointerUp, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerUp, true)
      document.removeEventListener('pointercancel', onPointerUp, true)
    }
  }, [])
  return (
    <section ref={flowRootRef} className="relative h-full min-h-[560px] overflow-hidden rounded-3xl border border-slate-800/80 bg-[#111112]">
      {false && (
        <div className="pointer-events-none absolute left-6 top-1/2 z-20 -translate-y-1/2">
          <div className="pointer-events-auto">
            <TemplateToolbar onSelect={onTemplateSelect} />
          </div>
        </div>
      )}

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onNodeClick={(e, n) => {
          const anyEditing = nodes.some((node) => (node.data as any)?.isEditing)
          if (anyEditing) {
            e?.stopPropagation?.()
            e?.preventDefault?.()
            return
          }
          onNodeSelect?.(e, n)
        }}
        nodeTypes={{ plot: PlotNodeCard }}
        panOnScroll={!isResizing && !nodes.some((n) => (n.data as any)?.isEditing)}
        panOnDrag={!isResizing && !nodes.some((n) => (n.data as any)?.isEditing)}
        zoomOnScroll={!isResizing && !nodes.some((n) => (n.data as any)?.isEditing)}
        nodesDraggable={!isResizing && !nodes.some((n) => (n.data as any)?.isEditing)}
        selectNodesOnDrag={!isResizing && !nodes.some((n) => (n.data as any)?.isEditing)}
        onNodeDragStart={(event) => {
          if (isResizing) {
            event?.preventDefault?.()
            event?.stopPropagation?.()
            return false as unknown as void
          }
        }}
        defaultViewport={{ x: 0, y: 0, zoom: 0.85 }}
        proOptions={{ hideAttribution: true }}
        className="bg-transparent"
      >
        <Background gap={24} size={1} />
        <Controls position="bottom-right" />
      </ReactFlow>
    </section>
  )
}
