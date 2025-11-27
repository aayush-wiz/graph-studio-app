import type { CSSProperties } from 'react'
import type { AnimationPreset } from '../types/api'
import type { AnimationTarget, ChartAnimationConfig, AnimationKeyframe, EasingFunction } from './chart-animations'
import { convertLegacyPreset } from './chart-animations'

export type AnimationCssDefinition = {
  keyframes: string
  style: CSSProperties
  styleText: string
}

const easingMap: Record<string, string | number[]> = {
  linear: 'linear',
  ease: 'ease-in-out',
  easeInOut: 'ease-in-out',
  easeIn: 'ease-in',
  easeOut: 'ease-out',
}

const camelToKebab = (value: string) => value.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`)

const styleObjectToText = (style: CSSProperties): string =>
  Object.entries(style)
    .filter(([, val]) => val !== undefined && val !== null)
    .map(([key, val]) => `${camelToKebab(key)}:${val}`)
    .join(';')

export const buildAnimationCssFromPreset = (preset: AnimationPreset | null, seed = 'graph'): AnimationCssDefinition | null => {
  if (!preset) return null
  const properties = preset.properties ?? {}
  const duration = typeof properties.duration === 'number' ? properties.duration : 2000
  const easing = typeof properties.easing === 'string' ? easingMap[properties.easing] ?? 'ease-in-out' : 'ease-in-out'
  const easingCss = typeof easing === 'string' ? easing : 'ease-in-out'
  const keyframeName = `graphstudio_anim_${preset.id.replace(/[^a-z0-9]/gi, '')}_${seed.replace(/[^a-z0-9]/gi, '')}`

  let keyframesBody = ''
  let animationDirection: CSSProperties['animationDirection'] = 'normal'

  if (Array.isArray(properties.keyframes) && properties.keyframes.length >= 2) {
    const total = properties.keyframes.length - 1
    keyframesBody = properties.keyframes
      .map((frame, index) => {
        const pct = Math.round((index / total) * 100)
        const rules: string[] = []
        const transforms: string[] = []
        if (typeof frame.scale === 'number') transforms.push(`scale(${frame.scale})`)
        if (typeof frame.x === 'number') transforms.push(`translateX(${frame.x}px)`)
        if (typeof frame.y === 'number') transforms.push(`translateY(${frame.y}px)`)
        if (typeof frame.rotate === 'number') transforms.push(`rotate(${frame.rotate}deg)`)
        if (transforms.length) rules.push(`transform:${transforms.join(' ')};`)
        if (typeof frame.opacity === 'number') rules.push(`opacity:${Math.min(Math.max(frame.opacity, 0), 1)};`)
        if (!rules.length) rules.push('transform:scale(1);opacity:1;')
        return `${pct}% { ${rules.join(' ')} }`
      })
      .join('\n')
  } else if (properties.direction === 'x' || properties.direction === 'y') {
    const axis = properties.direction === 'x' ? 'X' : 'Y'
    const offset = typeof properties.offset === 'number' ? properties.offset : properties.direction === 'x' ? 120 : 80
    animationDirection = 'alternate'
    keyframesBody = `
0% { transform: translate${axis}(${offset}px); opacity: 0; }
50% { transform: translate${axis}(0px); opacity: 1; }
100% { transform: translate${axis}(-${offset}px); opacity: 0; }`.trim()
  } else if (Array.isArray(properties.colorCycle) && properties.colorCycle.length === 2) {
    const [start, end] = properties.colorCycle as number[]
    keyframesBody = `
0% { filter: brightness(${start}); }
50% { filter: brightness(${end}); }
100% { filter: brightness(${start}); }`.trim()
  } else {
    animationDirection = 'alternate'
    keyframesBody = `
