// lib/chart-animations.ts - Complete animation system for chart values

import type { Chart, PointOptionsObject, Series } from 'highcharts'

export type AnimationTarget = 'bars' | 'points' | 'slices' | 'cells' | 'lines'

export type ChartFamily = 
  | 'bar' | 'column' | 'line' | 'spline' | 'area' | 'areaspline' | 'pie' | 'scatter'
  | 'bubble' | 'packedbubble' | 'boxplot' | 'errorbar' | 'waterfall' | 'funnel' | 'pyramid' | 'histogram' | 'bellcurve'
  | 'candlestick' | 'ohlc' | 'gauge' | 'solidgauge'
  | 'treemap' | 'sunburst' | 'sankey' | 'networkgraph' | 'organization'
  | 'timeline' | 'xrange' | 'streamgraph' | 'vector'
  | 'heatmap'

export type EasingFunction = 
  | 'linear'
  | 'ease'
  | 'easeInOut' 
  | 'easeIn'
  | 'easeOut'
  | 'easeInQuad'
  | 'easeOutQuad'
  | 'easeInOutQuad'
  | 'easeInCubic'
  | 'easeOutCubic'
  | 'easeInOutCubic'
  | 'easeInBack'
  | 'easeOutBack'
  | 'easeInOutBack'

export interface AnimationKeyframe {
  offset?: number // 0-100 percentage
  scale?: number
  scaleX?: number
  scaleY?: number
  translateX?: number
  translateY?: number
  rotate?: number
  opacity?: number
  blur?: number
  brightness?: number
  saturate?: number
  hueRotate?: number
}

export interface ChartAnimationConfig {
  target: AnimationTarget
  duration: number
  delay?: number
  easing: EasingFunction
  iterations?: number | 'infinite'
  direction?: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse'
  fillMode?: 'none' | 'forwards' | 'backwards' | 'both'
  stagger?: {
    enabled: boolean
    delay: number
    from?: 'start' | 'end' | 'center' | 'random'
  }
  keyframes: AnimationKeyframe[]
}

type NormalizedKeyframe = AnimationKeyframe & { offset: number }
type GsapInstance = typeof import('gsap')['gsap']

const GSAP_EASING_MAP: Record<string, string> = {
  linear: 'none',
  ease: 'power1.inOut',
  easeInOut: 'power1.inOut',
  easeIn: 'power1.in',
  easeOut: 'power1.out',
  easeInQuad: 'power1.in',
  easeOutQuad: 'power1.out',
  easeInOutQuad: 'power1.inOut',
  easeInCubic: 'power2.in',
  easeOutCubic: 'power2.out',
  easeInOutCubic: 'power2.inOut',
  easeInBack: 'back.in',
  easeOutBack: 'back.out',
  easeInOutBack: 'back.inOut',
}

let cachedGsap: GsapInstance | null = null
let pendingGsap: Promise<GsapInstance | null> | null = null

const mapGsapEase = (easing: EasingFunction | string | undefined): string => {
  if (!easing) return 'power1.inOut'
  return GSAP_EASING_MAP[easing] ?? easing ?? 'power1.inOut'
}

const loadGsap = (): Promise<GsapInstance | null> => {
  if (cachedGsap) return Promise.resolve(cachedGsap)
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (pendingGsap) return pendingGsap
  pendingGsap = import('gsap')
    .then((module) => {
      const instance =
        (module as { gsap?: GsapInstance }).gsap ??
        (module as { default?: GsapInstance }).default ??
        null
      cachedGsap = instance ?? null
      return cachedGsap
    })
    .catch(() => null)
    .finally(() => {
      pendingGsap = null
    })
  return pendingGsap
}

export interface CssAnimationPreset {
  mode: 'css'
  id: string
  name: string
  description: string
  category: string
  chartTypes: ChartFamily[]
  config: ChartAnimationConfig
}

export interface ScriptedAnimationInstance {
  stop: () => void
}

export type ScriptedAnimationRunner = (chart: Chart) => ScriptedAnimationInstance

