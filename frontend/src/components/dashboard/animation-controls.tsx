'use client'

import { FormEvent, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, Plus, Radio, Trash2 } from 'lucide-react'

import type { AnimationPreset, AnimationPresetCreate } from '../../types/api'
import { ConfirmDialog } from './modals'

const DEFAULT_PRESET_IDS = new Set(['pulse', 'sweep', 'heatwave'])

interface AnimationControlsProps {
  presets: AnimationPreset[]
  selectedPresetId: string | null
  isAnimating: boolean
  onSelectPreset: (presetId: string) => void
  onToggleAnimation: (shouldAnimate: boolean) => void
  onCreatePreset?: (preset: AnimationPresetCreate) => Promise<void>
  onDeletePreset?: (presetId: string) => Promise<void>
  loading?: boolean
}

export const AnimationControls = ({
  presets,
  selectedPresetId,
  isAnimating,
  onSelectPreset,
  onToggleAnimation,
  onCreatePreset,
  onDeletePreset,
  loading,
}: AnimationControlsProps) => {
  const [showCreate, setShowCreate] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [formState, setFormState] = useState<AnimationPresetCreate>({
    name: '',
    description: '',
    category: 'custom',
    properties: { duration: 1500, easing: 'easeInOut' },
  })
  const [savingPreset, setSavingPreset] = useState(false)

  const selectedPreset = useMemo(
    () => presets.find((preset) => preset.id === selectedPresetId) ?? null,
    [presets, selectedPresetId],
  )

  const handleCreatePreset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!onCreatePreset) return
    setSavingPreset(true)
    try {
      await onCreatePreset(formState)
      setShowCreate(false)
      setFormState({ name: '', description: '', category: 'custom', properties: { duration: 1500, easing: 'easeInOut' } })
    } finally {
      setSavingPreset(false)
    }
  }

  return (
    <section className="flex h-full flex-col gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-4">
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-200">Animation Controls</h2>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 px-2 py-1 text-[11px] text-slate-300 transition hover:border-indigo-500 hover:text-white"
          >
            <Plus className="h-3 w-3" /> New preset
          </button>
        </div>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {presets.map((preset) => {
          const isSelected = preset.id === selectedPresetId
          const deletable = !DEFAULT_PRESET_IDS.has(preset.id)
          return (
            <div
              key={preset.id}
              className={`rounded-lg border p-3 transition ${
                isSelected
                  ? 'border-emerald-500 bg-emerald-500/10 text-white'
                  : 'border-slate-800 bg-transparent text-slate-300 hover:border-emerald-500/50 hover:bg-emerald-500/5'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className="flex w-full items-start justify-between text-left"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Radio className="h-3.5 w-3.5" /> {preset.name}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{preset.description}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-wide text-emerald-300">{preset.category}</p>
                </div>
              </button>
              {deletable && onDeletePreset && (
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(preset.id)}
                  className="mt-2 inline-flex items-center gap-1 rounded-md border border-red-500/50 px-2 py-1 text-[11px] text-red-300 transition hover:bg-red-500/20"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              )}
            </div>
          )
        })}
        {!presets.length && <p className="text-center text-sm text-slate-500">No presets available.</p>}
      </div>
      <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-sm">
        <div>
          <p className="font-semibold text-slate-200">{selectedPreset?.name ?? 'Select a preset'}</p>
          <p className="text-xs text-slate-400">{isAnimating ? 'Animation running' : 'Animation paused'}</p>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={() => onToggleAnimation(!isAnimating)}
          disabled={!selectedPreset}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            isAnimating ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
          } disabled:cursor-not-allowed disabled:bg-slate-700/60 disabled:text-slate-400`}
        >
          {isAnimating ? 'Stop' : 'Animate'}
        </motion.button>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleCreatePreset}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
          >
            <header>
              <h3 className="text-lg font-semibold text-white">Create Animation Preset</h3>
              <p className="mt-1 text-sm text-slate-400">Define animation metadata and Framer Motion properties.</p>
            </header>
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              Name
              <input
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"
                value={formState.name}
                required
                onChange={(event) => setFormState((prev) => ({ ...prev, name: event.target.value }))}
              />
            </label>
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              Description
              <textarea
                className="min-h-[80px] rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"
                value={formState.description}
                required
                onChange={(event) => setFormState((prev) => ({ ...prev, description: event.target.value }))}
              />
            </label>
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              Category
              <input
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"
                value={formState.category}
                onChange={(event) => setFormState((prev) => ({ ...prev, category: event.target.value }))}
              />
            </label>
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              Properties JSON
              <textarea
                className="min-h-[120px] rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"
                value={JSON.stringify(formState.properties, null, 2)}
                onChange={(event) => {
                  try {
                    const parsed = JSON.parse(event.target.value)
                    setFormState((prev) => ({ ...prev, properties: parsed }))
                  } catch (error) {
                    console.error('Invalid JSON', error)
                  }
                }}
              />
            </label>
            <div className="flex justify-end gap-3 text-sm">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-slate-300 transition hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPreset}
                className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-500/60"
              >
                {savingPreset ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Preset'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title="Delete preset?"
        description="Custom animation presets can be removed at any time. This change is permanent."
        confirmLabel="Delete"
        confirmTone="danger"
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={async () => {
          if (pendingDeleteId && onDeletePreset) {
            await onDeletePreset(pendingDeleteId)
            setPendingDeleteId(null)
          }
        }}
      />
    </section>
  )
}
