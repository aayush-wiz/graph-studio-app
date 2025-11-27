'use client'

import { useMemo, useEffect, useRef, useState, useCallback } from 'react'
import clsx from 'clsx'
import Highcharts from 'highcharts/highstock'
import exportingModule from 'highcharts/modules/exporting'
import offlineExportingModule from 'highcharts/modules/offline-exporting'
import exportDataModule from 'highcharts/modules/export-data'
import accessibilityModule from 'highcharts/modules/accessibility'
import heatmapModule from 'highcharts/modules/heatmap'
import draggablePointsModule from 'highcharts/modules/draggable-points'
// Core extensions (required for many chart types)
// highcharts-more includes: gauge, bubble, polar, boxplot, errorbar, waterfall, etc.
// Note: gauge module was merged into highcharts-more, so we don't import it separately
// Only import modules that are confirmed to exist - others will be loaded dynamically if needed

import HighchartsReact from 'highcharts-react-official'
import type { PlotlyFigure } from '../../types/api'
import { applyHighchartsAnimation } from '../../lib/chart-animations'
import type { ChartAnimationConfig } from '../../lib/chart-animations'

let modulesInitialized = false
const runModule = (mod: any) => {
  if (typeof mod === 'function') {
    mod(Highcharts)
  } else if (mod && typeof mod.default === 'function') {
    mod.default(Highcharts)
  }
}

let modulesLoadingPromise: Promise<void> | null = null

const ensureHighchartsModules = () => {
  if (modulesInitialized || typeof window === 'undefined') return
  
  // Always load core modules synchronously
  runModule(exportingModule)
  runModule(offlineExportingModule)
  runModule(exportDataModule)
  runModule(accessibilityModule)
  runModule(heatmapModule)
  runModule(draggablePointsModule)
  
  // Load optional modules asynchronously but ensure they're loaded before charts render
  if (!modulesLoadingPromise && typeof window !== 'undefined') {
    modulesLoadingPromise = Promise.all([
      // Load highcharts-more (includes gauge, bubble, boxplot, errorbar, waterfall)
      import('highcharts/highcharts-more')
        .then((module) => {
          runModule(module.default || module)
        })
        .catch(() => {}),
      
      // Load histogram-bellcurve first (commonly needed)
      import('highcharts/modules/histogram-bellcurve')
        .then((module) => {
          runModule(module.default || module)
        })
        .catch(() => {}),
      
      // Load other optional modules (only modules that actually exist in the package)
      import('highcharts/highcharts-3d').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/sankey').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/dependency-wheel').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/networkgraph').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/organization').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/timeline').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/xrange').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/streamgraph').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/treemap').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/sunburst').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/solid-gauge').then(m => runModule(m.default || m)).catch(() => {}),
      import('highcharts/modules/funnel').then(m => runModule(m.default || m)).catch(() => {}),
      // Note: pyramid is part of highcharts-more, not a separate module
      // pyramid3d exists but requires 3D module
      // Note: packedbubble is part of highcharts-more, not a separate module
      import('highcharts/modules/vector').then(m => runModule(m.default || m)).catch(() => {}),
      // bellcurve is part of histogram-bellcurve module (already loaded above)
    ]).then(() => {
      modulesInitialized = true
    }).catch(() => {
      modulesInitialized = true
    })
  }
  
  // Mark as initialized immediately so we don't block, but modules will load in background
  if (!modulesLoadingPromise) {
    modulesInitialized = true
  }
}

type HeatmapTooltipContext = {
  point?: (Highcharts.Point & { value?: number; color?: string })
}

// Modules will be initialized inside the component to respect React's Rules of Hooks

type AxisTitlesOverride = {
  x?: string
  y?: string
}

type StyleOverrides = {
  titleText?: string
  titleColor?: string
  axisLabelColor?: string
  axisTitleColor?: string
  backgroundColor?: string
}

type Props = {
  figure: PlotlyFigure
  title?: string
  chartType?: string | null
  onChartReady?: (chart: Highcharts.Chart) => void
  axisTitlesOverride?: AxisTitlesOverride | null
  categoryLabelsOverride?: string[] | null
  interactive?: boolean
  className?: string
  styleOverrides?: StyleOverrides | null
  animationConfig?: ChartAnimationConfig | null
}

type HighchartsChartType =
  | 'line' | 'spline' | 'area' | 'areaspline' | 'column' | 'bar' | 'pie' | 'scatter'
  | 'bubble' | 'packedbubble' | 'boxplot' | 'errorbar' | 'waterfall' | 'funnel' | 'pyramid' | 'histogram' | 'bellcurve'
  | 'candlestick' | 'ohlc' | 'heikinashi' | 'flags' | 'vbp'
  | 'gauge' | 'solidgauge'
  | 'treemap' | 'sunburst' | 'icicle' | 'treegraph'
  | 'networkgraph' | 'sankey' | 'dependencywheel' | 'organization' | 'arcdiagram'
  | 'timeline' | 'xrange' | 'streamgraph' | 'vector'
  | 'heatmap'

function normalizeChartType(input?: string | null): HighchartsChartType {
  if (!input) return 'line'
  const normalized = input.toString().toLowerCase().replace(/[\s_-]+/g, '')
  
  // Heat & Tree charts
  if (normalized.includes('heatmap')) return 'heatmap'
  if (normalized.includes('treemap') || (normalized.includes('tree') && !normalized.includes('graph'))) return 'treemap'
  if (normalized.includes('sunburst')) return 'sunburst'
  if (normalized.includes('icicle')) return 'icicle'
  if (normalized.includes('treegraph')) return 'treegraph'
  
  // Network & Relationship
  if (normalized.includes('sankey')) return 'sankey'
  if (normalized.includes('dependencywheel') || normalized.includes('dependency')) return 'dependencywheel'
  if (normalized.includes('networkgraph') || normalized.includes('network')) return 'networkgraph'
  if (normalized.includes('organization') || normalized.includes('org')) return 'organization'
  if (normalized.includes('arcdiagram') || normalized.includes('arc')) return 'arcdiagram'
  
  // Timeline & Special
  if (normalized.includes('timeline')) return 'timeline'
  if (normalized.includes('xrange') || normalized.includes('gantt')) return 'xrange'
  if (normalized.includes('streamgraph') || normalized.includes('stream')) return 'streamgraph'
  if (normalized.includes('vector')) return 'vector'
  
  // Polar/Radial
  if (normalized.includes('solidgauge') || (normalized.includes('gauge') && normalized.includes('solid'))) return 'solidgauge'
  if (normalized.includes('gauge')) return 'gauge'
  
  // Funnel & Pyramid
  if (normalized.includes('funnel')) return 'funnel'
  if (normalized.includes('pyramid')) return 'pyramid'
  
  // Statistical & Advanced
  if (normalized.includes('packedbubble') || normalized.includes('packed')) return 'packedbubble'
  if (normalized.includes('bubble')) return 'bubble'
  if (normalized.includes('boxplot') || normalized.includes('box')) return 'boxplot'
  if (normalized.includes('errorbar') || normalized.includes('error')) return 'errorbar'
  if (normalized.includes('waterfall')) return 'waterfall'
  if (normalized.includes('histogram')) return 'histogram'
  if (normalized.includes('bellcurve') || normalized.includes('bell')) return 'bellcurve'
  
  // Financial/Stock
  if (normalized.includes('candlestick') || normalized.includes('candle')) return 'candlestick'
  if (normalized.includes('ohlc')) return 'ohlc'
  if (normalized.includes('heikinashi') || normalized.includes('heikin')) return 'heikinashi'
  if (normalized.includes('flags')) return 'flags'
  if (normalized.includes('vbp') || (normalized.includes('volume') && normalized.includes('price'))) return 'vbp'
  
  // Basic charts
  if (normalized === 'pie' || normalized === 'donut' || normalized === 'doughnut') return 'pie'
  if (normalized === 'scatter') return 'scatter'
  if (normalized === 'bar' || normalized === 'column') return normalized === 'bar' ? 'bar' : 'column'
  if (normalized === 'spline') return 'spline'
  if (normalized === 'area') return 'area'
  if (normalized === 'areaspline') return 'areaspline'
  if (normalized === 'line') return 'line'
  
  // Default fallback
  return 'line'
}

