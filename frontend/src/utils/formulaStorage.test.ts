import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CUSTOMER_FORMULAS_KEY,
  PROJECT_FORMULAS_KEY,
  SHOP_DEFAULT_FORMULAS_KEY,
  loadLocalCustomerOrProjectFormulas,
  resolveFormulaPriority,
  saveLocalCustomerOrProjectFormulas,
  shouldPersistFormulaEdit,
  type FormulasMap,
} from './formulaStorage'

class MemoryStorage implements Storage {
  private values = new Map<string, string>()

  get length(): number {
    return this.values.size
  }

  clear(): void {
    this.values.clear()
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

const formula = (deduction: number): FormulasMap => ({
  '58-2': { heightDeductionMM: deduction },
})

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage())
  vi.stubGlobal('window', {
    dispatchEvent: vi.fn(),
  })
})

describe('formula scope persistence', () => {
  it('does not save inherited formulas as project or customer overrides', () => {
    saveLocalCustomerOrProjectFormulas(null, null, formula(100), false)

    expect(localStorage.getItem(PROJECT_FORMULAS_KEY)).toBeNull()
    expect(localStorage.getItem(CUSTOMER_FORMULAS_KEY)).toBeNull()
    expect(localStorage.getItem(SHOP_DEFAULT_FORMULAS_KEY)).not.toBeNull()
  })

  it('saves an intentional project edit only under the project key', () => {
    expect(shouldPersistFormulaEdit(true, 'project')).toBe(true)
    saveLocalCustomerOrProjectFormulas('customer-a', 'project-a', formula(80), false)

    expect(JSON.parse(localStorage.getItem(PROJECT_FORMULAS_KEY) || '{}')).toHaveProperty(
      'project-a'
    )
    expect(localStorage.getItem(CUSTOMER_FORMULAS_KEY)).toBeNull()
  })

  it('saves an intentional customer edit only under the customer key', () => {
    expect(shouldPersistFormulaEdit(true, 'customer')).toBe(true)
    saveLocalCustomerOrProjectFormulas('customer-a', null, formula(90), false)

    expect(JSON.parse(localStorage.getItem(CUSTOMER_FORMULAS_KEY) || '{}')).toHaveProperty(
      'customer-a'
    )
    expect(localStorage.getItem(PROJECT_FORMULAS_KEY)).toBeNull()
  })

  it('manual save with no edit is not persistent', () => {
    expect(shouldPersistFormulaEdit(false, 'project')).toBe(false)
    expect(shouldPersistFormulaEdit(false, 'customer')).toBe(false)
  })

  it('resolves project, customer, shop, and built-in priority', () => {
    expect(resolveFormulaPriority(formula(80), formula(90), formula(100))).toEqual({
      formulas: formula(80),
      source: 'project',
    })
    expect(resolveFormulaPriority({}, formula(90), formula(100))).toEqual({
      formulas: formula(90),
      source: 'customer',
    })
    expect(resolveFormulaPriority({}, {}, formula(100))).toEqual({
      formulas: formula(100),
      source: 'shop_default',
    })
    expect(resolveFormulaPriority({}, {}, {})).toEqual({
      formulas: {},
      source: 'builtin',
    })
  })

  it('switching scopes does not leak formulas', () => {
    saveLocalCustomerOrProjectFormulas('customer-a', null, formula(90), false)
    saveLocalCustomerOrProjectFormulas('customer-b', null, {}, false)

    expect(
      loadLocalCustomerOrProjectFormulas('customer-a', null)
    ).toEqual(formula(90))
    expect(
      loadLocalCustomerOrProjectFormulas('customer-b', null)
    ).toEqual({})
  })
})
