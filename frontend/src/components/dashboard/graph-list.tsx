'use client'

import { ConfirmDialog } from './modals'
import { useState } from 'react'
import { Calendar, Trash2 } from 'lucide-react'

import type { Graph } from '../../types/api'

interface GraphListProps {
  graphs: Graph[]
  selectedGraphId: string | null
  onSelect: (graph: Graph) => void
  onDelete: (graph: Graph) => Promise<void>
  loading?: boolean
}

export const GraphList = ({ graphs, selectedGraphId, onSelect, onDelete, loading }: GraphListProps) => {
  const [pendingDelete, setPendingDelete] = useState<Graph | null>(null)

  return (
    <section className="flex h-full flex-col gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-4">
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-200">Saved Graphs</h2>
        <span className="text-xs text-slate-500">{graphs.length} saved</span>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {loading && <p className="text-center text-sm text-slate-500">Loading…</p>}
        {graphs.map((graph) => {
          const isSelected = graph.id === selectedGraphId
          return (
            <div
              key={graph.id}
              className={`group rounded-lg border p-3 transition ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-500/10 text-white'
                  : 'border-slate-800 bg-transparent text-slate-300 hover:border-indigo-500/50 hover:bg-indigo-500/5'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(graph)}
                className="flex w-full flex-col text-left"
              >
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span>{graph.title}</span>
                  <span className="text-xs uppercase tracking-wide text-indigo-300">{graph.chart_type}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400 line-clamp-2">{graph.description ?? 'No description provided.'}</p>
                <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
                  <Calendar className="h-3 w-3" />
                  Updated {new Date(graph.updated_at).toLocaleString()}
                </div>
              </button>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-slate-500">Model: {graph.model}</span>
                <button
                  type="button"
                  onClick={() => setPendingDelete(graph)}
                  className="hidden items-center gap-1 rounded-md border border-red-500/50 px-2 py-1 text-[11px] font-medium text-red-300 transition hover:bg-red-500/20 group-hover:flex"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              </div>
            </div>
          )
        })}
        {!graphs.length && <p className="text-center text-sm text-slate-500">No graphs saved yet.</p>}
      </div>
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete graph?"
        description="This action cannot be undone. The graph will be removed from your workspace permanently."
        confirmLabel="Delete"
        confirmTone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (pendingDelete) {
            await onDelete(pendingDelete)
            setPendingDelete(null)
          }
        }}
      />
    </section>
  )
}

