import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalculationResult, WindowInput } from '../types/cad'

const mocks = vi.hoisted(() => ({
  addPdfText: vi.fn(async (...args: unknown[]) => {
    void args
  }),
}))

vi.mock('./tamilPdfText', () => ({
  addPdfText: mocks.addPdfText,
  containsTamilText: (text: string) => /[\u0B80-\u0BFF]/u.test(text),
}))

import {
  generateGlassFactoryOrderPDF,
  generateWorkshopOrderPDF,
} from './pdfGenerator'

function resultWithTamilFields(): CalculationResult {
  const input: WindowInput = {
    frameType: '2-track',
    windowType: 'sliding',
    profileSeries: '58mm',
    unit: 'inch',
    heightInch: 40,
    widthInch: 40,
    windowLabel: 'ஜன்னல் W1a',
    glassType: 'தெளிவான கண்ணாடி',
  }
  return {
    id: 'tamil-pdf-test',
    timestamp: '',
    input,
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

function capturedText(): string[] {
  return mocks.addPdfText.mock.calls.flatMap((call) => {
    const value = call[1]
    if (typeof value === 'string') return [value]
    return Array.isArray(value)
      ? value.filter((line): line is string => typeof line === 'string')
      : []
  })
}

describe('production PDF Tamil text integration', () => {
  beforeEach(() => {
    mocks.addPdfText.mockClear()
  })

  it('routes Tamil custom labels and Glass Type through the workshop PDF renderer', async () => {
    await generateWorkshopOrderPDF([resultWithTamilFields()])

    expect(capturedText()).toContain('ஜன்னல் W1a')
    expect(capturedText()).toContain('தெளிவான கண்ணாடி')
  })

  it('routes Tamil window labels and Glass Type through the glass factory PDF renderer', async () => {
    await generateGlassFactoryOrderPDF([resultWithTamilFields()])

    expect(capturedText()).toContain('ஜன்னல் W1a')
    expect(capturedText()).toContain('தெளிவான கண்ணாடி')
  })
})
