import type { Chart } from 'highcharts'

export type AnimationExportFormat = 'mp4' | 'gif'

export interface AnimationExportOptions {
  fps?: number
  durationMs?: number
  progressCallback?: (progress: number) => void
  cssClassToken?: string | null
  keyframesText?: string | null
  staggerPointMs?: number
  staggerSeriesMs?: number
}

const MP4_MIME_TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1.4D401E', 'video/mp4'] as const

const DEFAULT_CAPTURE_FPS = 24
const DEFAULT_CAPTURE_DURATION = 3500
const MIN_CAPTURE_DURATION = 1200
const MAX_CAPTURE_DURATION = 12000

const DURATION_REGEX = /animation-duration\s*:\s*([0-9]*\.?[0-9]+)(ms|s)/i
const ITERATION_REGEX = /animation-iteration-count\s*:\s*(infinite|[0-9]*\.?[0-9]+)/i

const ensureCanvasContext = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Unable to acquire 2D context for export.')
  return ctx
}

const normaliseDuration = (candidate: number | undefined): number => {
  if (!candidate || Number.isNaN(candidate)) return DEFAULT_CAPTURE_DURATION
  return Math.min(Math.max(candidate, MIN_CAPTURE_DURATION), MAX_CAPTURE_DURATION)
}

const extractDurationFromStyle = (styleText?: string | null): number | undefined => {
  if (!styleText) return undefined
  const durationMatch = styleText.match(DURATION_REGEX)
  if (!durationMatch) return undefined
  const [, value, unit] = durationMatch
  if (!value) return undefined
  const base = unit === 's' ? Number(value) * 1000 : Number(value)
  if (!Number.isFinite(base)) return undefined
  const iterationMatch = styleText.match(ITERATION_REGEX)
  if (!iterationMatch) return base
  const [, rawIterations] = iterationMatch
  if (!rawIterations || rawIterations.toLowerCase() === 'infinite') {
    return base * 3
  }
  const iterations = Number(rawIterations)
  if (!Number.isFinite(iterations) || iterations <= 0) return base
  return base * iterations
}

// Serialize current SVG to an image that can be drawn on canvas
const svgToImageBitmap = async (
  svg: SVGSVGElement,
  width: number,
  height: number,
  styleText?: string | null,
): Promise<ImageBitmap | HTMLImageElement> => {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))

  // Inline animation styles if provided so the snapshot reflects current visuals
  if (styleText && styleText.trim().length) {
    const styleEl = document.createElement('style')
    styleEl.textContent = styleText
    clone.insertBefore(styleEl, clone.firstChild)
  }

  const serializer = new XMLSerializer()
  const markup = serializer.serializeToString(clone)
  const blob = new Blob([markup], { type: 'image/svg+xml' })

  // Prefer ImageBitmap for speed; fall back to HTMLImageElement if unavailable
  try {
    // Some browsers do not support SVG inputs to createImageBitmap; hence the try/catch
    const bitmap = await (window as any).createImageBitmap(blob)
    return bitmap
  } catch {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => {
        URL.revokeObjectURL(url)
        resolve()
      }
      img.onerror = (e) => {
        URL.revokeObjectURL(url)
        reject(e)
      }
      img.src = url
    })
    return img
  }
}

