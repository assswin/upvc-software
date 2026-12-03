import { describe, expect, it } from 'vitest'
import { sortRowsByModelType } from './modelOrdering'
import {
  resolveWindowLabels,
  restoreCustomLabel,
  serializeCustomLabel,
  type WindowIdentityRow,
} from './windowIdentity'

function row(
  id: number,
  modelId: string,
  variantLetter = '',
  customLabel = ''
): WindowIdentityRow {
  return {
    id,
    modelId,
    height: '40',
    width: '40',
    variantLetter,
    customLabel,
    glassType: '',
    toleranceMm: 5,
    applyTolerance: true,
    heightAdditionalMm: 0,
    widthAdditionalMm: 0,
  }
}

describe('window labels when sorting measurements', () => {
  it('keeps each custom label attached to its row after model sorting', () => {
    const sorted = sortRowsByModelType([
      row(1, '66-2', '', 'Entry window'),
      row(2, '58-2', '', 'Kitchen window'),
    ])

    expect(sorted.map(({ id, customLabel }) => [id, customLabel])).toEqual([
      [2, 'Kitchen window'],
      [1, 'Entry window'],
    ])
    expect(resolveWindowLabels(sorted).map(({ label }) => label)).toEqual([
      'Kitchen window',
      'Entry window',
    ])
  })

  it('renumbers sorted base windows while retaining W1a/W1b variation suffixes', () => {
    const rows = [
      row(1, '66-2'),
      row(2, '66-2', 'a'),
      row(3, '66-2', 'b'),
      row(4, '58-2'),
    ]

    expect(resolveWindowLabels(rows).map(({ label }) => label)).toEqual([
      'W1',
      'W1a',
      'W1b',
      'W2',
    ])

    const sorted = sortRowsByModelType(rows)
    expect(sorted.map(({ id }) => id)).toEqual([4, 1, 2, 3])
    expect(resolveWindowLabels(sorted).map(({ label }) => label)).toEqual([
      'W1',
      'W2',
      'W2a',
      'W2b',
    ])
  })

  it('retains custom labels in save and reload mapping after sorting', () => {
    const sorted = sortRowsByModelType([
      row(1, '66-2', '', 'Window A'),
      row(2, '58-2', '', 'Window B'),
    ])
    const payload = sorted.map((measurement) => ({
      id: measurement.id,
      custom_label: serializeCustomLabel(measurement.customLabel),
    }))
    const reloaded = sorted.map((measurement, index) => ({
      ...measurement,
      customLabel: restoreCustomLabel(payload[index].custom_label),
    }))

    expect(payload.map(({ custom_label }) => custom_label)).toEqual([
      'Window B',
      'Window A',
    ])
    expect(resolveWindowLabels(reloaded).map(({ label }) => label)).toEqual([
      'Window B',
      'Window A',
    ])
  })

  it('keeps automatic labels for measurements without a custom label', () => {
    const sorted = sortRowsByModelType([
      row(1, '66-2', '', ''),
      row(2, '66-2', 'a', ''),
      row(3, '58-2', '', ''),
    ])
    const reloaded = sorted.map((measurement) => ({
      ...measurement,
      customLabel: restoreCustomLabel(
        serializeCustomLabel(measurement.customLabel)
      ),
    }))

    expect(reloaded.map(({ customLabel }) => customLabel)).toEqual(['', '', ''])
    expect(resolveWindowLabels(reloaded).map(({ label }) => label)).toEqual([
      'W1',
      'W2',
      'W2a',
    ])
  })
})
