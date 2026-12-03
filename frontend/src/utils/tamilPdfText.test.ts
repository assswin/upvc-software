import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsPDF } from 'jspdf'

const tamil = 'தமிழ்'
const dataUrl = 'data:image/png;base64,dGVzdA=='

function installBrowserMocks(options: {
  fontResponseOk?: boolean
  failCanvasContext?: boolean
  failFillText?: boolean
} = {}) {
  const fillText = vi.fn(() => {
    if (options.failFillText) throw new Error('canvas draw failed')
  })
  const context = {
    direction: 'ltr',
    fillStyle: '',
    font: '',
    measureText(text: string) {
      const fontSizePx = Number(this.font.match(/(\d+(?:\.\d+)?)px/u)?.[1] || 16)
      const width = text.length * fontSizePx * 0.52
      return {
        actualBoundingBoxAscent: fontSizePx * 0.8,
        actualBoundingBoxDescent: fontSizePx * 0.2,
        actualBoundingBoxLeft:
          this.textAlign === 'right'
            ? width
            : this.textAlign === 'center'
              ? width / 2
              : 0,
        actualBoundingBoxRight:
          this.textAlign === 'left'
            ? width
            : this.textAlign === 'center'
              ? width / 2
              : 0,
        width,
      }
    },
    scale: vi.fn(),
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillText,
  }
  const documentMock = {
    createElement: vi.fn(() => ({
      getContext: vi.fn(() => options.failCanvasContext ? null : context),
      toDataURL: vi.fn(() => dataUrl),
    })),
    fonts: {
      add: vi.fn(),
      check: vi.fn(() => true),
    },
  }
  const fetchMock = vi.fn(async () => ({
    ok: options.fontResponseOk ?? true,
    status: options.fontResponseOk === false ? 503 : 200,
    arrayBuffer: async () => new ArrayBuffer(16),
  }))

  class MockFontFace {
    load() {
      return Promise.resolve(this)
    }
  }

  vi.stubGlobal('document', documentMock)
  vi.stubGlobal('FontFace', MockFontFace)
  vi.stubGlobal('fetch', fetchMock)
  return { context, documentMock, fetchMock, fillText }
}

function createPdf() {
  const doc = new jsPDF()
  const text = vi.spyOn(doc, 'text')
  const addImage = vi.spyOn(doc, 'addImage').mockReturnValue(doc)
  return { addImage, doc, text }
}

async function loadUtility() {
  vi.resetModules()
  return import('./tamilPdfText')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Tamil PDF text rendering', () => {
  it('keeps English-only text as native jsPDF text', async () => {
    const { fetchMock } = installBrowserMocks()
    const { addPdfText } = await loadUtility()
    const { addImage, doc, text } = createPdf()

    await addPdfText(doc, 'Window W1 - Clear glass', 10, 12, { align: 'center' })

    expect(text).toHaveBeenCalledWith(
      'Window W1 - Clear glass',
      10,
      12,
      expect.objectContaining({ align: 'center' })
    )
    expect(addImage).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('renders Tamil-only and mixed-script text as transparent FAST PNGs', async () => {
    const { fetchMock, fillText } = installBrowserMocks()
    const { addPdfText } = await loadUtility()
    const { addImage, doc } = createPdf()

    await addPdfText(doc, tamil, 40, 20, { align: 'right' })
    await addPdfText(doc, `Window W1 - ${tamil}`, 40, 30, { align: 'center' })

    expect(fillText).toHaveBeenCalledWith(tamil, expect.any(Number), expect.any(Number))
    expect(fillText).toHaveBeenCalledWith(
      `Window W1 - ${tamil}`,
      expect.any(Number),
      expect.any(Number)
    )
    expect(addImage).toHaveBeenCalledTimes(2)
    expect(addImage).toHaveBeenCalledWith(
      expect.objectContaining({
        compression: 'FAST',
        format: 'PNG',
        imageData: dataUrl,
      })
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('preserves right alignment and anchor positioning', async () => {
    const { context } = installBrowserMocks()
    const { addPdfText, renderTamilTextToPng } = await loadUtility()
    const { addImage, doc } = createPdf()

    const rendered = await renderTamilTextToPng(tamil, {
      align: 'right',
      maxWidthMm: 40,
    })
    await addPdfText(doc, tamil, 50, 20, { align: 'right' })

    expect(context.textAlign).toBe('right')
    expect(rendered.lines[0].widthMm).toBeLessThanOrEqual(40)
    const image = addImage.mock.calls[0][0]
    expect(image.x).toBeLessThan(50)
    expect(image.y).toBeLessThan(20)
  })

  it('wraps long Tamil content within narrow PDF table cells', async () => {
    installBrowserMocks()
    const { renderTamilTextToPng } = await loadUtility()

    const rendered = await renderTamilTextToPng('தெளிவான கண்ணாடி', {
      align: 'center',
      fontSizePt: 12,
      lineHeightFactor: 1.3,
      maxHeightMm: 9.5,
      maxLines: 3,
      maxWidthMm: 14,
      minFontSizePt: 6,
    })

    expect(rendered.lines.length).toBeLessThanOrEqual(3)
    expect(
      rendered.lines.every((line) => line.widthMm <= 14)
    ).toBe(true)
  })

  it('reports bundled font-loading failures without dropping the text', async () => {
    installBrowserMocks({ fontResponseOk: false })
    const { addPdfText } = await loadUtility()
    const { addImage, doc, text } = createPdf()

    await expect(addPdfText(doc, tamil, 10, 10)).rejects.toThrow(
      'Unable to load the bundled Tamil PDF font'
    )
    expect(text).not.toHaveBeenCalled()
    expect(addImage).not.toHaveBeenCalled()
  })

  it('reports canvas rendering failures', async () => {
    installBrowserMocks({ failFillText: true })
    const { addPdfText } = await loadUtility()
    const { addImage, doc } = createPdf()

    await expect(addPdfText(doc, tamil, 10, 10)).rejects.toThrow(
      'canvas draw failed'
    )
    expect(addImage).not.toHaveBeenCalled()
  })

  it('embeds the bundled Tamil font in SVG text for CAD PDF rasterization', async () => {
    installBrowserMocks()
    const { serializeSvgForPdf } = await loadUtility()
    const textNode = { textContent: tamil, setAttribute: vi.fn() }
    const styleElement = { textContent: '' }
    const clone = {
      firstChild: null,
      insertBefore: vi.fn(),
      ownerDocument: { createElementNS: vi.fn(() => styleElement) },
      querySelectorAll: vi.fn(() => [textNode]),
    }
    const svg = { cloneNode: vi.fn(() => clone) } as unknown as SVGSVGElement

    class MockSerializer {
      serializeToString() {
        return 'serialized svg'
      }
    }
    vi.stubGlobal('XMLSerializer', MockSerializer)

    await expect(serializeSvgForPdf(svg)).resolves.toBe('serialized svg')
    expect(textNode.setAttribute).toHaveBeenCalledWith(
      'font-family',
      'LSInteriorsNotoSansTamil'
    )
    expect(styleElement.textContent).toContain('data:font/ttf;base64,')
  })
})
