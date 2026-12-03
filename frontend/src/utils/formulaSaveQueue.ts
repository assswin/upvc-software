import type { FormulasMap } from './formulaStorage'

export type FormulaSaveScope = {
  key: string
  authScopeKey: string | null
  customerId: string | null
  projectId: string | null
}

export type FormulaSaveTask = FormulaSaveScope & {
  formulas: FormulasMap
  revision: number
}

type SaveFormulaTask = (
  task: FormulaSaveTask,
  keepalive: boolean
) => Promise<boolean>

type SaveResultListener = (task: FormulaSaveTask, succeeded: boolean) => void

type PendingSave = {
  task: FormulaSaveTask
  timer: ReturnType<typeof setTimeout> | null
}

type ActiveSave = {
  task: FormulaSaveTask
  promise: Promise<boolean>
}

export function getFormulaScopeKey(
  customerId: string | null,
  projectId: string | null
): string {
  if (projectId) return `project:${projectId}`
  if (customerId) return `customer:${customerId}`
  return 'shop'
}

export class FormulaSaveQueue {
  private readonly pending = new Map<string, PendingSave>()
  private readonly active = new Map<string, ActiveSave>()
  private readonly listeners = new Set<SaveResultListener>()
  private nextRevision = 0
  private readonly save: SaveFormulaTask
  private readonly debounceMs: number

  constructor(save: SaveFormulaTask, debounceMs = 600) {
    this.save = save
    this.debounceMs = debounceMs
  }

  subscribe(listener: SaveResultListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getPendingTask(scopeKey: string): FormulaSaveTask | null {
    return (
      this.pending.get(scopeKey)?.task ??
      this.active.get(scopeKey)?.task ??
      null
    )
  }

  schedule(scope: FormulaSaveScope, formulas: FormulasMap): FormulaSaveTask {
    const task: FormulaSaveTask = {
      ...scope,
      formulas: structuredClone(formulas),
      revision: ++this.nextRevision,
    }
    const previous = this.pending.get(scope.key)
    if (previous?.timer !== null && previous?.timer !== undefined) {
      clearTimeout(previous.timer)
    }
    const pending: PendingSave = { task, timer: null }
    pending.timer = setTimeout(() => {
      void this.flush(scope.key)
    }, this.debounceMs)
    this.pending.set(scope.key, pending)
    return task
  }

  async flush(scopeKey: string, keepalive = false): Promise<boolean> {
    const pending = this.pending.get(scopeKey)
    if (pending?.timer !== null && pending?.timer !== undefined) {
      clearTimeout(pending.timer)
      pending.timer = null
    }

    const active = this.active.get(scopeKey)
    if (active) return active.promise

    if (!pending) return true
    this.pending.delete(scopeKey)

    const task = pending.task
    const activeSave: ActiveSave = {
      task,
      promise: Promise.resolve(false),
    }
    activeSave.promise = Promise.resolve().then(() =>
      this.runSave(scopeKey, task, keepalive, activeSave)
    )
    this.active.set(scopeKey, activeSave)
    return activeSave.promise
  }

  async flushAll(keepalive = false): Promise<boolean[]> {
    const scopeKeys = new Set([...this.pending.keys(), ...this.active.keys()])
    return Promise.all(
      [...scopeKeys].map((scopeKey) => this.flush(scopeKey, keepalive))
    )
  }

  private async runSave(
    scopeKey: string,
    task: FormulaSaveTask,
    keepalive: boolean,
    activeSave: ActiveSave
  ): Promise<boolean> {
    let succeeded = false
    try {
      succeeded = await this.save(task, keepalive)
    } catch (error) {
      console.error('Failed to save formula changes:', error)
    }

    const newerPending = this.pending.get(scopeKey)
    if (
      !succeeded &&
      (!newerPending || newerPending.task.revision <= task.revision)
    ) {
      if (newerPending?.timer !== null && newerPending?.timer !== undefined) {
        clearTimeout(newerPending.timer)
      }
      this.pending.set(scopeKey, { task, timer: null })
    }

    for (const listener of this.listeners) {
      try {
        listener(task, succeeded)
      } catch (error) {
        console.error('Formula save result listener failed:', error)
      }
    }

    if (this.active.get(scopeKey) === activeSave) {
      this.active.delete(scopeKey)
    }

    const latestPending = this.pending.get(scopeKey)
    if (latestPending && latestPending.task.revision > task.revision) {
      return this.flush(scopeKey, keepalive)
    }
    return succeeded
  }
}
