'use client'

import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'

import type { ModelInfo } from '../../types/api'

interface ModelSelectorProps {
  models: ModelInfo[]
  selectedModel: string | null
  onSelect: (modelId: string) => void
  loading?: boolean
}

export const ModelSelector = ({ models, selectedModel, onSelect, loading }: ModelSelectorProps) => {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    if (!query) return models
    const lowered = query.toLowerCase()
    return models.filter((model) =>
      [model.id, model.name, model.provider].some((value) => value?.toLowerCase().includes(lowered)),
    )
  }, [models, query])

  return (
    <section className="flex h-full flex-col gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-4">
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-200">OpenRouter Models</h2>
        {loading && <span className="text-xs text-slate-500">Refreshing...</span>}
      </header>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
          placeholder="Search models"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {filtered.map((model) => {
          const isSelected = model.id === selectedModel
          return (
            <button
              key={model.id}
              type="button"
              onClick={() => onSelect(model.id)}
              className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-500/10 text-white'
                  : 'border-slate-800 bg-transparent text-slate-300 hover:border-indigo-500/60 hover:bg-indigo-500/5'
              }`}
            >
              <div className="flex items-center justify-between text-sm font-medium">
                <span>{model.name ?? model.id}</span>
                {isSelected && <Check className="h-4 w-4" />}
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{model.description ?? 'No description provided.'}</p>
              {model.provider && <p className="mt-1 text-xs text-slate-500">Provider: {model.provider}</p>}
            </button>
          )
        })}
        {!filtered.length && <p className="text-center text-sm text-slate-500">No models match your search.</p>}
      </div>
    </section>
  )
}
