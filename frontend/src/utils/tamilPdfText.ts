import { jsPDF } from 'jspdf'
import type { TextOptionsLight } from 'jspdf'
import tamilFontUrl from './assets/tamil/NotoSansTamil[wdth,wght].ttf?url'

export const TAMIL_PDF_FONT_FAMILY = 'LSInteriorsNotoSansTamil'

type PdfTextAlignment = 'left' | 'center' | 'right'
type PdfTextColor = readonly [number, number, number]

export interface TamilTextRenderOptions {
  align?: PdfTextAlignment
  color?: PdfTextColor
  fontSizePt?: number
  fontWeight?: 'normal' | 'bold'
  lineHeightFactor?: number
  maxHeightMm?: number
  maxLines?: number
  maxWidthMm?: number
  minFontSizePt?: number
  verticalAlign?: 'baseline' | 'middle'
}

export interface RenderedTamilTextLine {
  dataUrl: string
  heightMm: number
  offsetXmm: number
  offsetYmm: number
  widthMm: number
}

export type AddPdfTextOptions = Omit<TextOptionsLight, 'align'> & TamilTextRenderOptions

const RENDER_SCALE = 2
const PADDING_PX = 2
const MILLIMETERS_PER_CSS_PIXEL = 25.4 / 96

let fontLoadPromise: Promise<void> | undefined
let fontBytes: ArrayBuffer | undefined
let fontDataUrlPromise: Promise<string> | undefined

export function containsTamilText(text: string): boolean {
  return /[\u0B80-\u0BFF]/u.test(text)
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown font or canvas error'
}

async function ensureTamilFontLoaded(): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') {
    throw new Error('Tamil PDF rendering requires browser font and canvas support')
  }

  if (!fontLoadPromise) {
    fontLoadPromise = (async () => {
      const response = await fetch(tamilFontUrl)
      if (!response.ok) {
        throw new Error(`Bundled font request failed with status ${response.status}`)
      }

      fontBytes = await response.arrayBuffer()
      const fontFace = new FontFace(
        TAMIL_PDF_FONT_FAMILY,
        fontBytes,
        { weight: '100 900' },
      )
      const loadedFace = await fontFace.load()
      document.fonts.add(loadedFace)

      if (!document.fonts.check(`400 16px "${TAMIL_PDF_FONT_FAMILY}"`)) {
        throw new Error('The bundled Noto Sans Tamil font is unavailable')
      }
    })().catch((error: unknown) => {
      fontLoadPromise = undefined
      fontBytes = undefined
      fontDataUrlPromise = undefined
      throw new Error(
        `Unable to load the bundled Tamil PDF font: ${getErrorMessage(error)}`,
        { cause: error }
      )
    })
  }

  await fontLoadPromise
}

export async function loadTamilPdfFont(): Promise<number> {
  await ensureTamilFontLoaded()
  if (!fontBytes) throw new Error('Bundled Tamil font data is unavailable')
  return fontBytes.byteLength
}

function getFontDataUrl(): Promise<string> {
  if (!fontDataUrlPromise) {
    fontDataUrlPromise = (async () => {
      await ensureTamilFontLoaded()
      if (!fontBytes) throw new Error('Bundled Tamil font data is unavailable')

      const bytes = new Uint8Array(fontBytes)
      let binary = ''
      const chunkSize = 0x8000
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
      }
      return `data:font/ttf;base64,${btoa(binary)}`
    })().catch((error: unknown) => {
      fontDataUrlPromise = undefined
      throw new Error(
        `Unable to prepare the Tamil SVG font: ${getErrorMessage(error)}`,
        { cause: error }
      )
    })
  }

  return fontDataUrlPromise
}

function getRgbFromPdfColor(color: string): PdfTextColor {
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1]
  if (hex) {
    const expanded =
      hex.length === 3
        ? hex.split('').map((digit) => `${digit}${digit}`).join('')
        : hex
    return [
      Number.parseInt(expanded.slice(0, 2), 16),
      Number.parseInt(expanded.slice(2, 4), 16),
      Number.parseInt(expanded.slice(4, 6), 16),
    ]
  }

  const rgb = color.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]

  const gray = Number(color)
  if (Number.isFinite(gray)) {
    const channel = Math.round(Math.max(0, Math.min(1, gray)) * 255)
    return [channel, channel, channel]
  }

  return [0, 0, 0]
}

function makeFontCss(fontSizePt: number, weight: 'normal' | 'bold'): string {
  const weightValue = weight === 'bold' ? 700 : 400
  const fontSizePx = fontSizePt * (96 / 72)
  return `${weightValue} ${fontSizePx}px "${TAMIL_PDF_FONT_FAMILY}"`
}