function plotlyToHighchartsOptions(
  figure: PlotlyFigure,
  title?: string,
  chartType?: string | null,
  styleOverrides?: StyleOverrides | null,
): Highcharts.Options {
  // Resolve theme-aware text color from CSS variable
  let appTextColor = '#f8fafc'
  let panelBgColor = '#15161a'
  let panelBorderColor = '#334155'
  let isLight = false
  try {
    const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null
    const v = cs?.getPropertyValue('--app-text')?.trim()
    if (v) appTextColor = v
    const bg = cs?.getPropertyValue('--panel-bg')?.trim()
    if (bg) panelBgColor = bg
    const border = cs?.getPropertyValue('--panel-border')?.trim()
    if (border) panelBorderColor = border
    const themeAttr = typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : null
    isLight = themeAttr === 'light'
  } catch {
    // noop
  }
  // Force solid black text in light theme for readability
  if (isLight) {
    appTextColor = '#000000'
  }
  const traces = Array.isArray(figure.data) ? (figure.data as any[]) : []
  const primary = traces[0] ?? {}
  const resolvedType = normalizeChartType((chartType ?? (primary as any).type ?? 'line') as string)
  const orientation: 'h' | 'v' = ((primary as any).orientation === 'h' ? 'h' : 'v') as 'h' | 'v'
  const isBar = (resolvedType === 'bar' || resolvedType === 'column') && orientation === 'h'

  // Resolve categories, prioritizing trace order to keep values aligned.
  const resolveCategories = (): string[] => {
    const traceLabelsRaw = (orientation === 'h' ? (primary as any).y : (primary as any).x) as any[]
    const traceLabels = Array.isArray(traceLabelsRaw) ? traceLabelsRaw.map((v) => String(v ?? '')) : []

    const axis = orientation === 'h' ? (figure.layout?.yaxis as any) : (figure.layout?.xaxis as any)
    const ticktext = Array.isArray(axis?.ticktext) ? axis.ticktext : null
    const tickvals = Array.isArray(axis?.tickvals) ? axis.tickvals : null
    const categoryarray = Array.isArray(axis?.categoryarray) ? axis.categoryarray : null

    // If tickvals and ticktext exist, map trace labels to ticktext via tickvals
    if (ticktext && tickvals && ticktext.length === tickvals.length && traceLabels.length) {
      const indexMap = new Map<string, number>()
      tickvals.forEach((v: any, i: number) => indexMap.set(String(v ?? ''), i))
      const mapped = traceLabels.map((label) => {
        const idx = indexMap.get(String(label))
        return typeof idx === 'number' ? String(ticktext[idx] ?? label) : String(label)
      })
      return mapped
    }

    // If categoryarray and ticktext exist, map by categoryarray order
    if (ticktext && categoryarray && ticktext.length === categoryarray.length && traceLabels.length) {
      const indexMap = new Map<string, number>()
      categoryarray.forEach((v: any, i: number) => indexMap.set(String(v ?? ''), i))
      const mapped = traceLabels.map((label) => {
        const idx = indexMap.get(String(label))
        return typeof idx === 'number' ? String(ticktext[idx] ?? label) : String(label)
      })
      return mapped
    }

    // If ticktext length matches trace length, assume same order and use ticktext
    if (ticktext && traceLabels.length && ticktext.length === traceLabels.length) {
      return ticktext.map((v: any) => String(v ?? ''))
    }

    // Otherwise, prefer trace labels to keep alignment with values
    if (traceLabels.length) return traceLabels

    // Fallbacks: labels/text on the trace
    const alt = (primary as any).labels ?? (primary as any).text
    return Array.isArray(alt) ? alt.map((v: any) => String(v ?? '')) : []
  }

  // Determine chart type for Highcharts
  const getChartType = (): string => {
    if (resolvedType === 'bar' || resolvedType === 'column') {
      return orientation === 'h' ? 'bar' : 'column'
    }
    // Histogram needs special handling - it's a series type, not a chart type
    if (resolvedType === 'histogram') {
      return 'column' // Histogram uses column chart as base
    }
    // Map all other types directly
    return resolvedType
  }

  const base: Highcharts.Options = {
    chart: {
      type: getChartType() as any,
      backgroundColor: isLight ? panelBgColor : styleOverrides?.backgroundColor ?? 'transparent',
      plotBackgroundColor: isLight ? panelBgColor : styleOverrides?.backgroundColor ?? 'transparent',
      reflow: true,
    },
    // Chart title can be provided via overrides; default hidden.
    title: {
      text:
        typeof styleOverrides?.titleText === 'string' && styleOverrides.titleText.trim().length
          ? styleOverrides.titleText.trim()
          : undefined,
      style: {
        color: isLight ? '#000000' : (styleOverrides?.titleColor ?? appTextColor),
        fontSize: '16px',
        fontWeight: '600',
      },
    },
    legend: { enabled: false },
    credits: { enabled: false },
    tooltip: { shared: true },
    exporting: { enabled: true },
    colors: (figure.layout?.colorway as any) ?? ['#60a5fa', '#34d399', '#f472b6', '#f59e0b', '#a78bfa'],
    plotOptions: {
      series: {
        animation: false,
        states: { inactive: { opacity: 1 } },
        point: {
          events: {}, // filled by component via callback
        },
      },
      column: { colorByPoint: true, pointPadding: 0.04, groupPadding: 0.04 },
      bar: { colorByPoint: true, pointPadding: 0.04, groupPadding: 0.04 },
    },
  }

  // Pie chart
  if (resolvedType === 'pie') {
    const labels = ((primary as any).labels ?? (primary as any).x ?? []) as any[]
    const values = ((primary as any).values ?? (primary as any).y ?? []) as number[]
    const data = labels.map((label, i) => ({ name: String(label ?? ''), y: Number(values[i] ?? 0) }))
    base.series = [{ type: 'pie', name: (primary as any).name ?? 'Series', data }]
    return base
  }

  // Gauge charts
  if (resolvedType === 'gauge' || resolvedType === 'solidgauge') {
    const value = Array.isArray((primary as any).y) ? Number((primary as any).y[0] ?? 0) : Number((primary as any).value ?? 0)
    const min = Number((primary as any).min ?? (figure.layout?.yaxis as any)?.min ?? 0)
    const max = Number((primary as any).max ?? (figure.layout?.yaxis as any)?.max ?? 100)
    base.series = [{
      type: resolvedType,
      name: (primary as any).name ?? 'Value',
      data: [value],
      dataLabels: {
        enabled: true,
        format: '{y}',
        style: { color: appTextColor },
      },
    } as Highcharts.SeriesOptionsType]
    base.yAxis = {
      min,
      max,
      title: { text: undefined },
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    return base
  }

  // Bubble chart
  if (resolvedType === 'bubble') {
    const x = Array.isArray((primary as any).x) ? (primary as any).x.map((v: any) => Number(v ?? 0)) : []
    const y = Array.isArray((primary as any).y) ? (primary as any).y.map((v: any) => Number(v ?? 0)) : []
    const z = Array.isArray((primary as any).z) ? (primary as any).z.map((v: any) => Number(v ?? 0)) : []
    const data = x.map((xVal: number, i: number) => [xVal, y[i] ?? 0, z[i] ?? 0])
    base.series = [{
      type: 'bubble',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Sankey diagram
  if (resolvedType === 'sankey') {
    const nodes = Array.isArray((primary as any).node) ? (primary as any).node : []
    const links = Array.isArray((primary as any).link) ? (primary as any).link : []
    base.series = [{
      type: 'sankey',
      keys: ['from', 'to', 'weight'],
      data: links.map((link: any) => [
        String(link.source ?? link.from ?? ''),
        String(link.target ?? link.to ?? ''),
        Number(link.value ?? link.weight ?? 0),
      ]),
      nodes: nodes.map((node: any) => ({
        id: String(node.id ?? node.name ?? ''),
        name: String(node.name ?? node.label ?? node.id ?? ''),
      })),
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Treemap
  if (resolvedType === 'treemap') {
    const labels = Array.isArray((primary as any).labels) ? (primary as any).labels : []
    const parents = Array.isArray((primary as any).parents) ? (primary as any).parents : []
    const values = Array.isArray((primary as any).values) ? (primary as any).values : []
    const data = labels.map((label: any, i: number) => ({
      name: String(label ?? ''),
      parent: String(parents[i] ?? ''),
      value: Number(values[i] ?? 0),
    }))
    base.series = [{
      type: 'treemap',
      data,
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Waterfall chart
  if (resolvedType === 'waterfall') {
    const categories = resolveCategories()
    const values = Array.isArray((primary as any).y) ? (primary as any).y.map((v: any) => Number(v ?? 0)) : []
    const data = values.map((val: number, i: number) => ({
      name: categories[i] ?? String(i),
      y: val,
    }))
    base.series = [{
      type: 'waterfall',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Funnel chart
  if (resolvedType === 'funnel') {
    const labels = Array.isArray((primary as any).labels) ? (primary as any).labels : resolveCategories()
    const values = Array.isArray((primary as any).values) ? (primary as any).values : Array.isArray((primary as any).y) ? (primary as any).y : []
    const data = labels.map((label: any, i: number) => ({
      name: String(label ?? ''),
      y: Number(values[i] ?? 0),
    }))
    base.series = [{
      type: 'funnel',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Pyramid chart
  if (resolvedType === 'pyramid') {
    const labels = Array.isArray((primary as any).labels) ? (primary as any).labels : resolveCategories()
    const values = Array.isArray((primary as any).values) ? (primary as any).values : Array.isArray((primary as any).y) ? (primary as any).y : []
    const data = labels.map((label: any, i: number) => ({
      name: String(label ?? ''),
      y: Number(values[i] ?? 0),
    }))
    base.series = [{
      type: 'pyramid',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Histogram chart
  if (resolvedType === 'histogram') {
    // Histogram can receive either:
    // 1. Raw data points (x values) - Highcharts will bin them automatically
    // 2. Pre-binned data (x = bin centers, y = frequencies) - use column chart
    const xValues = Array.isArray((primary as any).x) ? (primary as any).x : []
    const yValues = Array.isArray((primary as any).y) ? (primary as any).y : []
    
    // Check if this is pre-binned data (both x and y arrays with same length)
    // Plotly histograms typically send pre-binned data
    if (xValues.length > 0 && yValues.length > 0 && xValues.length === yValues.length) {
      // Pre-binned data: use column chart with the binned data
      const data = yValues.map((y: any, i: number) => Number(y ?? 0))
      const categories = xValues.map((x: any) => String(x ?? ''))
      base.series = [{
        type: 'column',
        name: (primary as any).name ?? 'Series',
        data,
      } as Highcharts.SeriesOptionsType]
      base.xAxis = {
        ...(base.xAxis as Highcharts.XAxisOptions),
        categories,
        title: {
          text: (figure.layout?.xaxis as any)?.title?.text ?? 'Value',
          style: { color: appTextColor, fontSize: '11px' },
        },
        labels: { style: { color: appTextColor, fontSize: '11px' } },
      }
      base.yAxis = {
        ...(base.yAxis as Highcharts.YAxisOptions),
        title: {
          text: (figure.layout?.yaxis as any)?.title?.text ?? 'Frequency',
          style: { color: appTextColor, fontSize: '11px' },
        },
        labels: { style: { color: appTextColor, fontSize: '11px' } },
      }
      return base
    }
    
    // Raw data points - Highcharts histogram series will bin them automatically
    let rawData: number[] = []
    if (xValues.length > 0) {
      rawData = xValues.map((x: any) => Number(x ?? 0))
    } else if (yValues.length > 0) {
      rawData = yValues.map((y: any) => Number(y ?? 0))
    } else {
      // Fallback: try to get data from any available array
      const values = Array.isArray((primary as any).values) ? (primary as any).values : []
      rawData = values.map((v: any) => Number(v ?? 0))
    }
    
    if (rawData.length === 0) {
      // No data available, return empty chart
      base.series = []
      return base
    }
    
    // Use histogram series type for raw data
    // Calculate approximate bin width if not provided (for ~10 bins as requested)
    const binWidth = (primary as any).binwidth ?? (rawData.length > 0 ? (Math.max(...rawData) - Math.min(...rawData)) / 10 : undefined)
    base.series = [{
      type: 'histogram',
      name: (primary as any).name ?? 'Series',
      data: rawData,
      ...(binWidth ? { binWidth } : {}),
    } as Highcharts.SeriesOptionsType]
    
    // Set up axes for histogram
    base.xAxis = {
      ...(base.xAxis as Highcharts.XAxisOptions),
      title: {
        text: (figure.layout?.xaxis as any)?.title?.text ?? 'Value',
        style: { color: appTextColor, fontSize: '11px' },
      },
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    base.yAxis = {
      ...(base.yAxis as Highcharts.YAxisOptions),
      title: {
        text: (figure.layout?.yaxis as any)?.title?.text ?? 'Frequency',
        style: { color: appTextColor, fontSize: '11px' },
      },
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    
    return base
  }

  if (resolvedType === 'heatmap') {
    const axisX = figure.layout?.xaxis as any
    const axisY = figure.layout?.yaxis as any
    const xLabelsRaw = Array.isArray((primary as any).x) ? (primary as any).x : axisX?.ticktext ?? axisX?.categoryarray
    const yLabelsRaw = Array.isArray((primary as any).y) ? (primary as any).y : axisY?.ticktext ?? axisY?.categoryarray
    const xLabels = Array.isArray(xLabelsRaw) ? xLabelsRaw.map((v: any) => String(v ?? '')) : []
    const yLabels = Array.isArray(yLabelsRaw) ? yLabelsRaw.map((v: any) => String(v ?? '')) : []
    const matrix = Array.isArray((primary as any).z) ? ((primary as any).z as any[][]) : []
    const points: Array<{ x: number; y: number; value: number }> = []
    matrix.forEach((row, yIndex) => {
      if (!Array.isArray(row)) return
      row.forEach((value, xIndex) => {
        points.push({ x: xIndex, y: yIndex, value: Number(value ?? 0) })
      })
    })
    const values = points.map((p) => p.value)
    const minValue = values.length ? Math.min(...values) : 0
    const maxValue = values.length ? Math.max(...values) : 0
    base.chart = {
      ...(base.chart ?? {}),
      type: 'heatmap',
      plotBorderWidth: 0,
    }
    base.xAxis = {
      ...(base.xAxis as Highcharts.XAxisOptions),
      categories: xLabels.length ? xLabels : undefined,
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    base.yAxis = {
      ...(base.yAxis as Highcharts.YAxisOptions),
      categories: yLabels.length ? yLabels : undefined,
      labels: { style: { color: appTextColor, fontSize: '11px' } },
      reversed: true,
    }
    base.colorAxis = {
      min: minValue,
      max: maxValue === minValue ? minValue + 1 : maxValue,
      minColor: '#0f172a',
      maxColor: '#38bdf8',
    }
    base.series = [
      {
        type: 'heatmap',
        borderWidth: 0,
        data: points.map((point) => [point.x, point.y, point.value]),
        dataLabels: {
          enabled: points.length <= 200,
          format: '{point.value:.1f}',
          color: appTextColor,
        },
      } as Highcharts.SeriesOptionsType,
    ]
    base.tooltip = {
      formatter: function () {
        const point = (this as HeatmapTooltipContext).point ?? null
        if (!point) return ''
        const xCats = Array.isArray((base.xAxis as any)?.categories) ? (base.xAxis as any).categories : null
        const yCats = Array.isArray((base.yAxis as any)?.categories) ? (base.yAxis as any).categories : null
        const pointX = typeof point.x === 'number' ? point.x : 0
        const pointY = typeof point.y === 'number' ? point.y : 0
        const xCat = xCats ? xCats[pointX] : point.x
        const yCat = yCats ? yCats[pointY] : point.y
        const color = (point as any).color ?? '#38bdf8'
        const value = (point as any).value ?? (point as any).z ?? point.y ?? ''
        return `<span style="color:${color}">●</span> ${yCat} / ${xCat}: <b>${value}</b>`
      },
    }
    return base
  }

  // Sunburst chart
  if (resolvedType === 'sunburst') {
    const labels = Array.isArray((primary as any).labels) ? (primary as any).labels : []
    const parents = Array.isArray((primary as any).parents) ? (primary as any).parents : []
    const values = Array.isArray((primary as any).values) ? (primary as any).values : []
    const data = labels.map((label: any, i: number) => ({
      id: String(label ?? `item_${i}`),
      parent: String(parents[i] ?? ''),
      value: Number(values[i] ?? 0),
    }))
    base.series = [{
      type: 'sunburst',
      data,
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Network Graph
  if (resolvedType === 'networkgraph') {
    const nodes = Array.isArray((primary as any).node) ? (primary as any).node : []
    const links = Array.isArray((primary as any).link) ? (primary as any).link : []
    // If nodes/links not in expected format, try alternative formats
    let nodeData: any[] = []
    let linkData: any[] = []
    
    if (nodes.length > 0) {
      nodeData = nodes.map((node: any) => ({
        id: String(node.id ?? node.name ?? node.label ?? ''),
        name: String(node.name ?? node.label ?? node.id ?? ''),
      }))
    } else {
      // Try to extract from x/y coordinates if available
      const xCoords = Array.isArray((primary as any).x) ? (primary as any).x : []
      const yCoords = Array.isArray((primary as any).y) ? (primary as any).y : []
      const nodeLabels = Array.isArray((primary as any).text) ? (primary as any).text : []
      nodeData = xCoords.map((x: any, i: number) => ({
        id: String(nodeLabels[i] ?? `node_${i}`),
        name: String(nodeLabels[i] ?? `Node ${i}`),
      }))
    }
    
    if (links.length > 0) {
      linkData = links.map((link: any) => [
        String(link.source ?? link.from ?? ''),
        String(link.target ?? link.to ?? ''),
      ])
    }
    
    base.series = [{
      type: 'networkgraph',
      keys: ['from', 'to'],
      data: linkData,
      nodes: nodeData,
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Dependency Wheel
  if (resolvedType === 'dependencywheel') {
    const nodes = Array.isArray((primary as any).node) ? (primary as any).node : []
    const links = Array.isArray((primary as any).link) ? (primary as any).link : []
    base.series = [{
      type: 'dependencywheel',
      keys: ['from', 'to', 'weight'],
      data: links.map((link: any) => [
        String(link.source ?? link.from ?? ''),
        String(link.target ?? link.to ?? ''),
        Number(link.value ?? link.weight ?? 0),
      ]),
      nodes: nodes.map((node: any) => ({
        id: String(node.id ?? node.name ?? ''),
        name: String(node.name ?? node.label ?? node.id ?? ''),
      })),
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Organization Chart
  if (resolvedType === 'organization') {
    const nodes = Array.isArray((primary as any).node) ? (primary as any).node : []
    const links = Array.isArray((primary as any).link) ? (primary as any).link : []
    // Organization chart uses hierarchical structure
    base.series = [{
      type: 'organization',
      keys: ['from', 'to'],
      data: links.map((link: any) => [
        String(link.source ?? link.from ?? ''),
        String(link.target ?? link.to ?? ''),
      ]),
      nodes: nodes.map((node: any) => ({
        id: String(node.id ?? node.name ?? ''),
        name: String(node.name ?? node.label ?? node.id ?? ''),
        title: String(node.title ?? ''),
      })),
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Timeline Chart
  if (resolvedType === 'timeline') {
    const labels = Array.isArray((primary as any).labels) ? (primary as any).labels : []
    const xValues = Array.isArray((primary as any).x) ? (primary as any).x : []
    const yValues = Array.isArray((primary as any).y) ? (primary as any).y : []
    // Timeline expects data with name and label, and x (date/time)
    const data = labels.map((label: any, i: number) => ({
      name: String(label ?? `Event ${i}`),
      label: String(label ?? `Event ${i}`),
      x: xValues[i] ? (typeof xValues[i] === 'number' ? xValues[i] : new Date(xValues[i]).getTime()) : i,
    }))
    base.series = [{
      type: 'timeline',
      data,
    } as Highcharts.SeriesOptionsType]
    // Add configuration to handle overflow
    base.chart = {
      ...base.chart,
      height: 'auto',
      spacingBottom: 20,
    }
    base.xAxis = {
      ...(base.xAxis as Highcharts.XAxisOptions),
      type: 'datetime',
      labels: { 
        style: { color: appTextColor, fontSize: '11px' },
        rotation: -45,
      },
    }
    return base
  }

  // XRange Chart (Gantt-style)
  if (resolvedType === 'xrange') {
    const categories = resolveCategories()
    const xValues = Array.isArray((primary as any).x) ? (primary as any).x : []
    const yValues = Array.isArray((primary as any).y) ? (primary as any).y : []
    const baseValues = Array.isArray((primary as any).base) ? (primary as any).base : []
    // XRange needs x (start) and x2 (end) values
    // If base is provided, use it as start and y as end
    // Otherwise, try to extract from x/y arrays
    const data = categories.map((cat: string, i: number) => {
      let x: number
      let x2: number
      if (baseValues.length > i && yValues.length > i) {
        x = Number(baseValues[i] ?? 0)
        x2 = Number(yValues[i] ?? 0)
      } else if (xValues.length > i && yValues.length > i) {
        x = typeof xValues[i] === 'number' ? xValues[i] : (typeof xValues[i] === 'string' ? new Date(xValues[i]).getTime() : i)
        x2 = typeof yValues[i] === 'number' ? yValues[i] : (typeof yValues[i] === 'string' ? new Date(yValues[i]).getTime() : i + 1)
      } else {
        x = i
        x2 = i + 1
      }
      return {
        x,
        x2,
        y: i,
        name: cat,
      }
    })
    base.series = [{
      type: 'xrange',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    // Add configuration to handle overflow
    base.chart = {
      ...base.chart,
      height: 'auto',
      spacingBottom: 20,
    }
    base.xAxis = {
      ...(base.xAxis as Highcharts.XAxisOptions),
      type: 'datetime',
      labels: { 
        style: { color: appTextColor, fontSize: '11px' },
        rotation: -45,
      },
    }
    base.yAxis = {
      ...(base.yAxis as Highcharts.YAxisOptions),
      categories: categories.length > 0 ? categories : undefined,
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    return base
  }

  // Streamgraph
  if (resolvedType === 'streamgraph') {
    // Streamgraph is similar to stacked area but with centered baseline
    const categories = resolveCategories()
    const series = traces.map((t) => {
      const valuesRaw = orientation === 'h' ? (t as any).x : (t as any).y
      const y = ((valuesRaw ?? (t as any).values ?? []) as any[]).map((v) => Number(v ?? 0))
      return {
        type: 'streamgraph',
        name: (t as any).name ?? 'Series',
        data: y.length > 0 ? y : [0], // Ensure at least one data point
      }
    }) as Highcharts.SeriesOptionsType[]
    // Filter out series with no valid data
    const validSeries = series.filter((s: any) => s.data && s.data.length > 0)
    if (validSeries.length === 0) {
      // Return empty chart if no valid data
      base.series = []
      return base
    }
    base.series = validSeries
    base.xAxis = {
      ...(base.xAxis as Highcharts.XAxisOptions),
      categories: categories.length > 0 ? categories : undefined,
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    base.yAxis = {
      ...(base.yAxis as Highcharts.YAxisOptions),
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    base.plotOptions = {
      ...base.plotOptions,
      streamgraph: {
        stacking: 'stream',
      },
    }
    return base
  }

  // Vector Chart
  if (resolvedType === 'vector') {
    const xValues = Array.isArray((primary as any).x) ? (primary as any).x : []
    const yValues = Array.isArray((primary as any).y) ? (primary as any).y : []
    const dxValues = Array.isArray((primary as any).dx) ? (primary as any).dx : []
    const dyValues = Array.isArray((primary as any).dy) ? (primary as any).dy : []
    // Vector chart needs x, y, length, and direction
    // If dx/dy are provided, calculate length and direction
    // Highcharts vector format: [x, y, length, direction] or {x, y, length, direction}
    const data = xValues.map((x: any, i: number) => {
      const xVal = Number(x ?? 0)
      const yVal = Number(yValues[i] ?? 0)
      const dx = Number(dxValues[i] ?? 0)
      const dy = Number(dyValues[i] ?? 0)
      const length = Math.sqrt(dx * dx + dy * dy)
      const direction = Math.atan2(dy, dx) * (180 / Math.PI)
      // Return as array format [x, y, length, direction] which Highcharts expects
      return [xVal, yVal, length || 1, direction] // Ensure minimum length of 1
    }).filter((point: any) => point[0] !== undefined && point[1] !== undefined)
    
    if (data.length === 0) {
      base.series = []
      return base
    }
    
    base.series = [{
      type: 'vector',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    return base
  }

  // Bell Curve
  if (resolvedType === 'bellcurve') {
    const xValues = Array.isArray((primary as any).x) ? (primary as any).x : []
    const yValues = Array.isArray((primary as any).y) ? (primary as any).y : []
    // Bell curve is a normal distribution
    // If y values are provided, use them directly
    // Otherwise, generate from x values
    let data: number[] = []
    if (yValues.length > 0) {
      data = yValues.map((y: any) => Number(y ?? 0))
    } else if (xValues.length > 0) {
      data = xValues.map((x: any) => Number(x ?? 0))
    }
    base.series = [{
      type: 'bellcurve',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    base.xAxis = {
      ...(base.xAxis as Highcharts.XAxisOptions),
      title: {
        text: (figure.layout?.xaxis as any)?.title?.text ?? 'Value',
        style: { color: appTextColor, fontSize: '11px' },
      },
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    base.yAxis = {
      ...(base.yAxis as Highcharts.YAxisOptions),
      title: {
        text: (figure.layout?.yaxis as any)?.title?.text ?? 'Frequency',
        style: { color: appTextColor, fontSize: '11px' },
      },
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    return base
  }

  // Candlestick Chart
  if (resolvedType === 'candlestick') {
    const xValues = Array.isArray((primary as any).x) ? (primary as any).x : []
    const openValues = Array.isArray((primary as any).open) ? (primary as any).open : []
    const highValues = Array.isArray((primary as any).high) ? (primary as any).high : []
    const lowValues = Array.isArray((primary as any).low) ? (primary as any).low : []
    const closeValues = Array.isArray((primary as any).close) ? (primary as any).close : []
    // Candlestick format: [x, open, high, low, close]
    const data = xValues.map((x: any, i: number) => [
      typeof x === 'number' ? x : (typeof x === 'string' ? new Date(x).getTime() : i),
      Number(openValues[i] ?? 0),
      Number(highValues[i] ?? 0),
      Number(lowValues[i] ?? 0),
      Number(closeValues[i] ?? 0),
    ])
    base.series = [{
      type: 'candlestick',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    base.xAxis = {
      ...(base.xAxis as Highcharts.XAxisOptions),
      type: xValues.length > 0 && typeof xValues[0] !== 'number' ? 'datetime' : 'linear',
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    return base
  }

  // OHLC Chart
  if (resolvedType === 'ohlc') {
    const xValues = Array.isArray((primary as any).x) ? (primary as any).x : []
    const openValues = Array.isArray((primary as any).open) ? (primary as any).open : []
    const highValues = Array.isArray((primary as any).high) ? (primary as any).high : []
    const lowValues = Array.isArray((primary as any).low) ? (primary as any).low : []
    const closeValues = Array.isArray((primary as any).close) ? (primary as any).close : []
    // OHLC format: [x, open, high, low, close]
    const data = xValues.map((x: any, i: number) => [
      typeof x === 'number' ? x : (typeof x === 'string' ? new Date(x).getTime() : i),
      Number(openValues[i] ?? 0),
      Number(highValues[i] ?? 0),
      Number(lowValues[i] ?? 0),
      Number(closeValues[i] ?? 0),
    ])
    base.series = [{
      type: 'ohlc',
      name: (primary as any).name ?? 'Series',
      data,
    } as Highcharts.SeriesOptionsType]
    base.xAxis = {
      ...(base.xAxis as Highcharts.XAxisOptions),
      type: xValues.length > 0 && typeof xValues[0] !== 'number' ? 'datetime' : 'linear',
      labels: { style: { color: appTextColor, fontSize: '11px' } },
    }
    return base
  }

  const categories = resolveCategories()
  // Default axis label colors for non-heatmap charts
  base.xAxis = {
    ...(base.xAxis as Highcharts.XAxisOptions),
    labels: { style: { color: appTextColor, fontSize: '11px' } },
  }
  base.yAxis = {
    ...(base.yAxis as Highcharts.YAxisOptions),
    labels: { style: { color: appTextColor, fontSize: '11px' } },
  }
  const axisForOrientation = orientation === 'h' ? (figure.layout?.yaxis as any) : (figure.layout?.xaxis as any)
  const categoryOrder: string[] | null = Array.isArray(axisForOrientation?.categoryarray)
    ? axisForOrientation.categoryarray.map((v: any) => String(v ?? ''))
    : null
  const axisTicktext: string[] | null = Array.isArray(axisForOrientation?.ticktext)
    ? axisForOrientation.ticktext.map((v: any) => String(v ?? ''))
    : null

  const finalCategories: string[] = categoryOrder && axisTicktext && axisTicktext.length === categoryOrder.length
    ? axisTicktext
    : categoryOrder ?? categories

  const series = traces.map((t) => {
    const valuesRaw = orientation === 'h' ? (t as any).x : (t as any).y
    const sourceLabelsRaw = orientation === 'h' ? (t as any).y : (t as any).x
    const y = ((valuesRaw ?? (t as any).values ?? []) as any[]).map((v) => Number(v ?? 0))
    const sourceLabels: string[] = Array.isArray(sourceLabelsRaw)
      ? (sourceLabelsRaw as any[]).map((v) => String(v ?? ''))
      : []

    let dataOut: number[] = []
    if (categoryOrder && categoryOrder.length && sourceLabels.length === y.length) {
      // Reorder data to match Plotly categoryarray order
      const valueByLabel = new Map<string, number>()
      sourceLabels.forEach((label, i) => valueByLabel.set(String(label), Number(y[i] ?? 0)))
      dataOut = categoryOrder.map((label) => valueByLabel.get(String(label)) ?? 0)
    } else {
      const len = Math.min(sourceLabels.length || finalCategories.length, y.length)
      dataOut = y.slice(0, len)
    }

    // Determine series type based on resolved chart type
    let seriesType: string = 'line'
    if (resolvedType === 'bar' || resolvedType === 'column') {
      seriesType = orientation === 'h' ? 'bar' : 'column'
    } else if (resolvedType === 'spline') {
      seriesType = 'spline'
    } else if (resolvedType === 'area') {
      seriesType = 'area'
    } else if (resolvedType === 'areaspline') {
      seriesType = 'areaspline'
    } else if (resolvedType === 'scatter') {
      seriesType = 'scatter'
    } else {
      seriesType = resolvedType
    }

    return {
      type: seriesType as any,
      name: (t as any).name ?? 'Series',
      data: dataOut,
    }
  }) as Highcharts.SeriesOptionsType[]

  base.series = series
  
  // Add stacking for area charts when multiple series are present
  if ((resolvedType === 'area' || resolvedType === 'areaspline') && series.length > 1) {
    if (!base.plotOptions) base.plotOptions = {}
    if (!base.plotOptions.area) base.plotOptions.area = {}
    if (!base.plotOptions.areaspline) base.plotOptions.areaspline = {}
    ;(base.plotOptions.area as any).stacking = 'normal'
    ;(base.plotOptions.areaspline as any).stacking = 'normal'
  }
  
  if (isBar) {
    base.yAxis = {
      title: { text: undefined },
      categories: finalCategories.slice(0, (series[0] as any)?.data?.length ?? finalCategories.length),
      labels: { style: { color: styleOverrides?.axisLabelColor ?? appTextColor, fontSize: '11px', whiteSpace: 'nowrap' } },
      gridLineColor: panelBorderColor,
    }
    base.xAxis = {
      labels: { style: { color: isLight ? '#000000' : (styleOverrides?.axisLabelColor ?? appTextColor), fontSize: '11px' } },
      lineColor: panelBorderColor,
    }
  } else {
    base.xAxis = {
      categories: finalCategories.slice(0, (series[0] as any)?.data?.length ?? finalCategories.length),
      labels: { style: { color: isLight ? '#000000' : (styleOverrides?.axisLabelColor ?? appTextColor), fontSize: '11px', whiteSpace: 'nowrap', textOverflow: 'none' }, rotation: -20, step: 1, allowOverlap: true },
      tickmarkPlacement: 'on',
      lineColor: panelBorderColor,
    }
    base.yAxis = {
      title: { text: undefined },
      labels: { style: { color: isLight ? '#000000' : (styleOverrides?.axisLabelColor ?? appTextColor), fontSize: '11px' } },
      gridLineColor: panelBorderColor,
    }
  }

  return base
}

export default function HighchartsPlot({
  figure,
  title,
  chartType,
  onChartReady,
  axisTitlesOverride,
  categoryLabelsOverride,
  interactive = true,
  className,
  styleOverrides = null,
  animationConfig = null,
}: Props) {
  const [modulesReady, setModulesReady] = useState(false)
  const chartRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [selected, setSelected] = useState<{ seriesIndex: number; pointIndex: number; value: number; color: string; label: string } | null>(null)
  const animationCleanupRef = useRef<(() => void) | null>(null)
  const animationIdRef = useRef(`hc-anim-${Math.random().toString(36).slice(2, 11)}`)
  const [chartReadyTick, setChartReadyTick] = useState(0)

  // Ensure modules are loaded before rendering
  useEffect(() => {
    ensureHighchartsModules()
    // Wait for modules to load if they're still loading
    const checkModules = () => {
      if (modulesInitialized) {
        setModulesReady(true)
      } else if (modulesLoadingPromise) {
        modulesLoadingPromise.then(() => {
          setModulesReady(true)
        }).catch(() => {
          setModulesReady(true) // Continue even if some modules fail
        })
      } else {
        // If no promise exists, modules are already initialized or will be soon
        setTimeout(() => setModulesReady(true), 100)
      }
    }
    checkModules()
  }, [])
  
  // Log backend response only when figure or chartType changes (not on every render)
  const prevFigureRef = useRef<string>('')
  const prevChartTypeRef = useRef<string | null>(null)
  useEffect(() => {
    if (typeof window === 'undefined' || process.env.NODE_ENV !== 'development') return
    
    // Create a stable key to detect actual changes
    const figureKey = JSON.stringify(figure)
    const chartTypeKey = chartType ?? ''
    
    // Only log if data actually changed
    if (figureKey !== prevFigureRef.current || chartTypeKey !== (prevChartTypeRef.current ?? '')) {
      console.group('📊 Highcharts Plot - Backend Response')
      console.log('Chart Type (requested):', chartType)
      console.log('Full Figure Data:', JSON.parse(JSON.stringify(figure)))
      console.log('Figure Data Traces:', figure.data)
      console.log('Figure Layout:', figure.layout)
      
      const traces = Array.isArray(figure.data) ? (figure.data as any[]) : []
      const primary = traces[0] ?? {}
      const resolvedType = normalizeChartType((chartType ?? (primary as any).type ?? 'line') as string)
      console.log('📈 Resolved Chart Type:', resolvedType, '| Primary trace type:', (primary as any).type)
      console.groupEnd()
      
      // Update refs to track what we've logged
      prevFigureRef.current = figureKey
      prevChartTypeRef.current = chartTypeKey
    }
  }, [figure, chartType])

  const handlePointClick = useCallback(function (this: Highcharts.Point) {
    if (!interactive) return
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const point = this
    const sIndex = point.series.index
    const pIndex = point.index
    const value = Number(point.y ?? 0)
    const color = (point.color as string) ?? '#60a5fa'
    let label = ''
    const chart: Highcharts.Chart | undefined = chartRef.current?.chart
    if (chart) {
      const type = chart.series[0]?.type
      const axisCats = type === 'bar' ? chart.yAxis[0]?.categories ?? [] : chart.xAxis[0]?.categories ?? []
      label = String(axisCats[pIndex] ?? (point as any).name ?? '')
    }
    setSelected({ seriesIndex: sIndex, pointIndex: pIndex, value, color, label })
  }, [interactive])

  const options = useMemo(() => {
    const base = plotlyToHighchartsOptions(figure, title, chartType, styleOverrides)

    // Resolve text color again inside memo for axis titles
    let appTextColorResolved = '#f8fafc'
    let isLightTheme = false
    try {
      const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null
      const v = cs?.getPropertyValue('--app-text')?.trim()
      if (v) appTextColorResolved = v
      const themeAttr = typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : null
      isLightTheme = themeAttr === 'light'
    } catch {
      // noop
    }
    if (isLightTheme) appTextColorResolved = '#000000'

    const applyAxisTitle = (current: Highcharts.AxisTitleOptions | undefined, next?: string): Highcharts.AxisTitleOptions | undefined => {
      const text = typeof next === 'string' ? next : undefined
      if (text && text.trim().length === 0) return { ...(current ?? {}), text: undefined }
      if (typeof next === 'string') {
        return {
          ...(current ?? {}),
          text: next.trim().length ? next : undefined,
          style: {
            color: styleOverrides?.axisTitleColor ?? appTextColorResolved,
            fontSize: '11px',
            ...(current?.style ?? {}),
          },
        }
      }
      if (styleOverrides?.axisTitleColor) {
        return {
          ...(current ?? {}),
          style: {
            ...(current?.style ?? {}),
            color: styleOverrides.axisTitleColor,
          },
        }
      }
      return current
    }

    const ensureXAxis = (): Highcharts.XAxisOptions => {
      if (Array.isArray(base.xAxis)) {
        base.xAxis[0] = { ...(base.xAxis[0] ?? {}) }
        return base.xAxis[0] as Highcharts.XAxisOptions
      }
      base.xAxis = { ...(base.xAxis ?? {}) }
      return base.xAxis as Highcharts.XAxisOptions
    }

    const ensureYAxis = (): Highcharts.YAxisOptions => {
      if (Array.isArray(base.yAxis)) {
        base.yAxis[0] = { ...(base.yAxis[0] ?? {}) }
        return base.yAxis[0] as Highcharts.YAxisOptions
      }
      base.yAxis = { ...(base.yAxis ?? {}) }
      return base.yAxis as Highcharts.YAxisOptions
    }

    if (axisTitlesOverride) {
      if (Object.prototype.hasOwnProperty.call(axisTitlesOverride, 'x')) {
        const xAxis = ensureXAxis()
        xAxis.title = applyAxisTitle(xAxis.title as Highcharts.AxisTitleOptions | undefined, axisTitlesOverride?.x) as
          | Highcharts.XAxisTitleOptions
          | undefined
      }
      if (Object.prototype.hasOwnProperty.call(axisTitlesOverride, 'y')) {
        const yAxis = ensureYAxis()
        yAxis.title = applyAxisTitle(yAxis.title as Highcharts.AxisTitleOptions | undefined, axisTitlesOverride?.y) as
          | Highcharts.YAxisTitleOptions
          | undefined
      }
    }

    if (Array.isArray(categoryLabelsOverride) && categoryLabelsOverride.length) {
      const chartResolvedType = base.chart?.type
      if (chartResolvedType === 'bar') {
        const yAxis = ensureYAxis()
        yAxis.categories = [...categoryLabelsOverride]
      } else if (chartResolvedType !== 'pie') {
        const xAxis = ensureXAxis()
        xAxis.categories = [...categoryLabelsOverride]
      }
    }

    if (!base.plotOptions) base.plotOptions = {}
    if (!base.plotOptions.series) base.plotOptions.series = {}
    if (!base.plotOptions.series.point) base.plotOptions.series.point = {}
    if (!base.plotOptions.series.point.events) base.plotOptions.series.point.events = {}
    if (interactive) {
      ;(base.plotOptions.series.point.events as any).click = handlePointClick
    } else if ((base.plotOptions.series.point.events as any).click) {
      delete (base.plotOptions.series.point.events as any).click
    }

    const applyAxisLabelColor = (axis: Highcharts.XAxisOptions | Highcharts.YAxisOptions) => {
      const colorToApply = isLightTheme ? '#000000' : styleOverrides?.axisLabelColor
      if (!colorToApply) return
      axis.labels = {
        ...(typeof axis.labels === 'object' ? axis.labels ?? {} : {}),
        style: {
          ...(((typeof axis.labels === 'object' ? axis.labels?.style : undefined) as Highcharts.CSSObject) ?? {}),
          color: colorToApply,
        },
      }
    }

    if (styleOverrides?.axisLabelColor) {
      if (Array.isArray(base.xAxis)) {
        base.xAxis = base.xAxis.map((axis) => {
          const cloned = { ...(axis ?? {}) }
          applyAxisLabelColor(cloned)
          return cloned
        })
      } else if (base.xAxis) {
        base.xAxis = { ...(base.xAxis as Highcharts.XAxisOptions) }
        applyAxisLabelColor(base.xAxis as Highcharts.XAxisOptions)
      }

      if (Array.isArray(base.yAxis)) {
        base.yAxis = base.yAxis.map((axis) => {
          const cloned = { ...(axis ?? {}) }
          applyAxisLabelColor(cloned as Highcharts.YAxisOptions)
          return cloned
        })
      } else if (base.yAxis) {
        base.yAxis = { ...(base.yAxis as Highcharts.YAxisOptions) }
        applyAxisLabelColor(base.yAxis as Highcharts.YAxisOptions)
      }
    }

    return base
  }, [figure, title, chartType, handlePointClick, interactive, styleOverrides, axisTitlesOverride, categoryLabelsOverride])

  // Expose chart instance to parent for external actions (export, etc.)
  useEffect(() => {
    const chart: Highcharts.Chart | undefined = chartRef.current?.chart
    if (chart && typeof onChartReady === 'function') {
      onChartReady(chart)
    }
    if (chart) {
      setChartReadyTick((tick) => tick + 1)
    }
  }, [onChartReady, options])

  useEffect(() => {
    if (!interactive) {
      setSelected(null)
    }
  }, [interactive])

  useEffect(() => {
    if (!modulesReady) return
    const chart: Highcharts.Chart | undefined = chartRef.current?.chart
    animationCleanupRef.current?.()
    animationCleanupRef.current = null
    if (!chart || !animationConfig) return
    const cleanup = applyHighchartsAnimation(chart, animationConfig, animationIdRef.current)
    animationCleanupRef.current = cleanup
    return () => {
      cleanup?.()
    }
  }, [animationConfig, modulesReady, chartReadyTick])

  useEffect(
    () => () => {
      animationCleanupRef.current?.()
      animationCleanupRef.current = null
    },
    [],
  )

  // Resize the chart to fill the node container
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    if (!modulesReady) return // Don't set up resize observer until modules are ready
    const el = containerRef.current
    const chart: Highcharts.Chart | undefined = chartRef.current?.chart
    if (!el || !chart) return

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const chartInstance = chartRef.current?.chart
      if (!chartInstance) return // Safety check
      const width = Math.round(entry.contentRect.width)
      const height = Math.round(entry.contentRect.height)
      if (width > 0 && height > 0) {
        chartInstance.setSize(width, height, false)
      } else {
        chartInstance.reflow()
      }
    })

    observer.observe(el)
    return () => observer.disconnect()
  }, [options, modulesReady])

  const updateSelectedValue = (next: number) => {
    if (!selected || !chartRef.current?.chart) return
    const chart: Highcharts.Chart = chartRef.current.chart
    const series = chart.series[selected.seriesIndex]
    const point = series?.data?.[selected.pointIndex]
    if (point) {
      point.update(next, true, false)
      setSelected((prev) => (prev ? { ...prev, value: next } : prev))
    }
  }

  const updateSelectedColor = (nextColor: string) => {
    if (!selected || !chartRef.current?.chart) return
    const chart: Highcharts.Chart = chartRef.current.chart
    const series = chart.series[selected.seriesIndex]
    const point = series?.data?.[selected.pointIndex]
    if (point) {
      point.update({ color: nextColor }, true, false)
      setSelected((prev) => (prev ? { ...prev, color: nextColor } : prev))
    }
  }

  const updateSelectedLabel = (nextLabel: string) => {
    if (!selected || !chartRef.current?.chart) return
    const chart: Highcharts.Chart = chartRef.current.chart
    const type = chart.series[0]?.type
    if (type === 'bar') {
      const cats = [...(chart.yAxis[0].categories ?? [])]
      if (selected.pointIndex >= 0 && selected.pointIndex < cats.length) {
        cats[selected.pointIndex] = nextLabel
        chart.yAxis[0].setCategories(cats, true)
      }
    } else if (type === 'column' || type === 'line') {
      const cats = [...(chart.xAxis[0].categories ?? [])]
      if (selected.pointIndex >= 0 && selected.pointIndex < cats.length) {
        cats[selected.pointIndex] = nextLabel
        chart.xAxis[0].setCategories(cats, true)
      }
    } else if (type === 'pie') {
      const series = chart.series[selected.seriesIndex]
      const point = series?.data?.[selected.pointIndex]
      if (point) point.update({ name: nextLabel }, true, false)
    }
    setSelected((prev) => (prev ? { ...prev, label: nextLabel } : prev))
  }

  // Don't render until modules are ready (prevents missing module errors)
  if (!modulesReady) {
    return (
      <div ref={containerRef} className={clsx('relative h-full w-full flex items-center justify-center', className)}>
        <div className="text-sm text-slate-400">Loading chart modules...</div>
      </div>
    )
  }

  return (
    <div ref={containerRef} className={clsx('relative h-full w-full', className)}>
      <HighchartsReact highcharts={Highcharts} options={options} ref={chartRef} containerProps={{ style: { height: '100%', width: '100%' } }} />
      {interactive && selected && (
        <div className="pointer-events-auto absolute right-2 top-2 z-10 flex items-center gap-2 rounded-lg border border-slate-800/60 bg-[#15161a]/95 p-2 text-xs text-slate-200 shadow-lg">
          <label className="inline-flex items-center gap-1">
            <span>Value</span>
            <input
              type="number"
              className="w-20 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-xs text-slate-200"
              value={selected.value}
              onChange={(e) => updateSelectedValue(Number(e.target.value))}
            />
          </label>
          <label className="inline-flex items-center gap-1">
            <span>Label</span>
            <input
              type="text"
              className="w-40 rounded-md border border-slate-700 bg-[#0f1014] px-2 py-1 text-xs text-slate-200"
              value={selected.label}
              onChange={(e) => updateSelectedLabel(e.target.value)}
            />
          </label>
          <label className="inline-flex items-center gap-1">
            <span>Color</span>
            <input type="color" value={selected.color} onChange={(e) => updateSelectedColor(e.target.value)} />
          </label>
        </div>
      )}
    </div>
  )
}
