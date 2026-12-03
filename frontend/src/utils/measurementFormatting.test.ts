import { describe, expect, it } from 'vitest'
import type { CalculationResult, UnitType, WindowInput } from '../types/cad'
import type { MeasurementRow } from '../pages/Measurements'
import { convertMeasurementsToCalculationResults } from './cadBridge'
import { generateWorkshopOrderPDF } from './pdfGenerator'
import {
  formatOriginalDimension,
  formatOriginalDimensions,
  getMeasurementUnitHeader,
  resolveMeasurementInputUnit,
} from './measurementFormatting'

function input(
  unit: UnitType,
  heightInch: number,
  widthInch: number,
  heightCm?: number,
  widthCm?: number,
  heightMM?: number,
  widthMM?: number
): WindowInput {
  return {
    frameType: '2-track',
    windowType: 'sliding',
    profileSeries: '58mm',
    unit,
    heightInch,
    widthInch,
    heightCm,
    widthCm,
    heightMM,
    widthMM,
  }
}

function row(id: number, height: string, width: string): MeasurementRow {
  return {
    id,
    height,
    width,
    modelId: '58-2',
    glassType: '5mm_single',
    toleranceMm: 5,
    applyTolerance: true,
    heightAdditionalMm: 0,
    widthAdditionalMm: 0,
    identificationColor: '#ffffff',
  }
}

function calculationResult(inputData: WindowInput): CalculationResult {
  return {
    id: '1',
    timestamp: '',
    input: inputData,
    convertedWidthMM: 1029,
    convertedHeightMM: 1029,
    ruleVersion: '1.0',
    ruleProfileName: '58mm 2 Track Sliding Window',
    frame: {
      widthMM: 1029,
      heightMM: 1029,
      topBottomCutMM: 1029,
      leftRightCutMM: 1029,
      cutAngle: '45_degree',
      weldingAllowanceMM: 0,
      profileDepthMM: 58,
      trackCount: 2,
      steelCutTopBottomMM: 0,
      steelCutLeftRightMM: 0,
    },
    panel: {
      count: 2,
      widthMM: 500,
      heightMM: 900,
      shutterType: 'sliding',
      cutAngle: '45_degree',
      weldingAllowanceMM: 0,
      interlockOverlapMM: 0,
      verticalStyleCutMM: 900,
      topBottomRailCutMM: 500,
      steelCutVerticalMM: 0,
      steelCutHorizontalMM: 0,
    },
    mirror: {
      count: 2,
      widthMM: 400,
      heightMM: 800,
      sqFeet: 0,
      sqMeters: 0,
    },
  }
}

async function extractPdfText(content: string): Promise<string> {
  const decodedStreams: string[] = []
  for (const match of content.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      const bytes = Uint8Array.from(match[1], (character) =>
        character.charCodeAt(0)
      )
      const compressed = new Blob([bytes]).stream()
      const decompressed = compressed.pipeThrough(
        new DecompressionStream('deflate')
      )
      decodedStreams.push(await new Response(decompressed).text())
    } catch {
      continue
    }
  }
  return decodedStreams.join('\n')
}

describe('original measurement formatting', () => {
  it('formats inch input with the existing fraction format', () => {
    expect(
      formatOriginalDimension(input('inch', 40, 40), 'height')
    ).toBe('40"')
    expect(
      formatOriginalDimension(input('inch', 40.5, 40), 'height')
    ).toBe('40 1/2"')
  })

  it('formats original centimetre and millimetre values without conversion', () => {
    expect(
      formatOriginalDimension(input('cm', 40, 40, 101.6, 101.6), 'height')
    ).toBe('101.6 cm')
    expect(
      formatOriginalDimension(input('mm', 40, 40, undefined, undefined, 1016, 1016), 'width')
    ).toBe('1016 mm')
  })

  it('does not substitute inch or calculated-frame values when a source field is missing', () => {
    const cmInput = input('cm', 40, 40)
    expect(formatOriginalDimensions(cmInput)).toEqual({ height: '', width: '' })
  })

  it('identifies a single or mixed unit set in the export heading', () => {
    expect(getMeasurementUnitHeader([input('inch', 40, 40)])).toBe('Inches')
    expect(
      getMeasurementUnitHeader([
        input('cm', 40, 40, 101.6, 101.6),
        input('mm', 40, 40, undefined, undefined, 1016, 1016),
      ])
    ).toBe('Entered units')
    expect(
      getMeasurementUnitHeader(
        [
          input('cm', 40, 40, 101.6, 101.6),
          input('mm', 40, 40, undefined, undefined, 1016, 1016),
        ],
        'ta'
      )
    ).toBe('உள்ளிடப்பட்ட அலகுகள்')
    expect(getMeasurementUnitHeader([], 'ta')).toBe('உள்ளிடப்பட்ட அலகுகள்')
  })
})

