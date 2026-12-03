import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  FormulaSaveQueue,
  getFormulaScopeKey,
  type FormulaSaveScope,
} from './formulaSaveQueue'
import type { FormulasMap } from './formulaStorage'

const scope = (
  customerId: string | null = null,
  projectId: string | null = null
): FormulaSaveScope => ({
  key: getFormulaScopeKey(customerId, projectId),
  authScopeKey: null,
  customerId,
  projectId,
})

const formulas = (heightDeductionMM: number): FormulasMap => ({
  '58-2': { heightDeductionMM },
})

afterEach(() => {
  vi.useRealTimers()
})

describe('FormulaSaveQueue', () => {
  it('coalesces rapid edits into one save of the latest formula snapshot', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(true)
    const queue = new FormulaSaveQueue(save, 600)

    queue.schedule(scope(), formulas(90))
    queue.schedule(scope(), formulas(100))
    await vi.advanceTimersByTimeAsync(600)

    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0].formulas).toEqual(formulas(100))
  })

  it('retains failed changes for an explicit retry', async () => {
    const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const queue = new FormulaSaveQueue(save)
    const task = queue.schedule(scope('customer-a'), formulas(100))
    const results: boolean[] = []
    queue.subscribe((savedTask, succeeded) => {
      if (savedTask.revision === task.revision) results.push(succeeded)
    })

    await expect(queue.flush(task.key)).resolves.toBe(false)
    expect(queue.getPendingTask(task.key)?.formulas).toEqual(formulas(100))
    await expect(queue.flush(task.key)).resolves.toBe(true)

    expect(results).toEqual([false, true])
    expect(queue.getPendingTask(task.key)).toBeNull()
  })

  it('saves each changed scope to its captured customer or project', async () => {
    const save = vi.fn().mockResolvedValue(true)
    const queue = new FormulaSaveQueue(save)
    const customerScope = scope('customer-a')
    const projectScope = scope('customer-a', 'project-a')

    const customerTask = queue.schedule(customerScope, formulas(90))
    await queue.flush(customerTask.key)
    const projectTask = queue.schedule(projectScope, formulas(80))
    await queue.flush(projectTask.key)

    expect(save.mock.calls.map(([task]) => [
      task.customerId,
      task.projectId,
      task.formulas,
    ])).toEqual([
      ['customer-a', null, formulas(90)],
      ['customer-a', 'project-a', formulas(80)],
    ])
  })

  it('flushes a pending shop default during cleanup with fetch keepalive', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(true)
    const queue = new FormulaSaveQueue(save)
    const task = queue.schedule(scope(), formulas(100))

    await expect(queue.flushAll(true)).resolves.toEqual([true])

    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'shop', revision: task.revision }),
      true
    )
  })

  it('serializes an in-flight save before saving the latest edit', async () => {
    let resolveFirst: (succeeded: boolean) => void = () => undefined
    const save = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolveFirst = resolve
          })
      )
      .mockResolvedValueOnce(true)
    const queue = new FormulaSaveQueue(save)
    const currentScope = scope('customer-a')
    const first = queue.schedule(currentScope, formulas(90))
    const firstFlush = queue.flush(first.key)
    await Promise.resolve()
    const latest = queue.schedule(currentScope, formulas(110))
    resolveFirst(true)

    await expect(firstFlush).resolves.toBe(true)
    expect(save.mock.calls.map(([task]) => task.formulas)).toEqual([
      formulas(90),
      formulas(110),
    ])
    expect(queue.getPendingTask(latest.key)).toBeNull()
  })
})
