import { compareModelNames, WINDOW_MODELS } from './slidingCalculations'

type ModelTypedRow = {
  modelId: string
}

export function sortRowsByModelType<T extends ModelTypedRow>(
  rows: readonly T[]
): T[] {
  return [...rows].sort((first, second) => {
    const firstModelId = first.modelId.trim()
    const secondModelId = second.modelId.trim()

    if (!firstModelId) return secondModelId ? 1 : 0
    if (!secondModelId) return -1

    const firstModelName =
      WINDOW_MODELS.find((model) => model.id === firstModelId)?.name ||
      firstModelId
    const secondModelName =
      WINDOW_MODELS.find((model) => model.id === secondModelId)?.name ||
      secondModelId

    return compareModelNames(firstModelName, secondModelName)
  })
}