describe('per-measurement unit resolution and calculation bridge', () => {
  it('uses each stored measurement unit and falls back to the project unit', () => {
    expect(resolveMeasurementInputUnit('cm', 'in')).toBe('cm')
    expect(resolveMeasurementInputUnit(undefined, 'mm')).toBe('mm')
    expect(resolveMeasurementInputUnit('invalid', undefined)).toBe('in')

    const measurements = [
      { input_unit: 'in' },
      { input_unit: 'cm' },
      { input_unit: 'mm' },
      {},
    ]
    const projectUnit = 'cm'
    const resolved = measurements.map((measurement) =>
      resolveMeasurementInputUnit(measurement.input_unit, projectUnit)
    )
    expect(resolved).toEqual(['in', 'cm', 'mm', 'cm'])
  })

  it('keeps normalized calculation outputs equal for equivalent input dimensions', () => {
    const rows = [
      row(1, '40', '40'),
      row(2, '101.6', '101.6'),
      row(3, '1016', '1016'),
    ]
    const units = ['in', 'cm', 'mm'] as const
    const results = convertMeasurementsToCalculationResults(
      rows,
      ['W1', 'W2', 'W3'],
      {},
      (_measurement, index) => units[index]
    )

    expect(results.map((result) => result.input.unit)).toEqual([
      'inch',
      'cm',
      'mm',
    ])
    expect(results[1].input.heightInch).toBe(40)
    expect(results[1].input.widthInch).toBe(40)
    expect(results[0].convertedHeightMM).toBe(results[1].convertedHeightMM)
    expect(results[1].convertedHeightMM).toBe(results[2].convertedHeightMM)
    expect(results[0].convertedWidthMM).toBe(results[1].convertedWidthMM)
    expect(results[1].convertedWidthMM).toBe(results[2].convertedWidthMM)
    expect(results[0].panel).toEqual(results[1].panel)
    expect(results[1].panel).toEqual(results[2].panel)
    expect(results[0].mirror).toEqual(results[1].mirror)
    expect(results[1].mirror).toEqual(results[2].mirror)
  })

  it('formats the original dimensions used by workshop, A4, CAD PDF, and SVG exports', () => {
    const inchInput = input('inch', 40.5, 40.5)
    const dimensions = formatOriginalDimensions(inchInput)
    expect(`${dimensions.height} x ${dimensions.width}`).toBe(
      '40 1/2" x 40 1/2"'
    )
    expect(getMeasurementUnitHeader([inchInput])).toBe(
      'Inches'
    )
  })

  it('generates workshop PDF text with the selected source unit and label', async () => {
    const cases = [
      [input('inch', 40, 40), '40"'],
      [input('inch', 40.5, 40.5), '40 1/2"'],
      [input('cm', 40, 40, 101.6, 101.6), '101.6 cm'],
      [input('mm', 40, 40, undefined, undefined, 1016, 1016), '1016 mm'],
    ] as const

    for (const [sourceInput, expectedText] of cases) {
      const pdf = await generateWorkshopOrderPDF([calculationResult(sourceInput)])
      expect(await extractPdfText(pdf.output())).toContain(expectedText)
    }
  })
})
