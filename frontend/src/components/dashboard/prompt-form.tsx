'use client'

import { FormEvent, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'

interface PromptFormValues {
  prompt: string
  chartType?: string
  temperature: number
  datasetHints?: Record<string, unknown> | null
  systemPrompt?: string | null
}

interface PromptFormProps {
  selectedModel: string | null
  onGenerate: (values: PromptFormValues) => Promise<void>
  loading?: boolean
}

export const PromptForm = ({ selectedModel, onGenerate, loading }: PromptFormProps) => {
  const [prompt, setPrompt] = useState('')
  const [chartType, setChartType] = useState('')
  const [temperature, setTemperature] = useState(0.2)
  const [datasetHints, setDatasetHints] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedModel) {
      setError('Select a model before generating a graph.')
      return
    }

    try {
      const parsedHints = datasetHints ? (JSON.parse(datasetHints) as Record<string, unknown>) : null
      setError(null)
      await onGenerate({
        prompt,
        chartType: chartType || undefined,
        temperature,
        datasetHints: parsedHints,
        systemPrompt: systemPrompt || null,
      })
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : 'Failed to parse dataset hints JSON')
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-slate-800/80 bg-[#111112]/70 p-4">
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-200">Describe Your Visualization</h2>
        <span className="text-xs text-slate-500">Model: {selectedModel ?? 'Select a model'}</span>
      </header>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <label className="flex flex-col gap-2 text-sm text-slate-200">
          Prompt
          <textarea
            className="min-h-[120px] rounded-lg border border-slate-800 bg-[#111112] px-3 py-2 text-sm text-white outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
            placeholder="Describe the dataset, relationships, and insights you want to visualize..."
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            required
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-2 text-sm text-slate-200">
            Chart Type (optional)
            <input
              className="rounded-lg border border-slate-800 bg-[#111112] px-3 py-2 text-sm text-white outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
              placeholder="e.g. heatmap, stacked-bar, scatter"
              value={chartType}
              onChange={(event) => setChartType(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm text-slate-200">
            Temperature ({temperature.toFixed(2)})
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
              className="accent-indigo-500"
            />
          </label>
        </div>
        <label className="flex flex-col gap-2 text-sm text-slate-200">
          Dataset Hints JSON (optional)
          <textarea
            className="min-h-[80px] rounded-lg border border-slate-800 bg-[#111112] px-3 py-2 text-sm text-white outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
            placeholder='{"columns": ["category", "value"], "sample": [["A", 10], ["B", 18]]}'
            value={datasetHints}
            onChange={(event) => setDatasetHints(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm text-slate-200">
          System Prompt Override (optional)
          <textarea
            className="min-h-[80px] rounded-lg border border-slate-800 bg-[#111112] px-3 py-2 text-sm text-white outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
            placeholder="Provide advanced instructions for the model"
            value={systemPrompt}
            onChange={(event) => setSystemPrompt(event.target.value)}
          />
        </label>
        {error && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-sm text-red-200">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-indigo-500/60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Generate Graph
        </button>
      </form>
    </section>
  )
}

export type { PromptFormValues }