function createMeasurementContext(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create a canvas measurement context')
  return context
}

function getGraphemes(text: string): string[] {
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('ta', { granularity: 'grapheme' })
    return Array.from(segmenter.segment(text), (segment) => segment.segment)
  }
  return Array.from(text)
}

function wrapText(
  text: string,
  maxWidthPx: number | undefined,
  context: CanvasRenderingContext2D,
): string[] {
  if (maxWidthPx === undefined || context.measureText(text).width <= maxWidthPx) {
    return [text]
  }

  const lines: string[] = []
  let currentLine = ''

  const appendWord = (word: string) => {
    const candidate = currentLine + word
    if (context.measureText(candidate).width <= maxWidthPx) {
      currentLine = candidate
      return
    }

    if (currentLine.trim()) lines.push(currentLine.trimEnd())
    currentLine = ''

    for (const grapheme of getGraphemes(word)) {
      if (
        currentLine &&
        context.measureText(currentLine + grapheme).width > maxWidthPx
      ) {
        lines.push(currentLine)
        currentLine = ''
      }
      currentLine += grapheme
    }
  }

  for (const line of text.split(/\r?\n/u)) {
    currentLine = ''
    const tokens = line.match(/\s+|\S+/gu) || ['']
    for (const token of tokens) {
      if (/^\s+$/u.test(token)) {
        if (
          currentLine &&
          context.measureText(currentLine + token).width <= maxWidthPx
        ) {
          currentLine += token
        }
      } else {
        appendWord(token)
      }
    }
    lines.push(currentLine.trimEnd())
  }

  return lines
}