// Build per-frame CSS using negative delays to match current progress
const createPerFrameCssBuilder = (
  svg: SVGSVGElement,
  baseStyleText?: string | null,
  keyframesText?: string | null,
  pointStaggerMs: number = 80,
  seriesStaggerMs: number = 180,
) => {
  const pointNodes = Array.from(
    svg.querySelectorAll(
      '.highcharts-series .highcharts-point, .highcharts-heatmap-series .highcharts-point, .highcharts-pie-series .highcharts-point',
    ),
  )
  const dataLabelNodes = Array.from(
    svg.querySelectorAll('.highcharts-data-labels .highcharts-data-label'),
  )
  const xAxisLabelNodes = Array.from(
    svg.querySelectorAll('.highcharts-xaxis-labels text'),
  )
  const yAxisLabelNodes = Array.from(
    svg.querySelectorAll('.highcharts-yaxis-labels text'),
  )
  const seriesNodes = Array.from(svg.querySelectorAll('.highcharts-series'))
  // Extract robust series-specific class tokens (e.g., highcharts-series-0)
  const seriesClassTokens: (string | null)[] = seriesNodes.map((el) => {
    const classes = Array.from((el as Element).classList)
    return classes.find((c) => /highcharts-series-\d+/.test(c)) ?? null
  })

  const hasStyle = !!(baseStyleText && baseStyleText.trim().length)
  const hasKeyframes = !!(keyframesText && keyframesText.trim().length)
  const animateAxisLabels = !!(hasStyle && !/(transform|opacity|filter|translate|scale)/i.test(String(baseStyleText)))

  return (elapsedMs: number): string => {
    if (!hasStyle) return hasKeyframes ? String(keyframesText) : ''
    const cssParts: string[] = []
    if (hasKeyframes) cssParts.push(String(keyframesText))

    pointNodes.forEach((_, idx) => {
      const delay = idx * pointStaggerMs - elapsedMs
      cssParts.push(
        `.highcharts-series .highcharts-point:nth-child(${idx + 1}),
.highcharts-heatmap-series .highcharts-point:nth-child(${idx + 1}),
.highcharts-pie-series .highcharts-point:nth-child(${idx + 1}) { ${baseStyleText}; animation-delay:${delay}ms; animation-play-state: paused; animation-fill-mode: both; transform-box: fill-box; transform-origin: center; backface-visibility: hidden; will-change: opacity, transform; }`,
      )
    })

    seriesNodes.forEach((_, sidx) => {
      const delay = sidx * seriesStaggerMs - elapsedMs
      const token = seriesClassTokens[sidx]
      const robustSelector = token
        ? `.highcharts-series.${token} .highcharts-graph, .highcharts-series.${token} .highcharts-area`
        : `.highcharts-series:nth-child(${sidx + 1}) .highcharts-graph, .highcharts-series:nth-child(${sidx + 1}) .highcharts-area`
      cssParts.push(
        `${robustSelector} { ${baseStyleText}; animation-delay:${delay}ms; animation-play-state: paused; animation-fill-mode: both; transform-box: fill-box; transform-origin: center; backface-visibility: hidden; will-change: opacity, transform; }`,
      )
    })

    // Apply animation to data labels for points/slices
    dataLabelNodes.forEach((_, idx) => {
      const delay = idx * pointStaggerMs - elapsedMs
      cssParts.push(
        `.highcharts-data-labels .highcharts-data-label:nth-child(${idx + 1}) { ${baseStyleText}; animation-delay:${delay}ms; animation-play-state: paused; animation-fill-mode: both; transform-box: fill-box; transform-origin: center; }`,
      )
    })

    // Apply animation to axis labels only when style is safe (no transform/opacity)
    if (animateAxisLabels) {
      xAxisLabelNodes.forEach((_, idx) => {
        const delay = idx * pointStaggerMs - elapsedMs
        cssParts.push(
          `.highcharts-xaxis-labels text:nth-child(${idx + 1}) { ${baseStyleText}; animation-delay:${delay}ms; animation-play-state: paused; animation-fill-mode: both; backface-visibility: hidden; will-change: opacity, transform; }`,
        )
      })
      yAxisLabelNodes.forEach((_, idx) => {
        const delay = idx * pointStaggerMs - elapsedMs
        cssParts.push(
          `.highcharts-yaxis-labels text:nth-child(${idx + 1}) { ${baseStyleText}; animation-delay:${delay}ms; animation-play-state: paused; animation-fill-mode: both; backface-visibility: hidden; will-change: opacity, transform; }`,
        )
      })
    }

    return cssParts.join('\n')
  }
}

const renderFrames = async (
  svg: SVGSVGElement,
  canvas: HTMLCanvasElement,
  durationMs: number,
  fps: number,
  onFrame?: (canvas: HTMLCanvasElement) => void,
  progressCallback?: (progress: number) => void,
  styleBuilder?: (elapsedMs: number) => string,
): Promise<void> => {
  const ctx = ensureCanvasContext(canvas)
  const frameInterval = 1000 / fps
  const totalFrames = Math.max(1, Math.round((durationMs / 1000) * fps))

  // Phase 1: pre-render bitmaps to avoid decode lag during recording
  const bitmaps: Array<ImageBitmap | HTMLImageElement> = []
  for (let i = 0; i < totalFrames; i += 1) {
    const elapsedMs = Math.min(durationMs, Math.round(i * frameInterval))
    const cssNow = styleBuilder ? styleBuilder(elapsedMs) : undefined
    const image = await svgToImageBitmap(svg, canvas.width, canvas.height, cssNow)
    bitmaps.push(image)
    // Report progress for pre-render (first half)
    progressCallback?.(Math.min(0.5, ((i + 1) / totalFrames) * 0.5))
  }

  // Phase 2: play back to canvas on a stable cadence
  const startTime = performance.now()
  for (let i = 0; i < bitmaps.length; i += 1) {
    const targetTime = startTime + i * frameInterval
    const now = performance.now()
    const waitMs = targetTime - now
    if (waitMs > 1) {
      await new Promise<void>((resolve) => setTimeout(resolve, waitMs))
    } else {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    }
    const img = bitmaps[i]
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img as any, 0, 0, canvas.width, canvas.height)
    onFrame?.(canvas)
    // Report progress for playback (second half)
    progressCallback?.(0.5 + ((i + 1) / totalFrames) * 0.5)
  }
}