0% { transform: scale(0.94); opacity: 0.75; }
50% { transform: scale(1.06); opacity: 1; }
100% { transform: scale(0.94); opacity: 0.75; }`.trim()
  }

  const keyframes = `@keyframes ${keyframeName} {\n${keyframesBody}\n}`
  const style: CSSProperties = {
    animationName: keyframeName,
    animationDuration: `${duration}ms`,
    animationTimingFunction: easingCss,
    animationIterationCount: 'infinite',
    animationDirection,
  }

  return {
    keyframes,
    style,
    styleText: styleObjectToText(style),
  }
}

const VALID_DIRECTIONS = new Set<NonNullable<ChartAnimationConfig['direction']>>([
  'normal',
  'reverse',
  'alternate',
  'alternate-reverse',
])

const VALID_FILL_MODES = new Set<NonNullable<ChartAnimationConfig['fillMode']>>([
  'none',
  'forwards',
  'backwards',
  'both',
])

const VALID_EASINGS = new Set<EasingFunction>([
  'linear',
  'ease',
  'easeInOut',
  'easeIn',
  'easeOut',
  'easeInQuad',
  'easeOutQuad',
  'easeInOutQuad',
  'easeInCubic',
  'easeOutCubic',
  'easeInOutCubic',
  'easeInBack',
  'easeOutBack',
  'easeInOutBack',
])

const toNumber = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const toAnimationTarget = (value: unknown, fallback: AnimationTarget): AnimationTarget => {
  if (typeof value !== 'string') return fallback
  const normalized = value.toLowerCase()
  if (normalized === 'bars' || normalized === 'bar') return 'bars'
  if (normalized === 'points' || normalized === 'point') return 'points'
  if (normalized === 'slices' || normalized === 'slice' || normalized === 'pie') return 'slices'
  if (normalized === 'cells' || normalized === 'cell' || normalized === 'heatmap') return 'cells'
  if (normalized === 'lines' || normalized === 'line' || normalized === 'area') return 'lines'
  return fallback
}

const toDirection = (value: unknown): ChartAnimationConfig['direction'] | undefined => {
  if (typeof value !== 'string') return undefined
  const normalized = value.toLowerCase() as NonNullable<ChartAnimationConfig['direction']>
  return VALID_DIRECTIONS.has(normalized) ? normalized : undefined
}

const toFillMode = (value: unknown): ChartAnimationConfig['fillMode'] | undefined => {
  if (typeof value !== 'string') return undefined
  const normalized = value.toLowerCase() as NonNullable<ChartAnimationConfig['fillMode']>
  return VALID_FILL_MODES.has(normalized) ? normalized : undefined
}

const toEasing = (value: unknown): EasingFunction => {
  if (typeof value === 'string' && VALID_EASINGS.has(value as EasingFunction)) {
    return value as EasingFunction
  }
  return 'easeInOut'
}

const toIterations = (
  iterationsValue: unknown,
  loopValue: unknown,
): ChartAnimationConfig['iterations'] | undefined => {
  if (iterationsValue === 'infinite') return 'infinite'
  if (typeof iterationsValue === 'number' && iterationsValue > 0) {
    return Math.floor(iterationsValue)
  }
  if (loopValue === true) return 'infinite'
  return undefined
}

const toStagger = (value: unknown): ChartAnimationConfig['stagger'] | undefined => {
  if (!value || typeof value !== 'object') return undefined
  const input = value as Record<string, unknown>
  const delay = toNumber(input.delay, 0)
  if (!delay) return undefined
  const from = typeof input.from === 'string' ? input.from : 'start'
  return {
    enabled: input.enabled === false ? false : true,
    delay,
    from: from === 'end' || from === 'center' || from === 'random' ? from : 'start',
  }
}

const normalizeKeyframesProperty = (value: unknown): AnimationKeyframe[] => {
  if (!Array.isArray(value)) return []
  return value
    .map((frame) => {
      if (!frame || typeof frame !== 'object') return null
      const source = frame as Record<string, unknown>
      const normalized: AnimationKeyframe = {}
      if (typeof source.offset === 'number') normalized.offset = source.offset
      if (typeof source.scale === 'number') normalized.scale = source.scale
      if (typeof source.scaleX === 'number') normalized.scaleX = source.scaleX
      if (typeof source.scaleY === 'number') normalized.scaleY = source.scaleY
      if (typeof source.x === 'number') normalized.translateX = source.x
      if (typeof source.translateX === 'number') normalized.translateX = source.translateX
      if (typeof source.y === 'number') normalized.translateY = source.y
      if (typeof source.translateY === 'number') normalized.translateY = source.translateY
      if (typeof source.rotate === 'number') normalized.rotate = source.rotate
      if (typeof source.opacity === 'number') normalized.opacity = source.opacity
      if (typeof source.blur === 'number') normalized.blur = source.blur
      if (typeof source.brightness === 'number') normalized.brightness = source.brightness
      if (typeof source.saturate === 'number') normalized.saturate = source.saturate
      if (typeof source.hueRotate === 'number') normalized.hueRotate = source.hueRotate
      const hasEffect =
        normalized.opacity !== undefined ||
        normalized.scale !== undefined ||
        normalized.scaleX !== undefined ||
        normalized.scaleY !== undefined ||
        normalized.translateX !== undefined ||
        normalized.translateY !== undefined ||
        normalized.rotate !== undefined ||
        normalized.blur !== undefined ||
        normalized.brightness !== undefined ||
        normalized.saturate !== undefined ||
        normalized.hueRotate !== undefined
      if (!hasEffect && normalized.offset === undefined) {
        return null
      }
      return normalized
    })
    .filter((frame): frame is AnimationKeyframe => frame !== null)
}

export const buildChartAnimationConfigFromPreset = (
  preset: AnimationPreset | null,
  fallbackTarget: AnimationTarget,
): ChartAnimationConfig | null => {
  if (!preset) return null
  const properties = preset.properties ?? null
  if (!properties || typeof properties !== 'object') return null

  const props = properties as Record<string, unknown>
  const keyframes = normalizeKeyframesProperty(props.keyframes)

  if (keyframes.length < 2 || (typeof props.direction === 'string' && (props.direction === 'x' || props.direction === 'y'))) {
    const legacy = convertLegacyPreset(props)
    return {
      ...legacy,
      target: fallbackTarget,
    }
  }

  const duration = toNumber(props.duration, 2000)
  const delay = toNumber(props.delay, 0)
  const easing = toEasing(props.easing)
  const iterations = toIterations(props.iterations, props.loop)
  const direction = toDirection(props.direction)
  const fillMode = toFillMode(props.fillMode)
  const stagger = toStagger(props.stagger)

  return {
    target: toAnimationTarget(props.target, fallbackTarget),
    duration,
    delay: delay > 0 ? delay : undefined,
    easing,
    iterations,
    direction,
    fillMode,
    stagger,
    keyframes,
  }
}
