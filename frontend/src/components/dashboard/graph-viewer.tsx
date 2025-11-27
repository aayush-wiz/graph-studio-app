/* eslint-disable react-hooks/set-state-in-effect */
'use client'

import dynamic from 'next/dynamic'
import React, { useEffect, useMemo, useState } from 'react'
import type { Config, Data, Layout } from 'plotly.js-basic-dist'
import type { PlotlyHTMLElement } from 'plotly.js-basic-dist'
import { AlertTriangle, Check, PencilLine } from 'lucide-react'

import type { PlotlyFigure } from '../../types/api'

const Plot = dynamic(() => import('react-plotly.js'), { ssr: false }) as unknown as React.ComponentType<any>

interface GraphViewerProps {
  figure: PlotlyFigure | null
  summary?: string | null
  editable?: boolean
  onFigureChange?: (figure: PlotlyFigure) => void
  onGraphReady?: (graph: PlotlyHTMLElement | null) => void
}

export const GraphViewer = ({ figure, summary, editable, onFigureChange, onGraphReady }: GraphViewerProps) => {
  const [jsonDraft, setJsonDraft] = useState('')
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [showEditor, setShowEditor] = useState(false)

  useEffect(() => {
    if (!figure) {
      setJsonDraft('')
      return
    }
    setJsonDraft(JSON.stringify(figure, null, 2))
    setJsonError(null)
  }, [figure])

  const config: Partial<Config> = useMemo(() => ({
    responsive: true,
    editable,
    displaylogo: false,
    modeBarButtonsToRemove: ['lasso2d', 'select2d'],
    toImageButtonOptions: {
      format: 'png',
      filename: 'graph-studio-visualization',
    },
  }), [editable])

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonDraft) as PlotlyFigure
      setJsonError(null)
      onFigureChange?.({
        data: parsed.data ?? [],
        layout: parsed.layout ?? {},
        frames: parsed.frames ?? undefined,
        config: parsed.config ?? undefined,
      })
    } catch (error) {
      setJsonError(error instanceof Error ? error.message : 'Invalid JSON structure')
    }
  }

  return (
    <section className="flex h-full flex-col gap-3 rounded-xl border panel-border panel-bg p-4">
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Graph Preview</h2>
        {editable && (
          <button
            type="button"
            onClick={() => setShowEditor((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg border panel-border px-3 py-1 text-xs font-medium transition hover:border-indigo-500"
          >
            <PencilLine className="h-3.5 w-3.5" />
            {showEditor ? 'Hide JSON' : 'Edit JSON'}
          </button>
        )}
      </header>
      <div className="flex-1 overflow-hidden rounded-lg border panel-border panel-bg">
        {figure ? (
          <Plot
            data={figure.data as Data[]}
            layout={figure.layout as Partial<Layout>}
            frames={figure.frames as Partial<Data>[] | undefined}
            config={config}
            style={{ width: '100%', height: '100%' }}
            onInitialized={(_: any, graph: any) => onGraphReady?.(graph as PlotlyHTMLElement)}
            onUpdate={(_: any, graph: any) => onGraphReady?.(graph as PlotlyHTMLElement)}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
            <AlertTriangle className="h-6 w-6" />
            <p>Generate a graph to preview and edit it here.</p>
          </div>
        )}
      </div>
      {summary && (
        <p className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-3 text-sm">{summary}</p>
      )}
      {showEditor && (
        <div className="flex flex-col gap-2">
          <textarea
            className="min-h-[160px] rounded-lg border panel-border panel-bg px-3 py-2 text-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
            value={jsonDraft}
            onChange={(event) => setJsonDraft(event.target.value)}
          />
          <div className="flex items-center justify-between text-xs">
            {jsonError ? (
              <span className="flex items-center gap-2 text-red-300">
                <AlertTriangle className="h-3.5 w-3.5" /> {jsonError}
              </span>
            ) : (
              <span className="flex items-center gap-2 text-slate-500">
                <Check className="h-3.5 w-3.5" /> JSON editor ready
              </span>
            )}
            <button
              type="button"
              className="rounded-lg bg-indigo-500 px-3 py-1 text-xs font-semibold text-white transition hover:bg-indigo-400"
              onClick={handleApplyJson}
            >
              Apply Changes
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

export default GraphViewer