function rasterizeLine(
  text: string,
  fontSizePt: number,
  align: PdfTextAlignment,
  weight: 'normal' | 'bold',
  color: PdfTextColor,
): RenderedTamilTextLine {
  const measureContext = createMeasurementContext()
  measureContext.font = makeFontCss(fontSizePt, weight)
  measureContext.textAlign = align
  measureContext.textBaseline = 'alphabetic'
  const metrics = measureContext.measureText(text)

  const ascent = Math.max(metrics.actualBoundingBoxAscent, fontSizePt * (96 / 72) * 0.7)
  const descent = Math.max(metrics.actualBoundingBoxDescent, fontSizePt * (96 / 72) * 0.2)
  const inkLeft = Math.max(0, metrics.actualBoundingBoxLeft)
  const inkRight = Math.max(0, metrics.actualBoundingBoxRight)
  const logicalWidth = Math.max(
    1,
    metrics.width,
    inkLeft + inkRight
  ) + PADDING_PX * 2
  const logicalHeight = Math.max(1, ascent + descent + PADDING_PX * 2)
  const anchorX =
    align === 'left'
      ? PADDING_PX + inkLeft
      : align === 'right'
        ? logicalWidth - PADDING_PX - inkRight
        : logicalWidth / 2
  const baselineY = PADDING_PX + ascent

  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(logicalWidth * RENDER_SCALE)
  canvas.height = Math.ceil(logicalHeight * RENDER_SCALE)

  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create a canvas for Tamil PDF text')

  context.scale(RENDER_SCALE, RENDER_SCALE)
  context.font = makeFontCss(fontSizePt, weight)
  context.textAlign = align
  context.textBaseline = 'alphabetic'
  context.direction = 'ltr'
  context.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`
  context.fillText(text, anchorX, baselineY)

  let dataUrl: string
  try {
    dataUrl = canvas.toDataURL('image/png')
  } catch (error) {
    throw new Error(
      `Unable to rasterize Tamil PDF text: ${getErrorMessage(error)}`,
      { cause: error }
    )
  }

  return {
    dataUrl,
    widthMm: logicalWidth * MILLIMETERS_PER_CSS_PIXEL,
    heightMm: logicalHeight * MILLIMETERS_PER_CSS_PIXEL,
    offsetXmm: -anchorX * MILLIMETERS_PER_CSS_PIXEL,
    offsetYmm: -baselineY * MILLIMETERS_PER_CSS_PIXEL,
  }
}

export async function renderTamilTextToPng(
  text: string | readonly string[],
  options: TamilTextRenderOptions = {},
): Promise<{ fontSizePt: number; lines: RenderedTamilTextLine[] }> {
  await ensureTamilFontLoaded()

  const sourceLines = (Array.isArray(text) ? text : [text]) as readonly string[]
  const initialFontSize = options.fontSizePt ?? 10
  const minimumFontSize = options.minFontSizePt ?? Math.min(initialFontSize, 6)
  const maxWidthPx =
    options.maxWidthMm === undefined
      ? undefined
      : options.maxWidthMm / MILLIMETERS_PER_CSS_PIXEL - PADDING_PX * 2
  const maxLines = options.maxLines ?? Number.POSITIVE_INFINITY
  const maxHeightMm = options.maxHeightMm ?? Number.POSITIVE_INFINITY
  const lineHeightFactor = options.lineHeightFactor ?? 1
  const context = createMeasurementContext()

  for (
    let fontSizePt = initialFontSize;
    fontSizePt >= minimumFontSize;
    fontSizePt = Math.max(minimumFontSize, fontSizePt - 0.5)
  ) {
    context.font = makeFontCss(fontSizePt, options.fontWeight ?? 'normal')
    const wrappedLines = sourceLines.flatMap((line) =>
      wrapText(line, maxWidthPx, context),
    )
    const lineHeightMm = (fontSizePt * 25.4 / 72) * lineHeightFactor
    if (
      wrappedLines.length > maxLines ||
      wrappedLines.length * lineHeightMm > maxHeightMm
    ) {
      if (fontSizePt === minimumFontSize) break
      continue
    }

    const color = options.color ?? [0, 0, 0]
    return {
      fontSizePt,
      lines: wrappedLines.map((line) =>
        rasterizeLine(
          line,
          fontSizePt,
          options.align ?? 'left',
          options.fontWeight ?? 'normal',
          color,
        ),
      ),
    }
  }

  throw new Error('Tamil PDF text does not fit the available space')
}

export async function addPdfText(
  doc: jsPDF,
  text: string | string[],
  x: number,
  y: number,
  options: AddPdfTextOptions = {},
): Promise<void> {
  const allText = Array.isArray(text) ? text.join('\n') : text
  const {
    fontSizePt,
    minFontSizePt,
    maxHeightMm,
    maxLines,
    maxWidthMm,
    fontWeight,
    color,
    verticalAlign,
    ...nativeOptions
  } = options

  if (!containsTamilText(allText)) {
    doc.text(text, x, y, nativeOptions)
    return
  }

  const rendered = await renderTamilTextToPng(text, {
    align: options.align === 'center' || options.align === 'right'
      ? options.align
      : 'left',
    color: color ?? getRgbFromPdfColor(doc.getTextColor()),
    fontSizePt: fontSizePt ?? doc.getFontSize(),
    fontWeight: fontWeight ?? (doc.getFont().fontStyle.includes('bold') ? 'bold' : 'normal'),
    lineHeightFactor: options.lineHeightFactor ?? doc.getLineHeightFactor(),
    maxHeightMm,
    maxLines,
    maxWidthMm,
    minFontSizePt,
  })

  const lineHeightMm =
    (rendered.fontSizePt * 25.4 / 72) * (options.lineHeightFactor ?? doc.getLineHeightFactor())
  const verticalOffsetMm =
    verticalAlign === 'middle'
      ? -((rendered.lines.length - 1) * lineHeightMm) / 2
      : 0
  rendered.lines.forEach((line, index) => {
    if (!line.dataUrl) return
    doc.addImage({
      imageData: line.dataUrl,
      format: 'PNG',
      x: x + line.offsetXmm,
      y: y + verticalOffsetMm + line.offsetYmm + index * lineHeightMm,
      width: line.widthMm,
      height: line.heightMm,
      compression: 'FAST',
    })
  })
}

export async function serializeSvgForPdf(svg: SVGSVGElement): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const tamilTextNodes = Array.from(clone.querySelectorAll('text')).filter(
    (node) => containsTamilText(node.textContent || ''),
  )

  if (tamilTextNodes.length === 0) {
    return new XMLSerializer().serializeToString(clone)
  }

  const fontDataUrl = await getFontDataUrl()
  const svgNamespace = 'http://www.w3.org/2000/svg'
  const style = clone.ownerDocument.createElementNS(svgNamespace, 'style')
  style.textContent =
    `@font-face { font-family: "${TAMIL_PDF_FONT_FAMILY}"; ` +
    `src: url("${fontDataUrl}") format("truetype"); font-weight: 100 900; }`
  clone.insertBefore(style, clone.firstChild)

  tamilTextNodes.forEach((node) =>
    node.setAttribute('font-family', TAMIL_PDF_FONT_FAMILY),
  )

  return new XMLSerializer().serializeToString(clone)
}