export interface ScriptedAnimationPreset {
  mode: 'scripted'
  id: string
  name: string
  description: string
  category: string
  chartTypes: ChartFamily[]
  run: ScriptedAnimationRunner
}

export type AnimationPreset = CssAnimationPreset | ScriptedAnimationPreset

const CSS_BAR_PRESETS: CssAnimationPreset[] = [
  {
    mode: 'css',
    id: 'fade-in-up',
    name: 'Fade In Up',
    description: 'Elements fade in while sliding up smoothly',
    category: 'entrance',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 800,
      easing: 'easeOutCubic',
      fillMode: 'both',
      stagger: { enabled: true, delay: 50, from: 'start' },
      keyframes: [
        { offset: 0, opacity: 0, translateY: 40, scale: 0.9 },
        { offset: 100, opacity: 1, translateY: 0, scale: 1 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'scale-pop',
    name: 'Scale Pop',
    description: 'Elements pop in with bounce effect',
    category: 'entrance',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 600,
      easing: 'easeOutBack',
      fillMode: 'both',
      stagger: { enabled: true, delay: 40, from: 'start' },
      keyframes: [
        { offset: 0, scale: 0, opacity: 0 },
        { offset: 100, scale: 1, opacity: 1 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'wave-pulse',
    name: 'Wave Pulse',
    description: 'Continuous wave pulse through elements',
    category: 'continuous',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 2000,
      easing: 'easeInOutQuad',
      iterations: 'infinite',
      direction: 'alternate',
      stagger: { enabled: true, delay: 100, from: 'start' },
      keyframes: [
        { offset: 0, scale: 1, opacity: 0.75 },
        { offset: 100, scale: 1.12, opacity: 1 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'slide-fade',
    name: 'Slide Fade',
    description: 'Slide from left with smooth fade',
    category: 'entrance',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 900,
      easing: 'easeOutCubic',
      fillMode: 'both',
      stagger: { enabled: true, delay: 45, from: 'start' },
      keyframes: [
        { offset: 0, translateX: -50, opacity: 0 },
        { offset: 100, translateX: 0, opacity: 1 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'glow-pulse',
    name: 'Glow Pulse',
    description: 'Pulsing glow and brightness effect',
    category: 'continuous',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 1500,
      easing: 'easeInOutQuad',
      iterations: 'infinite',
      direction: 'alternate',
      stagger: { enabled: true, delay: 80, from: 'random' },
      keyframes: [
        { offset: 0, brightness: 1, blur: 0, opacity: 0.9 },
        { offset: 100, brightness: 1.4, blur: 2, opacity: 1 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'elastic-grow',
    name: 'Elastic Grow',
    description: 'Elastic growth from bottom with bounce',
    category: 'entrance',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 1000,
      easing: 'easeOutBack',
      fillMode: 'both',
      stagger: { enabled: true, delay: 50, from: 'start' },
      keyframes: [
        { offset: 0, scaleY: 0, opacity: 0 },
        { offset: 100, scaleY: 1, opacity: 1 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'rotate-in',
    name: 'Rotate In',
    description: 'Rotate and scale in smoothly',
    category: 'entrance',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 800,
      easing: 'easeOutCubic',
      fillMode: 'both',
      stagger: { enabled: true, delay: 60, from: 'center' },
      keyframes: [
        { offset: 0, rotate: -180, scale: 0, opacity: 0 },
        { offset: 100, rotate: 0, scale: 1, opacity: 1 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'color-wave',
    name: 'Color Wave',
    description: 'Wave of color saturation changes',
    category: 'continuous',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 3000,
      easing: 'easeInOutQuad',
      iterations: 'infinite',
      direction: 'alternate',
      stagger: { enabled: true, delay: 150, from: 'start' },
      keyframes: [
        { offset: 0, hueRotate: 0, saturate: 1 },
        { offset: 50, hueRotate: 20, saturate: 1.4 },
        { offset: 100, hueRotate: 0, saturate: 1 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'shimmer',
    name: 'Shimmer',
    description: 'Continuous shimmer and shine effect',
    category: 'continuous',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 2000,
      easing: 'linear',
      iterations: 'infinite',
      stagger: { enabled: true, delay: 100, from: 'start' },
      keyframes: [
        { offset: 0, brightness: 1, opacity: 0.9 },
        { offset: 25, brightness: 1.35, opacity: 1 },
        { offset: 50, brightness: 1, opacity: 0.9 },
        { offset: 75, brightness: 1.35, opacity: 1 },
        { offset: 100, brightness: 1, opacity: 0.9 }
      ]
    }
  },
  {
    mode: 'css',
    id: 'bounce-drop',
    name: 'Bounce Drop',
    description: 'Drop from above with bounce landing',
    category: 'entrance',
    chartTypes: ['bar'],
    config: {
      target: 'bars',
      duration: 1200,
      easing: 'easeOutBack',
      fillMode: 'both',
      stagger: { enabled: true, delay: 50, from: 'start' },
      keyframes: [
        { offset: 0, translateY: -100, opacity: 0, scale: 0.5 },
        { offset: 100, translateY: 0, opacity: 1, scale: 1 }
      ]
    }
  }
]

// Minimal scripted runners to keep build healthy and enable previews
const runLineTimelineReveal: ScriptedAnimationRunner = (chart) => {
  const cleanup = applyHighchartsAnimation(
    chart,
    {
      target: 'lines',
      duration: 1200,
      easing: 'easeOutCubic',
      fillMode: 'both',
      stagger: { enabled: true, delay: 180, from: 'start' },
      keyframes: [
        { offset: 0, opacity: 0 },
        { offset: 100, opacity: 1 },
      ],
    },
    'line-timeline-reveal',
  )
  return { stop: cleanup }
}

const runBarRaceAnimation: ScriptedAnimationRunner = (chart) => {
  const cleanup = applyHighchartsAnimation(
    chart,
    {
      target: 'bars',
      duration: 1500,
      easing: 'easeOutCubic',
      fillMode: 'both',
      stagger: { enabled: true, delay: 120, from: 'start' },
      keyframes: [
        { offset: 0, scaleY: 0.85, opacity: 0.6 },
        { offset: 100, scaleY: 1, opacity: 1 },
      ],
    },
    'bar-race',
  )
  return { stop: cleanup }
}

const runPieLotterySpin: ScriptedAnimationRunner = (chart) => {
  const cleanup = applyHighchartsAnimation(
    chart,
    {
      target: 'slices',
      duration: 1200,
      easing: 'easeOutBack',
      fillMode: 'both',
      stagger: { enabled: true, delay: 80, from: 'start' },
      keyframes: [
        { offset: 0, scale: 0.92, opacity: 0.7 },
        { offset: 100, scale: 1, opacity: 1 },
      ],
    },
    'pie-lottery-spin',
  )
  return { stop: cleanup }
}

const SCRIPTED_PRESETS: ScriptedAnimationPreset[] = [
  {
    mode: 'scripted',
    id: 'line-timeline-reveal',
    name: 'Timeline Reveal',
    description: 'Progressively draws each series from past to present.',
    category: 'line',
    chartTypes: ['line'],
    run: runLineTimelineReveal,
  },
  {
    mode: 'scripted',
    id: 'bar-race',
    name: 'Chart Race',
    description: 'Animates bar magnitudes with racing re-ordering.',
    category: 'bar',
    chartTypes: ['bar'],
    run: runBarRaceAnimation,
  },
  {
    mode: 'scripted',
    id: 'pie-lottery-spin',
    name: 'Lottery Spin',
    description: 'Spins the wheel and highlights a random winner.',
    category: 'pie',
    chartTypes: ['pie'],
    run: runPieLotterySpin,
  },
]

// Professional animation presets catalogue
export const CHART_ANIMATION_PRESETS: AnimationPreset[] = [...CSS_BAR_PRESETS, ...SCRIPTED_PRESETS]

const NOOP_INSTANCE: ScriptedAnimationInstance = {
  stop: () => {
    // noop
  },
}

export const listAnimationPresets = (): AnimationPreset[] => CHART_ANIMATION_PRESETS

export const getAnimationPresetsForChartFamily = (chartType: ChartFamily): AnimationPreset[] =>
  CHART_ANIMATION_PRESETS.filter((preset) => preset.chartTypes.includes(chartType))

export const isScriptedPreset = (preset: AnimationPreset): preset is ScriptedAnimationPreset => preset.mode === 'scripted'

export function activateAnimationPreset(chart: Chart, preset: AnimationPreset, uniqueId: string): () => void {
  if (preset.mode === 'css') {
    return applyHighchartsAnimation(chart, preset.config, `${preset.id}-${uniqueId}`)
  }

  const instance = preset.run(chart) ?? NOOP_INSTANCE
  return () => {
    try {
      instance.stop()
    } catch {
      // ignore clean-up errors
    }
  }
}

// Helper functions
function keyframeToCSSTransform(kf: AnimationKeyframe): string {
  const transforms: string[] = []
  
  if (kf.translateX !== undefined) transforms.push(`translateX(${kf.translateX}px)`)
  if (kf.translateY !== undefined) transforms.push(`translateY(${kf.translateY}px)`)
  if (kf.scale !== undefined) transforms.push(`scale(${kf.scale})`)
  if (kf.scaleX !== undefined) transforms.push(`scaleX(${kf.scaleX})`)
  if (kf.scaleY !== undefined) transforms.push(`scaleY(${kf.scaleY})`)
  if (kf.rotate !== undefined) transforms.push(`rotate(${kf.rotate}deg)`)
  
  return transforms.length ? transforms.join(' ') : 'none'
}

function keyframeToCSSFilter(kf: AnimationKeyframe): string {
  const filters: string[] = []
  
  if (kf.blur !== undefined) filters.push(`blur(${kf.blur}px)`)
  if (kf.brightness !== undefined) filters.push(`brightness(${kf.brightness})`)
  if (kf.saturate !== undefined) filters.push(`saturate(${kf.saturate})`)
  if (kf.hueRotate !== undefined) filters.push(`hue-rotate(${kf.hueRotate}deg)`)
  
  return filters.length ? filters.join(' ') : 'none'
}

function generateCSSKeyframes(config: ChartAnimationConfig, uniqueId: string): string {
  const animName = `chart-anim-${uniqueId}`
  
  const keyframeRules = config.keyframes.map((kf, idx) => {
    const offset = kf.offset !== undefined ? kf.offset : (idx / (config.keyframes.length - 1)) * 100
    const transform = keyframeToCSSTransform(kf)
    const filter = keyframeToCSSFilter(kf)
    
    const rules: string[] = []
    if (transform !== 'none') rules.push(`transform: ${transform};`)
    if (filter !== 'none') rules.push(`filter: ${filter};`)
    if (kf.opacity !== undefined) rules.push(`opacity: ${kf.opacity};`)
    
    return `  ${offset}% { ${rules.join(' ')} }`
  }).join('\n')
  
  return `@keyframes ${animName} {\n${keyframeRules}\n}`
}

function generateCSSAnimation(config: ChartAnimationConfig, uniqueId: string, staggerDelay: number = 0): string {
  const animName = `chart-anim-${uniqueId}`
  const duration = `${config.duration}ms`
  const delay = `${(config.delay || 0) + staggerDelay}ms`
  const iterations = config.iterations === 'infinite' ? 'infinite' : (config.iterations || 1)
  const direction = config.direction || 'normal'
  const fillMode = config.fillMode || 'both'
  const easing = config.easing || 'ease'
  
  return `${animName} ${duration} ${easing} ${delay} ${iterations} ${direction} ${fillMode}`
}

function calculateStaggerDelay(
  index: number, 
  totalElements: number, 
  stagger: ChartAnimationConfig['stagger']
): number {
  if (!stagger?.enabled) return 0
  
  const baseDelay = stagger.delay || 0
  const from = stagger.from || 'start'
  
  switch (from) {
    case 'start':
      return index * baseDelay
    case 'end':
      return (totalElements - 1 - index) * baseDelay
    case 'center': {
      const centerIndex = Math.floor(totalElements / 2)
      return Math.abs(index - centerIndex) * baseDelay
    }
    case 'random':
      return Math.random() * baseDelay * totalElements
    default:
      return index * baseDelay
  }
}

const resolveTargetSelector = (chartType: string | undefined, target: AnimationTarget): string => {
  const type = chartType ?? ''
  switch (target) {
    case 'bars':
      if (['bar', 'column', 'waterfall', 'funnel', 'pyramid'].includes(type)) {
        return '.highcharts-series rect, .highcharts-point'
      }
      return '.highcharts-point'
    case 'points':
      return '.highcharts-point'
    case 'slices':
      if (['pie', 'gauge', 'solidgauge'].includes(type)) {
        return '.highcharts-point'
      }
      return '.highcharts-point'
    case 'cells':
      if (['heatmap', 'treemap'].includes(type)) {
        return '.highcharts-point'
      }
      return '.highcharts-point'
    case 'lines':
      if (['line', 'spline', 'area', 'areaspline', 'streamgraph'].includes(type)) {
        return '.highcharts-graph, .highcharts-area'
      }
      return '.highcharts-graph'
    default:
      return '.highcharts-point'
  }
}

const buildDefaultKeyframes = (): AnimationKeyframe[] => [
  { offset: 0, scale: 0.94, opacity: 0.75 },
  { offset: 50, scale: 1.06, opacity: 1 },
  { offset: 100, scale: 0.94, opacity: 0.75 },
]

const normalizeKeyframes = (config: ChartAnimationConfig): NormalizedKeyframe[] => {
  const frames =
    Array.isArray(config.keyframes) && config.keyframes.length >= 2
      ? config.keyframes
      : buildDefaultKeyframes()

  const normalized = frames.map((frame, index) => {
    const total = Math.max(frames.length - 1, 1)
    const fallbackOffset = Math.round((index / total) * 100)
    const offset = Math.min(100, Math.max(0, frame.offset ?? fallbackOffset))
    return { ...frame, offset }
  })

  normalized.sort((a, b) => a.offset - b.offset)

  const first = normalized[0]
  if (first && first.offset !== 0) {
    normalized.unshift({ ...first, offset: 0 })
  }

  const last = normalized[normalized.length - 1]
  if (last && last.offset !== 100) {
    normalized.push({ ...last, offset: 100 })
  }

  return normalized
}

const frameToGsapProps = (frame: AnimationKeyframe): Record<string, number | string> => {
  const props: Record<string, number | string> = {}
  if (typeof frame.scale === 'number') props.scale = frame.scale
  if (typeof frame.scaleX === 'number') props.scaleX = frame.scaleX
  if (typeof frame.scaleY === 'number') props.scaleY = frame.scaleY
  if (typeof frame.translateX === 'number') props.x = frame.translateX
  if (typeof frame.translateY === 'number') props.y = frame.translateY
  if (typeof frame.rotate === 'number') props.rotation = frame.rotate
  if (typeof frame.opacity === 'number') props.opacity = frame.opacity

  const filters: string[] = []
  if (typeof frame.blur === 'number') filters.push(`blur(${frame.blur}px)`)
  if (typeof frame.brightness === 'number') filters.push(`brightness(${frame.brightness})`)
  if (typeof frame.saturate === 'number') filters.push(`saturate(${frame.saturate})`)
  if (typeof frame.hueRotate === 'number') filters.push(`hue-rotate(${frame.hueRotate}deg)`)
  if (filters.length) props.filter = filters.join(' ')

  return props
}

const applyHighchartsCssAnimation = (
  chart: any,
  config: ChartAnimationConfig,
  uniqueId: string,
): (() => void) => {
  const container = chart?.container as HTMLElement | undefined
  if (!container) return () => {}

  const keyframesCss = generateCSSKeyframes(config, uniqueId)
  const styleEl = document.createElement('style')
  styleEl.setAttribute('data-chart-animation', uniqueId)
  styleEl.textContent = keyframesCss
  document.head.appendChild(styleEl)

  const targetSelector = resolveTargetSelector(chart?.options?.chart?.type, config.target)
  const timeoutId =
    typeof window !== 'undefined'
      ? window.setTimeout(() => {
          const elements = container.querySelectorAll(targetSelector)
          const totalElements = elements.length

          if (totalElements === 0) {
            console.warn('No elements found for animation selector:', targetSelector)
            return
          }

          elements.forEach((el, index) => {
            const htmlEl = el as HTMLElement
            const staggerDelay = calculateStaggerDelay(index, totalElements, config.stagger)
            const animationCss = generateCSSAnimation(config, uniqueId, staggerDelay)
            htmlEl.style.transformOrigin = 'center center'
            htmlEl.style.animation = animationCss
            htmlEl.dataset.animationCleanup = uniqueId
          })
        }, 100)
      : null

  return () => {
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId)
    }
    if (styleEl.parentNode) {
      styleEl.remove()
    }
    const elements = container.querySelectorAll(`[data-animation-cleanup="${uniqueId}"]`)
    elements.forEach((el) => {
      const htmlEl = el as HTMLElement
      htmlEl.style.animation = ''
      delete htmlEl.dataset.animationCleanup
      if (htmlEl.style.transformOrigin === 'center center') {
        htmlEl.style.removeProperty('transform-origin')
      }
    })
  }
}

const applyHighchartsGsapAnimation = async (
  chart: any,
  config: ChartAnimationConfig,
  uniqueId: string,
): Promise<(() => void) | null> => {
  const gsap = await loadGsap()
  if (!gsap) return null
  if (typeof window === 'undefined') return null

  const container = chart?.container as HTMLElement | undefined
  if (!container) return null

  const selector = resolveTargetSelector(chart?.options?.chart?.type, config.target)
  const elements = Array.from(container.querySelectorAll(selector)) as HTMLElement[]
  if (!elements.length) return null

  const frames = normalizeKeyframes(config)
  if (frames.length < 2) return null

  const totalDurationMs = Math.max(config.duration || 0, 1)
  const repeat = config.iterations === 'infinite' ? -1 : Math.max(0, (config.iterations ?? 1) - 1)
  const direction = config.direction ?? 'normal'
  const yoyo = direction === 'alternate' || direction === 'alternate-reverse'
  const ease = mapGsapEase(config.easing)
  const baseDelayMs = config.delay ?? 0

  const timelines: gsap.core.Timeline[] = []
  const elementOrigins: Array<{ element: HTMLElement; origin: string }> = []

  elements.forEach((element, index) => {
    const staggerDelay = calculateStaggerDelay(index, elements.length, config.stagger)
    const timeline = gsap.timeline({
      delay: (baseDelayMs + staggerDelay) / 1000,
      repeat,
      yoyo,
      defaults: { ease },
    })

    elementOrigins.push({ element, origin: element.style.transformOrigin })
    gsap.set(element, { transformOrigin: '50% 50%' })

    const firstProps = frameToGsapProps(frames[0])
    if (Object.keys(firstProps).length) {
      timeline.set(element, firstProps)
    }

    for (let i = 1; i < frames.length; i++) {
      const prev = frames[i - 1]
      const next = frames[i]
      const delta = Math.max(next.offset - prev.offset, 0)
      if (delta <= 0) continue
      const durationSec = Math.max((delta / 100) * (totalDurationMs / 1000), 0.0001)
      const props = frameToGsapProps(next)
      if (Object.keys(props).length === 0) continue
      timeline.to(element, props, durationSec)
    }

    if (direction === 'reverse' || direction === 'alternate-reverse') {
      timeline.progress(1)
      timeline.reverse()
    }

    timelines.push(timeline)
  })

  return () => {
    timelines.forEach((timeline) => {
      try {
        timeline.kill()
      } catch {
        // ignore
      }
    })
    elementOrigins.forEach(({ element, origin }) => {
      if (origin) {
        element.style.transformOrigin = origin
      } else {
        element.style.removeProperty('transform-origin')
      }
    })
    elements.forEach((element) => {
      try {
        gsap.set(element, { clearProps: 'filter,opacity,transform' })
      } catch {
        // ignore
      }
    })
  }
}

// Main animation application function
export function applyHighchartsAnimation(
  chart: any,
  config: ChartAnimationConfig,
  uniqueId: string,
): () => void {
  const container = chart?.container as HTMLElement | undefined
  if (!container) return () => {}

  const cleanupFns: Array<() => void> = []
  let disposed = false

  const cssCleanup = applyHighchartsCssAnimation(chart, config, uniqueId)
  cleanupFns.push(cssCleanup)

  ;(async () => {
    try {
      const gsapCleanup = await applyHighchartsGsapAnimation(chart, config, uniqueId)
      if (!gsapCleanup) return
      if (disposed) {
        gsapCleanup()
        return
      }
      cssCleanup()
      const cssIndex = cleanupFns.indexOf(cssCleanup)
      if (cssIndex >= 0) cleanupFns.splice(cssIndex, 1)
      cleanupFns.push(gsapCleanup)
    } catch (error) {
      console.warn('GSAP animation failed, keeping CSS fallback.', error)
    }
  })()

  return () => {
    disposed = true
    while (cleanupFns.length) {
      const cleanup = cleanupFns.pop()
      try {
        cleanup?.()
      } catch {
        // ignore
      }
    }
  }
}

// Convert legacy animation format to new system
export function convertLegacyPreset(legacyProperties: any): ChartAnimationConfig {
  const duration = legacyProperties.duration || 2000
  const easing = (legacyProperties.easing || 'easeInOut') as EasingFunction
  
  let keyframes: AnimationKeyframe[] = []
  
  if (Array.isArray(legacyProperties.keyframes) && legacyProperties.keyframes.length >= 2) {
    keyframes = legacyProperties.keyframes.map((frame: any, index: number) => {
      const total = legacyProperties.keyframes.length - 1
      const offset = Math.round((index / total) * 100)
      
      return {
        offset,
        scale: frame.scale,
        translateX: frame.x,
        translateY: frame.y,
        rotate: frame.rotate,
        opacity: frame.opacity
      }
    })
  } else if (legacyProperties.direction === 'x' || legacyProperties.direction === 'y') {
    const axis = legacyProperties.direction
    const offset = legacyProperties.offset || (axis === 'x' ? 120 : 80)
    
    keyframes = [
      { offset: 0, ...(axis === 'x' ? { translateX: offset } : { translateY: offset }), opacity: 0 },
      { offset: 50, ...(axis === 'x' ? { translateX: 0 } : { translateY: 0 }), opacity: 1 },
      { offset: 100, ...(axis === 'x' ? { translateX: -offset } : { translateY: -offset }), opacity: 0 }
    ]
  } else if (Array.isArray(legacyProperties.colorCycle) && legacyProperties.colorCycle.length === 2) {
    const [start, end] = legacyProperties.colorCycle
    keyframes = [
      { offset: 0, brightness: start },
      { offset: 50, brightness: end },
      { offset: 100, brightness: start }
    ]
  } else {
    // Default pulse
    keyframes = [
      { offset: 0, scale: 0.94, opacity: 0.7 },
      { offset: 50, scale: 1.05, opacity: 1 },
      { offset: 100, scale: 0.94, opacity: 0.7 }
    ]
  }
  
  return {
    target: 'bars',
    duration,
    easing,
    iterations: 'infinite',
    direction: 'alternate',
    stagger: { enabled: true, delay: 80, from: 'start' },
    keyframes
  }
}
