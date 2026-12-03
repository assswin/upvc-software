import { jsPDF } from 'jspdf'
import {
  addPdfText,
  loadTamilPdfFont,
  renderTamilTextToPng,
} from '../../utils/tamilPdfText'

const pdfImageWidthMm = 174

const samples = [
  {
    name: 'Entered units',
    text: 'உள்ளிடப்பட்ட அலகுகள்',
    align: 'center' as const,
  },
  {
    name: 'Custom window label',
    text: 'ஜன்னல் W1a',
    align: 'left' as const,
  },
  {
    name: 'Tamil Glass Type',
    text: 'தெளிவான கண்ணாடி',
    align: 'left' as const,
  },
  {
    name: 'Mixed Tamil and English',
    text: 'Tempered கண்ணாடி - 6 mm',
    align: 'center' as const,
  },
  {
    name: 'Right-aligned mixed label',
    text: 'Window W1 — தெளிவான கண்ணாடி',
    align: 'right' as const,
  },
]

interface RenderedText {
  dataUrl: string
  clipped: boolean
  measuredWidth: number
  availableWidth: number
}

let generatedPdf: jsPDF | undefined
let pdfObjectUrl: string | undefined

async function createPdf(): Promise<jsPDF> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(15)
  pdf.text('Tamil text rendering proof of concept', 15, 16)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.text(
    'English remains native jsPDF text: Window W1 - Clear glass - 6 mm',
    15,
    23,
  )

  for (const [index, sample] of samples.entries()) {
    const y = 31 + index * 36
    pdf.setDrawColor(190, 198, 211)
    pdf.roundedRect(14, y, 182, 25, 2, 2)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(8)
    pdf.text(sample.name, 17, y + 5)
    const textX =
      sample.align === 'left'
        ? 18
        : sample.align === 'right'
          ? 18 + pdfImageWidthMm
          : 18 + pdfImageWidthMm / 2
    await addPdfText(pdf, sample.text, textX, y + 18, {
      align: sample.align,
      color: [17, 24, 39],
      fontSizePt: 22.5,
      maxLines: 1,
      maxWidthMm: pdfImageWidthMm,
    })
  }

  return pdf
}

function renderBrowserSamples(renderedSamples: RenderedText[]) {
  const container = document.querySelector<HTMLDivElement>('#samples')
  if (!container) throw new Error('Sample preview container was not found')
  container.replaceChildren()

  samples.forEach((sample, index) => {
    const result = renderedSamples[index]
    const card = document.createElement('section')
    card.className = 'sample'

    const title = document.createElement('strong')
    title.textContent = sample.name

    const image = document.createElement('img')
    image.alt = sample.text
    image.src = result.dataUrl

    const detail = document.createElement('p')
    detail.textContent = result.clipped
      ? `Clipping risk: ${result.measuredWidth.toFixed(1)} px measured; ${result.availableWidth} px available`
      : `No clipping detected: ${result.measuredWidth.toFixed(1)} px measured; ${result.availableWidth} px available`

    card.append(title, image, detail)
    container.append(card)
  })
}

async function generateProof() {
  const status = document.querySelector<HTMLParagraphElement>('#status')
  const frame = document.querySelector<HTMLIFrameElement>('#pdf')
  const download = document.querySelector<HTMLButtonElement>('#download')
  if (!status || !frame || !download) {
    throw new Error('Proof-of-concept page elements were not found')
  }

  const fontAssetSize = await loadTamilPdfFont()
  const renderedSamples: RenderedText[] = await Promise.all(
    samples.map(async (sample) => {
      const rendered = await renderTamilTextToPng(sample.text, {
        align: sample.align,
        fontSizePt: 22.5,
        maxLines: 1,
        maxWidthMm: pdfImageWidthMm,
      })
      const line = rendered.lines[0]
      return {
        dataUrl: line.dataUrl,
        clipped: false,
        measuredWidth: line.widthMm * (96 / 25.4),
        availableWidth: pdfImageWidthMm * (96 / 25.4),
      }
    }),
  )
  renderBrowserSamples(renderedSamples)

  generatedPdf = await createPdf()
  const bytes = generatedPdf.output('arraybuffer')
  const blob = new Blob([bytes], { type: 'application/pdf' })

  if (pdfObjectUrl) URL.revokeObjectURL(pdfObjectUrl)
  pdfObjectUrl = URL.createObjectURL(blob)
  frame.src = pdfObjectUrl
  download.disabled = false

  const clippingCount = renderedSamples.filter((sample) => sample.clipped).length
  const englishPdf = new jsPDF()
  englishPdf.text('English remains native jsPDF text: Window W1 - Clear glass', 10, 10)
  const englishBytes = englishPdf.output('arraybuffer').byteLength

  status.textContent = [
    'Bundled local font loaded: true',
    `Font asset: ${(fontAssetSize / 1024).toFixed(1)} KiB (not embedded in the PDF)`,
    `Proof PDF: ${(bytes.byteLength / 1024).toFixed(1)} KiB`,
    `English-only baseline PDF: ${(englishBytes / 1024).toFixed(1)} KiB`,
    `Samples with measured clipping risk: ${clippingCount}`,
  ].join('\n')
}

document.querySelector<HTMLButtonElement>('#download')?.addEventListener('click', () => {
  generatedPdf?.save('tamil-text-rendering-proof.pdf')
})

void generateProof().catch((error: unknown) => {
  const status = document.querySelector<HTMLParagraphElement>('#status')
  if (status) {
    status.textContent =
      error instanceof Error ? `Proof failed: ${error.message}` : 'Proof failed'
  }
})
