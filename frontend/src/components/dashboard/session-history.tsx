'use client'

import { Clock, ListTree } from 'lucide-react'

import type { SessionEvent } from '../../types/api'

interface SessionHistoryProps {
  events: SessionEvent[]
  loading?: boolean
}

export const SessionHistory = ({ events, loading }: SessionHistoryProps) => {
  return (
    <section className="flex h-full flex-col gap-3 rounded-xl border border-slate-800/80 bg-[#111112]/70 p-4">
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-200">Session Activity</h2>
        <span className="text-xs text-slate-500">Recent actions</span>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {loading && (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">Loading…</div>
        )}
        {events.map((event) => (
          <div key={event.id} className="rounded-lg border border-slate-800 bg-[#111112]/80 p-3">
            <div className="flex items-center justify-between text-xs uppercase tracking-wide text-slate-400">
              <span>{event.operation.replace('_', ' ')}</span>
              <span className="flex items-center gap-1 text-slate-500">
                <Clock className="h-3 w-3" /> {new Date(event.created_at).toLocaleTimeString()}
              </span>
            </div>
            {event.prompt && <p className="mt-2 text-sm text-slate-300">{event.prompt}</p>}
            {event.metadata && (
              <pre className="mt-2 max-h-24 overflow-auto rounded-lg bg-[#111112]/90 p-2 text-[11px] text-slate-400">
                {JSON.stringify(event.metadata, null, 2)}
              </pre>
            )}
            {event.graph_id && <p className="mt-2 text-[11px] text-slate-500">Graph ID: {event.graph_id}</p>}
          </div>
        ))}
        {!loading && !events.length && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
            <ListTree className="h-6 w-6" />
            <p>No activity yet.</p>
          </div>
        )}
      </div>
    </section>
  )
}

