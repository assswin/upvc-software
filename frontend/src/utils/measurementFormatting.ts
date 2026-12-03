import type { UnitType, WindowInput } from '../types/cad'

export type MeasurementInputUnit = 'in' | 'cm' | 'mm'
export type OriginalDimension = 'height' | 'width'

type OriginalDimensionsInput = Pick<
  WindowInput,
  | 'unit'
  | 'heightInch'
  | 'widthInch'
  | 'heightCm'
  | 'widthCm'
  | 'heightMM'
  | 'widthMM'
>

export function formatInchesAsFraction(value: number): string {
  const sign = value < 0 ? '-' : ''
  let whole = Math.floor(Math.abs(value))
  let numerator = Math.round((Math.abs(value) - whole) * 120)

  if (numerator === 120) {
    whole += 1
    numerator = 0
  }

  if (numerator === 0) return `${sign}${whole}`

  let gcdA = numerator
  let gcdB = 120
  while (gcdB !== 0) {
    const remainder = gcdA % gcdB
    gcdA = gcdB
    gcdB = remainder
  }

  return `${sign}${whole ? `${whole} ` : ''}${numerator / gcdA}/${120 / gcdA}`
}

export function formatOriginalDimension(
  input: OriginalDimensionsInput,
  dimension: OriginalDimension
): string {
  let value: number | undefined

  switch (input.unit) {
    case 'inch':
      value =
        dimension === 'height' ? input.heightInch : input.widthInch
      break
    case 'cm':
      value = dimension === 'height' ? input.heightCm : input.widthCm
      break
    case 'mm':
      value = dimension === 'height' ? input.heightMM : input.widthMM
      break
  }

  if (value === undefined || !Number.isFinite(value)) return ''
  if (input.unit === 'inch') {
    return `${formatInchesAsFraction(value)}"`
  }

  return `${String(value)} ${input.unit}`
}

export function formatOriginalDimensions(
  input: OriginalDimensionsInput
): { height: string; width: string } {
  return {
    height: formatOriginalDimension(input, 'height'),
    width: formatOriginalDimension(input, 'width'),
  }
}

export function getMeasurementUnitLabel(unit: UnitType): string {
  switch (unit) {
    case 'inch':
      return 'Inches'
    case 'cm':
      return 'cm'
    case 'mm':
      return 'mm'
  }
}

export function getMeasurementUnitHeader(
  inputs: readonly Pick<WindowInput, 'unit'>[],
  language: 'en' | 'ta' = 'en'
): string {
  const enteredUnitsLabel =
    language === 'ta' ? 'உள்ளிடப்பட்ட அலகுகள்' : 'Entered units'
  if (inputs.length === 0) return enteredUnitsLabel
  const units = new Set(inputs.map((input) => input.unit))
  return units.size === 1
    ? getMeasurementUnitLabel(inputs[0].unit)
    : enteredUnitsLabel
}

export function resolveMeasurementInputUnit(
  unit: string | null | undefined,
  fallback: string | null | undefined
): MeasurementInputUnit {
  if (unit === 'in' || unit === 'cm' || unit === 'mm') return unit
  if (fallback === 'in' || fallback === 'cm' || fallback === 'mm') {
    return fallback
  }
  return 'in'
}
