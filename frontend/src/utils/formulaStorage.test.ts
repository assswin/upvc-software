import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPasscodeSession,
  getShopDefaultFormulasStorageKey,
  setPasscodeSession,
} from './api'
import {
  CUSTOMER_FORMULAS_KEY,
  PROJECT_FORMULAS_KEY,
  fetchCustomerOrProjectFormulaSettings,
  loadLocalCustomerOrProjectFormulas,
  loadLocalShopDefaultFormulas,
  resolveFormulaPriority,
  saveLocalCustomerOrProjectFormulas,
  saveLocalShopDefaultFormulas,
  saveCustomerOrProjectFormulasToServer,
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

function sessionToken(
  passcodeHash: string,
  sessionId = 'test-session'
): string {
  const payload = btoa(
    JSON.stringify({ c: passcodeHash, l: 'Test shop', s: sessionId })
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
  return `${payload}.signature`
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage())
  vi.stubGlobal('sessionStorage', new MemoryStorage())
  vi.stubGlobal('window', {
    dispatchEvent: vi.fn(),
  })
  setPasscodeSession(sessionToken('a'.repeat(64)), 'Test shop')
})

describe('formula scope persistence', () => {
  it('does not save inherited formulas as project or customer overrides', () => {
    saveLocalCustomerOrProjectFormulas(null, null, formula(100), false)

    expect(localStorage.getItem(PROJECT_FORMULAS_KEY)).toBeNull()
    expect(localStorage.getItem(CUSTOMER_FORMULAS_KEY)).toBeNull()
    expect(localStorage.getItem(getShopDefaultFormulasStorageKey()!)).not.toBeNull()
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

  it('isolates shop-default cache entries by authenticated shop identity', () => {
    setPasscodeSession(sessionToken('a'.repeat(64)), 'Shop A')
    saveLocalShopDefaultFormulas(formula(100), false)
    const shopAKey = getShopDefaultFormulasStorageKey()

    setPasscodeSession(sessionToken('b'.repeat(64)), 'Shop B')
    const shopBKey = getShopDefaultFormulasStorageKey()
    expect(shopBKey).not.toBe(shopAKey)
    expect(loadLocalShopDefaultFormulas()).toEqual({})

    saveLocalShopDefaultFormulas(formula(200), false)
    setPasscodeSession(sessionToken('a'.repeat(64), 'new-session'), 'Shop A')
    expect(loadLocalShopDefaultFormulas()).toEqual(formula(100))
  })

  it('removes only the active shop cache on session cleanup', () => {
    setPasscodeSession(sessionToken('a'.repeat(64)), 'Shop A')
    saveLocalShopDefaultFormulas(formula(100), false)
    const shopAKey = getShopDefaultFormulasStorageKey()!

    setPasscodeSession(sessionToken('b'.repeat(64)), 'Shop B')
    saveLocalShopDefaultFormulas(formula(200), false)
    const shopBKey = getShopDefaultFormulasStorageKey()!

    localStorage.setItem('ls-interiors-shop-default-formulas', JSON.stringify(formula(999)))
    localStorage.setItem('ls-interiors-language', 'ta')
    setPasscodeSession(sessionToken('a'.repeat(64)), 'Shop A')
    clearPasscodeSession()

    expect(localStorage.getItem(shopAKey)).toBeNull()
    expect(localStorage.getItem(shopBKey)).not.toBeNull()
    expect(
      localStorage.getItem('ls-interiors-shop-default-formulas')
    ).toBeNull()
    expect(localStorage.getItem('ls-interiors-language')).toBe('ta')
  })

  it('does not use another shop cache when formula API requests fail', async () => {
    setPasscodeSession(sessionToken('a'.repeat(64)), 'Shop A')
    saveLocalShopDefaultFormulas(formula(100), false)
    localStorage.setItem(
      'ls-interiors-shop-default-formulas',
      JSON.stringify(formula(999))
    )

    setPasscodeSession(sessionToken('b'.repeat(64)), 'Shop B')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 503 }))
    )

    const result = await fetchCustomerOrProjectFormulaSettings()
    expect(result).toEqual({ formulas: {}, source: 'builtin' })
  })

  it('does not use another shop cache when the formula request rejects', async () => {
    setPasscodeSession(sessionToken('a'.repeat(64)), 'Shop A')
    saveLocalShopDefaultFormulas(formula(100), false)

    setPasscodeSession(sessionToken('b'.repeat(64)), 'Shop B')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network unavailable'))
    )

    const result = await fetchCustomerOrProjectFormulaSettings()
    expect(result).toEqual({ formulas: {}, source: 'builtin' })
  })

  it('uses keepalive for formula saves and reports server failures', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, { status: 503 })
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      saveCustomerOrProjectFormulasToServer(null, null, formula(100), {
        keepalive: true,
      })
    ).resolves.toBe(false)

    expect(fetchMock.mock.calls[0][1]).toMatchObject({ keepalive: true })
  })

  it('fails closed without a usable authenticated shop identity', () => {
    sessionStorage.removeItem('ls_interiors_passcode_token')
    localStorage.setItem('ls-interiors-shop-default-formulas', JSON.stringify(formula(100)))

    expect(loadLocalShopDefaultFormulas()).toEqual({})
    saveLocalShopDefaultFormulas(formula(200), false)
    expect(
      localStorage.getItem('ls-interiors-shop-default-formulas')
    ).toEqual(JSON.stringify(formula(100)))
  })
})
