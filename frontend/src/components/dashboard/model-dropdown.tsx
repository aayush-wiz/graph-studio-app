'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { ModelInfo } from '../../types/api'

interface ModelDropdownProps {
  models: ModelInfo[]
  value: string | null
  onChange: (modelId: string) => void
  disabled?: boolean
}

export const ModelDropdown = ({ models, value, onChange, disabled }: ModelDropdownProps) => {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const selected = useMemo(() => models.find((m) => m.id === value) ?? null, [models, value])

  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as Node
      if (menuRef.current?.contains(t) || buttonRef.current?.contains(t)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  const handleKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setOpen((p) => !p)
    }
  }

  const handleSelect = (id: string) => {
    onChange(id)
    setOpen(false)
  }

  return (
    <div className="flex w-full flex-col gap-1 text-xs text-slate-300">
      <span>Model</span>
      <div className="relative">
        <button
          ref={buttonRef}
          type="button"
          disabled={disabled}
          onClick={() => setOpen((p) => !p)}
          onKeyDown={handleKey}
          className="flex w-full items-center justify-between rounded-2xl border border-slate-800/70 bg-[#111112] px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-indigo-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span className="truncate">{selected?.name ?? selected?.id ?? 'Select a model'}</span>
          <svg className="ml-2 h-4 w-4 shrink-0 text-slate-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
            <path d="M10 6l-6 6h12z" />
          </svg>
        </button>

        {open && (
          <div
            ref={menuRef}
            className="absolute bottom-full left-0 z-50 mb-2 max-h-56 w-full overflow-auto rounded-2xl border border-slate-800/80 bg-[#111112]/98 p-1 shadow-2xl backdrop-blur"
            role="listbox"
          >
            {models.map((m) => {
              const active = m.id === value
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelect(m.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
                    active
                      ? 'bg-indigo-500/15 text-indigo-100'
                      : 'text-slate-200 hover:bg-[#15161a] hover:text-white'
                  }`}
                  role="option"
                  aria-selected={active}
                >
                  <span className="truncate">{m.name ?? m.id}</span>
                  {active && (
                    <svg className="ml-2 h-4 w-4 text-indigo-300" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 111.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