const resetAnimationClass = (svg: SVGSVGElement, cssClassToken?: string | null) => {
  if (!cssClassToken) return
  const host = svg.closest(`.${cssClassToken}`)
  if (!host) return
  host.classList.remove(cssClassToken)
  // Force reflow: prefer HTMLElement.offsetWidth, fallback to getBoundingClientRect for generic Element
  if (host instanceof HTMLElement) {
    void host.offsetWidth
  } else {
    void host.getBoundingClientRect()
  }
  host.classList.add(cssClassToken)
}

export const captureChartAnimation = async (
  chart: Chart | null | undefined,
  styleText: string | null | undefined,
  format: AnimationExportFormat,
  options: AnimationExportOptions = {},
): Promise<{ blob: Blob; mimeType: string }> => {
  if (!chart) throw new Error('Chart is not available for export.')
  const svg = chart.container?.querySelector('svg')
  if (!(svg instanceof SVGSVGElement)) {
    throw new Error('Animated export requires an SVG-based chart.')
  }
  const width = Math.max(1, Math.round(chart.chartWidth ?? svg.clientWidth ?? svg.viewBox.baseVal.width))
  const height = Math.max(1, Math.round(chart.chartHeight ?? svg.clientHeight ?? svg.viewBox.baseVal.height))
  if (!width || !height) {
    throw new Error('Unable to determine chart dimensions for export.')
  }

  resetAnimationClass(svg, options.cssClassToken ?? null)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const fps = options.fps ?? DEFAULT_CAPTURE_FPS
  const estimatedDuration = extractDurationFromStyle(styleText) ?? DEFAULT_CAPTURE_DURATION
  const durationMs = normaliseDuration(options.durationMs ?? estimatedDuration)

  // Build dynamic CSS that advances with time via negative delays
  const cssBuilder = createPerFrameCssBuilder(
    svg,
    styleText ?? null,
    options.keyframesText ?? null,
    options.staggerPointMs ?? 80,
    options.staggerSeriesMs ?? 180,
  )

  if (format === 'mp4') {
    if (typeof (canvas as any).captureStream !== 'function') {
      throw new Error('Canvas captureStream is not supported in this browser.')
    }
    const supportedMime = MP4_MIME_TYPES.find((type) => {
      try {
        return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)
      } catch {
        return false
      }
    })
    if (!supportedMime) {
      throw new Error('MP4 recording is not supported in this browser. Try the GIF option instead.')
    }
    const stream = canvas.captureStream(fps)
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, { mimeType: supportedMime })
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : 'Failed to initialise MediaRecorder.')
    }

    const chunks: BlobPart[] = []
    const recordingPromise = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) chunks.push(event.data)
      }
      recorder.onerror = (event: Event) => {
        const anyEvent = event as any
        const errorObj = anyEvent?.error
        const err =
          errorObj instanceof Error
            ? errorObj
            : new Error(typeof errorObj === 'string' ? errorObj : 'Recording failed.')
        reject(err)
      }
      recorder.onstop = () => resolve(new Blob(chunks, { type: supportedMime }))
    })

    recorder.start()
    await renderFrames(svg, canvas, durationMs, fps, undefined, options.progressCallback, cssBuilder)
    if (recorder.state !== 'inactive') {
      recorder.stop()
    }
    const blob = await recordingPromise
    return { blob, mimeType: supportedMime }
  }

  const frames: string[] = []
  await renderFrames(
    svg,
    canvas,
    durationMs,
    fps,
    (frameCanvas) => {
      frames.push(frameCanvas.toDataURL('image/png'))
    },
    options.progressCallback,
    cssBuilder,
  )

  if (!frames.length) {
    throw new Error('Failed to capture animation frames for GIF export.')
  }

  const { default: gifshot } = await import('gifshot')

  const gifIntervalSec = Math.max(0.06, 1 / fps)
  const result = await new Promise<{ image: string }>((resolve, reject) => {
    gifshot.createGIF(
      {
        images: frames,
        gifWidth: width,
        gifHeight: height,
        frameDuration: gifIntervalSec,
      },
      (payload) => {
        if (payload.error) {
          reject(new Error(payload.errorMsg || 'GIF generation failed.'))
        } else {
          resolve({ image: payload.image })
        }
      },
    )
  })

  const dataUrl = result.image
  const commaIndex = dataUrl.indexOf(',')
  const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }

  return {
    blob: new Blob([bytes], { type: 'image/gif' }),
    mimeType: 'image/gif',
  }
}

