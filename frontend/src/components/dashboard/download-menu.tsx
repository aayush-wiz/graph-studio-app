'use client'
import type { PlotlyHTMLElement } from 'plotly.js-basic-dist'
import { Download, FileJson, ImageDown } from 'lucide-react'
import clsx from 'clsx'

import type { PlotlyFigure } from '../../types/api'

interface DownloadMenuProps {
  figure: PlotlyFigure | null
  graphElement: PlotlyHTMLElement | null
  filename: string
}

export const DownloadMenu = ({ figure, graphElement, filename }: DownloadMenuProps) => {
  const safeName = filename ? filename.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'graph-studio-export'
  const isLight = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light'

  const downloadImage = async (format: 'png' | 'svg') => {
    if (!graphElement) return
    const Plotly = (await import('plotly.js-basic-dist')).default as any
    const dataUrl = await Plotly.toImage(graphElement, { format, filename: safeName })
    const link = document.createElement('a')
    link.href = dataUrl
    link.download = `${safeName}.${format}`
    link.click()
  }

  const downloadJson = () => {
    if (!figure) return
    const blob = new Blob([JSON.stringify(figure, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${safeName}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section
      className={clsx(
        'flex items-center justify-between gap-3 rounded-xl p-4 text-sm',
        isLight ? 'border border-gray-200 bg-gray-100 text-black' : 'border border-slate-800/80 bg-slate-900/60 text-slate-200',
      )}
    >
      <div>
        <h2 className={clsx('text-sm font-semibold', isLight ? 'text-black' : 'text-slate-200')}>Export & Share</h2>
        <p className={clsx('text-xs', isLight ? 'text-black/70' : 'text-slate-400')}>Download the current visualization as an image or JSON spec.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void downloadImage('png')}
          disabled={!graphElement}
          className={clsx(
            'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed',
            isLight
              ? 'border-gray-300 bg-gray-100 text-black hover:bg-gray-200 hover:text-black disabled:border-gray-200 disabled:text-black/40'
              : 'border-slate-800 text-slate-200 hover:border-indigo-500 hover:text-white disabled:border-slate-800 disabled:text-slate-600',
          )}
        >
          <ImageDown className="h-4 w-4" /> PNG
        </button>
        <button
          type="button"
          onClick={() => void downloadImage('svg')}
          disabled={!graphElement}
          className={clsx(
            'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed',
            isLight
              ? 'border-gray-300 bg-gray-100 text-black hover:bg-gray-200 hover:text-black disabled:border-gray-200 disabled:text-black/40'
              : 'border-slate-800 text-slate-200 hover:border-indigo-500 hover:text-white disabled:border-slate-800 disabled:text-slate-600',
          )}
        >
          <Download className="h-4 w-4" /> SVG
        </button>
        <button
          type="button"
          onClick={downloadJson}
          disabled={!figure}
          className={clsx(
            'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed',
            isLight
              ? 'border-gray-300 bg-gray-100 text-black hover:bg-gray-200 hover:text-black disabled:border-gray-200 disabled:text-black/40'
              : 'border-slate-800 text-slate-200 hover:border-indigo-500 hover:text-white disabled:border-slate-800 disabled:text-slate-600',
          )}
        >
          <FileJson className="h-4 w-4" /> JSON
        </button>
      </div>
    </section>
  )
}

