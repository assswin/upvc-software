
import { useEffect, useRef, useState } from 'react'
import type { Language } from '../components/Sidebar'
import type { Customer } from './Customers'
import {
  apiUrl,
  authFetch,
  getShopDefaultFormulasStorageKey,
} from '../utils/api'
import {
  fetchCustomerOrProjectFormulaSettings,
  loadLocalCustomerOrProjectFormulas,
  saveCustomerOrProjectFormulasToServer,
  type FormulaSource,
} from '../utils/formulaStorage'
import {
  FormulaSaveQueue,
  getFormulaScopeKey,
  type FormulaSaveScope,
} from '../utils/formulaSaveQueue'
import {
  calculateSlidingWindow,
  WINDOW_MODELS,
  type WindowModelId,
  type CustomDeductionOverrides,
} from '../utils/slidingCalculations'
import './Settings.css'

const formulaSaveQueue = new FormulaSaveQueue(async (task) => {
  if (task.authScopeKey !== getShopDefaultFormulasStorageKey()) return false
  return saveCustomerOrProjectFormulasToServer(
    task.customerId,
    task.projectId,
    task.formulas,
    { keepalive: true }
  )
})

type ModelFormulaPreset = {
  name: string
  tamilName: string
  category: string
  material: string
  heightDeduction: number
  widthType: 'deduction' | 'addition' | 'none'
  widthLabel: string
  widthValue: number
  glassReference: 'shutter' | 'frame' | 'none'
  glassDeduction: number
  hasMullion?: boolean
  defaultMullionDeduction?: number
  hasMesh?: boolean
  defaultMeshDeduction?: number
  defaultMeshWidthDeduction?: number
  meshWidthType?: 'deduction' | 'addition'
  meshWidthLabel?: string
  formulaDescription: string
}

const FORMULA_PRESETS: Record<WindowModelId, ModelFormulaPreset> = {
  '58-2': {
    name: '58mm 2 Track Sliding Window',
    tamilName: '2 டிராக் ஸ்லைடிங் (58mm)',
    category: 'sliding',
    material: '58 mm',
    heightDeduction: 94,
    widthType: 'deduction',
    widthLabel: 'Width Deduction (W/2 - X)',
    widthValue: 11,
    glassReference: 'shutter',
    glassDeduction: 94,
    formulaDescription:
      'Sash H: H-94 | Sash W: W/2-11 | Glass: Shutter-94 (H-188, W/2-105) | Interlock: Sash H-5',
  },
  '58-2.5': {
    name: '58mm 2.5 Track Sliding with Mesh',
    tamilName: '2.5 டிராக் கொசுவலை (58mm)',
    category: 'sliding',
    material: '58 mm',
    heightDeduction: 82,
    widthType: 'deduction',
    widthLabel: 'Width Deduction ((W - X)/2)',
    widthValue: 10,
    glassReference: 'shutter',
    glassDeduction: 94,
    hasMesh: true,
    defaultMeshDeduction: 10,
    defaultMeshWidthDeduction: 10,
    meshWidthType: 'deduction',
    meshWidthLabel: 'Mesh Width Deduction ((W - X)/2)',
    formulaDescription:
      'Sash H: H-82 | Sash W: (W-10)/2 | Glass: Shutter-94 | Mesh H: H-10 | Mesh W: (W-10)/2',
  },
  '58-3': {
    name: '58mm 3 Track Sliding Window',
    tamilName: '3 டிராக் ஸ்லைடிங் (58mm)',
    category: 'sliding',
    material: '58 mm',
    heightDeduction: 91,
    widthType: 'addition',
    widthLabel: 'Width Overlap Addition (W/3 + X)',
    widthValue: 11,
    glassReference: 'shutter',
    glassDeduction: 94,
    formulaDescription:
      'Sash H: H-91 | Sash W: W/3+11 | Glass: Shutter-94 (H-185, W/3-83) | Interlock: Sash H-5',
  },
  '58-4': {
    name: '58mm 4 Track Sliding Window',
    tamilName: '4 டிராக் ஸ்லைடிங் (58mm)',
    category: 'sliding',
    material: '58 mm',
    heightDeduction: 92,
    widthType: 'addition',
    widthLabel: 'Width Overlap Addition (W/4 + X)',
    widthValue: 11,
    glassReference: 'shutter',
    glassDeduction: 95,
    formulaDescription:
      'Sash H: H-92 | Sash W: W/4+11 | Glass: Shutter-95 (H-187, W/4-84) | Interlock: Sash H-5',
  },
  '66-2': {
    name: '66mm 2 Track Sliding Window',
    tamilName: '2 டிராக் ஸ்லைடிங் (66mm)',
    category: 'sliding',
    material: '66 mm',
    heightDeduction: 94,
    widthType: 'deduction',
    widthLabel: 'Width Deduction ((W - X)/2)',
    widthValue: 22,
    glassReference: 'shutter',
    glassDeduction: 112,
    formulaDescription:
      'Sash H: H-94 | Sash W: (W-22)/2 | Glass: Shutter-112 (H-206, (W-22)/2-112) | Interlock: Sash H-5',
  },
  '66-2.5': {
    name: '66mm 2.5 Track Sliding with Mesh',
    tamilName: '2.5 டிராக் கொசுவலை (66mm)',
    category: 'sliding',
    material: '66 mm',
    heightDeduction: 94,
    widthType: 'deduction',
    widthLabel: 'Width Deduction ((W - X)/2)',
    widthValue: 22,
    glassReference: 'shutter',
    glassDeduction: 112,
    hasMesh: true,
    defaultMeshDeduction: 10,
    defaultMeshWidthDeduction: 22,
    meshWidthType: 'deduction',
    meshWidthLabel: 'Mesh Width Deduction ((W - X)/2)',
    formulaDescription:
      'Sash H: H-94 | Sash W: (W-22)/2 | Glass: Shutter-112 | Mesh H: H-10 | Mesh W: (W-22)/2',
  },
  '66-3': {
    name: '66mm 3 Track Sliding Window',
    tamilName: '3 டிராக் ஸ்லைடிங் (66mm)',
    category: 'sliding',
    material: '66 mm',
    heightDeduction: 88,
    widthType: 'addition',
    widthLabel: 'Width Overlap Addition ((W + X)/3)',
    widthValue: 48,
    glassReference: 'shutter',
    glassDeduction: 112,
    formulaDescription:
      'Sash H: H-88 | Sash W: (W+48)/3 | Glass: Shutter-112 (H-200, (W+48)/3-112) | Interlock: Sash H-5',
  },
  '85-2': {
    name: '85mm 2 Track Heavy Sliding Door',
    tamilName: '2 டிராக் டோர் (85mm Door)',
    category: 'sliding',
    material: '85 mm',
    heightDeduction: 94,
    widthType: 'deduction',
    widthLabel: 'Width Deduction ((W - X)/2)',
    widthValue: 2,
    glassReference: 'shutter',
    glassDeduction: 152,
    formulaDescription:
      'Sash H: H-94 | Sash W: (W-2)/2 | Glass: Shutter-152 | Interlock: Sash H-5',
  },
  '85-2.5': {
    name: '85mm 2.5 Track Sliding Door with Mesh',
    tamilName: '2.5 டிராக் டோர் மெஷ் (85mm Door)',
    category: 'sliding',
    material: '85 mm',
    heightDeduction: 82,
    widthType: 'addition',
    widthLabel: 'Width Overlap Addition ((W + X)/2)',
    widthValue: 12,
    glassReference: 'shutter',
    glassDeduction: 152,
    hasMesh: true,
    defaultMeshDeduction: 0,
    defaultMeshWidthDeduction: 12,
    meshWidthType: 'addition',
    meshWidthLabel: 'Mesh Width Overlap Addition ((W + X)/2)',
    formulaDescription:
      'Sash H: H-82 | Sash W: (W+12)/2 | Glass: Shutter-152 | Mesh: Same H & W as Sash (or custom)',
  },
  '85-3': {
    name: '85mm 3 Track Heavy Sliding Door',
    tamilName: '3 டிராக் டோர் (85mm Door)',
    category: 'sliding',
    material: '85 mm',
    heightDeduction: 88,
    widthType: 'addition',
    widthLabel: 'Width Overlap Addition ((W + X)/3)',
    widthValue: 90,
    glassReference: 'shutter',
    glassDeduction: 152,
    formulaDescription:
      'Sash H: H-88 | Sash W: (W+90)/3 | Glass: Shutter-152 | Interlock: Sash H-5',
  },
  '85-3-mesh': {
    name: '3 Track Sliding Door with Mesh – 85 mm',
    tamilName: '3 டிராக் ஸ்லைடிங் டோர் மெஷ் (85mm)',
    category: 'sliding',
    material: '85 mm',
    heightDeduction: 88,
    widthType: 'addition',
    widthLabel: 'Width Overlap Addition ((W + X)/2)',
    widthValue: 3,
    glassReference: 'shutter',
    glassDeduction: 152,
    hasMesh: true,
    defaultMeshDeduction: 0,
    defaultMeshWidthDeduction: 3,
    meshWidthType: 'addition',
    meshWidthLabel: 'Mesh Width Overlap Addition ((W + X)/2)',
    formulaDescription:
      'Sash H: H-88 | Sash W: (W+3)/2 | Mesh: Same H & W as Sash (or custom) | Glass: Shutter-152 | Interlock: Sash H-5',
  },
  'open-single': {
    name: 'Single Open Casement Window',
    tamilName: 'தனி திறக்கும் ஜன்னல் (1 Shutter)',
    category: 'open',
    material: '60 mm',
    heightDeduction: 64,
    widthType: 'deduction',
    widthLabel: 'Width Deduction (W - X)',
    widthValue: 64,
    glassReference: 'shutter',
    glassDeduction: 124,
    formulaDescription:
      'Sash H: H-64 | Sash W: W-64 | Glass: Shutter-124 (1 Pc)',
  },
  'open-double': {
    name: 'Double Open Window with Mullion',
    tamilName: 'இரட்டை திறக்கும் ஜன்னல் (2 Shutter + Mullion)',
    category: 'open',
    material: '60 mm',
    heightDeduction: 64,
    widthType: 'deduction',
    widthLabel: 'Width Deduction (W/2 - X)',
    widthValue: 37,
    glassReference: 'shutter',
    glassDeduction: 126,
    hasMullion: true,
    defaultMullionDeduction: 6,
    formulaDescription:
      'Sash H: H-64 | Sash W: W/2-37 | Glass: Shutter-126 (2 Pcs) | Mullion: Outer Frame H-6 (1 Pc)',
  },
  'open-triple': {
    name: '3-Open Window with 2 Mullions',
    tamilName: '3-திறக்கும் ஜன்னல் (3 Shutter + 2 Mullion)',
    category: 'open',
    material: '60 mm',
    heightDeduction: 64,
    widthType: 'deduction',
    widthLabel: 'Width Deduction (W/3 - X)',
    widthValue: 40,
    glassReference: 'shutter',
    glassDeduction: 125,
    hasMullion: true,
    defaultMullionDeduction: 6,
    formulaDescription:
      'Sash H: H-64 | Sash W: W/3-40 | Glass: Shutter-125 (3 Pcs) | Mullions: Outer Frame H-6 (2 Pcs)',
  },
  'door-with-bottom': {
    name: 'Single Open Door with Bottom – 108 mm',
    tamilName: 'சிங்கிள் ஓபன் டோர் - பாட்டம் உண்டு',
    category: 'door',
    material: '108 mm',
    heightDeduction: 63,
    widthType: 'deduction',
    widthLabel: 'Width Deduction (W - X)',
    widthValue: 63,
    glassReference: 'none',
    glassDeduction: 0,
    formulaDescription:
      'Sash H: H-63 | Sash W: W-63 | Solid/PVC Panel Door (No Glass Cut Required)',
  },
  'door-without-bottom': {
    name: 'Single Open Door without Bottom – 108 mm',
    tamilName: 'சிங்கிள் ஓபன் டோர் - பாட்டம் இல்லை',
    category: 'door',
    material: '108 mm',
    heightDeduction: 38,
    widthType: 'deduction',
    widthLabel: 'Width Deduction (W - X)',
    widthValue: 63,
    glassReference: 'none',
    glassDeduction: 0,
    formulaDescription:
      'Sash H: H-38 | Sash W: W-63 | Solid/PVC Panel Door (No Glass Cut Required)',
  },
  'double-door-with-bottom': {
    name: 'Double Open Door with Bottom – 108 mm',
    tamilName: 'டபுள் ஓபன் டோர் - பாட்டம் உண்டு',
    category: 'door',
    material: '108 mm',
    heightDeduction: 63,
    widthType: 'deduction',
    widthLabel: 'Width Deduction (W/2 - X)',
    widthValue: 35,
    glassReference: 'none',
    glassDeduction: 0,
    formulaDescription:
      'Sash H: H-63 | Sash W: W/2-35 | Solid/PVC Panel Door (No Glass Cut Required)',
  },
  'double-door-without-bottom': {
    name: 'Double Open Door without Bottom – 108 mm',
    tamilName: 'டபுள் ஓபன் டோர் - பாட்டம் இல்லை',
    category: 'door',
    material: '108 mm',
    heightDeduction: 38,
    widthType: 'deduction',
    widthLabel: 'Width Deduction (W/2 - X)',
    widthValue: 35,
    glassReference: 'none',
    glassDeduction: 0,
    formulaDescription:
      'Sash H: H-38 | Sash W: W/2-35 | Solid/PVC Panel Door (No Glass Cut Required)',
  },
  fixed: {
    name: 'Fixed Window (Direct Glazing)',
    tamilName: 'நிலையான ஜன்னல் (Direct Glazing)',
    category: 'fixed',
    material: '50 mm',
    heightDeduction: 0,
    widthType: 'none',
    widthLabel: 'Direct Outer Frame Only',
    widthValue: 0,
    glassReference: 'frame',
    glassDeduction: 96,
    formulaDescription:
      'Outer Frame Only (No Sash) | Direct Frame Glazing Glass: Outer Frame (OU) - 96 mm',
  },
  'ventilator-normal': {
    name: 'Ventilator (Standard Louver)',
    tamilName: 'வென்டிலேட்டர் (நேரடி அங்குலம் → MM)',
    category: 'ventilator',
    material: '50 mm',
    heightDeduction: 0,
    widthType: 'none',
    widthLabel: 'Direct Outer Frame Only',
    widthValue: 0,
    glassReference: 'none',
    glassDeduction: 0,
    formulaDescription:
      'Outer Frame Only (No Sash) | Louver Frame (No Glass Cut Required)',
  },
  'ventilator-fan-left': {
    name: 'Ventilator with Fan (Left)',
    tamilName: 'வென்டிலேட்டர் மின்விசிறி (இடது)',
    category: 'ventilator',
    material: '50 mm',
    heightDeduction: 0,
    widthType: 'none',
    widthLabel: 'Direct Outer Frame Only',
    widthValue: 0,
    glassReference: 'none',
    glassDeduction: 0,
    formulaDescription:
      'Outer Frame Only (No Sash) | Exhaust Fan Provision Left (No Glass Cut Required)',
  },
  'ventilator-fan-right': {
    name: 'Ventilator with Fan (Right)',
    tamilName: 'வென்டிலேட்டர் மின்விசிறி (வலது)',
    category: 'ventilator',
    material: '50 mm',
    heightDeduction: 0,
    widthType: 'none',
    widthLabel: 'Direct Outer Frame Only',
    widthValue: 0,
    glassReference: 'none',
    glassDeduction: 0,
    formulaDescription:
      'Outer Frame Only (No Sash) | Exhaust Fan Provision Right (No Glass Cut Required)',
  },
  'ventilator-fan': {
    name: 'Ventilator with Fan (Left)',
    tamilName: 'வென்டிலேட்டர் மின்விசிறி (இடது)',
    category: 'ventilator',
    material: '50 mm',
    heightDeduction: 0,
    widthType: 'none',
    widthLabel: 'Direct Outer Frame Only',
    widthValue: 0,
    glassReference: 'none',
    glassDeduction: 0,
    formulaDescription:
      'Outer Frame Only (No Sash) | Exhaust Fan Provision (No Glass Cut Required)',
  },
}

type SettingsProjectSummary = {
  id: string
  customer_id?: string | null
  serial_number?: string | null
  name: string
}

interface SettingsProps {
  language: Language
  selectedProjectId?: string | null
  selectedCustomer?: Customer | null
  onSelectCustomer?: (customer: Customer | null, projectId: string | null) => void
}

export default function Settings({
  language,
  selectedProjectId = null,
  selectedCustomer = null,
  onSelectCustomer,
}: SettingsProps) {
  const [selectedModel, setSelectedModel] = useState<WindowModelId>('58-2')
  const [customers, setCustomers] = useState<Customer[]>(() => {
    try {
      const raw = localStorage.getItem('ls-interiors-customers')
      if (raw) {
        const parsed: unknown = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          const activeList = (parsed as Customer[]).filter((c) => c.is_active)
          if (
            selectedCustomer &&
            !activeList.some((c) => c.id === selectedCustomer.id)
          ) {
            return [selectedCustomer, ...activeList]
          }
          return activeList
        }
      }
    } catch {
      // Ignore cache read error
    }
    return selectedCustomer ? [selectedCustomer] : []
  })
  const [projectByCustomerId, setProjectByCustomerId] = useState<
    Record<string, SettingsProjectSummary>
  >({})

  const effectiveCustomerId = selectedCustomer?.id || null
  const matchedCustomerProject = effectiveCustomerId
    ? projectByCustomerId[effectiveCustomerId] || null
    : null
  const effectiveProjectId =
    selectedProjectId || matchedCustomerProject?.id || null

  const [customFormulas, setCustomFormulas] = useState<
    Record<string, CustomDeductionOverrides>
  >(() =>
    loadLocalCustomerOrProjectFormulas(
      selectedCustomer?.id ?? null,
      selectedProjectId
    )
  )
  const [formulaDirty, setFormulaDirty] = useState(false)
  const [formulaSource, setFormulaSource] =
    useState<FormulaSource>('builtin')
  const [saveStatus, setSaveStatus] = useState<string>('')
  const [saveFailed, setSaveFailed] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const latestFormulasRef = useRef(customFormulas)
  const formulaRevisionRef = useRef(0)
  const authScopeKey = getShopDefaultFormulasStorageKey()
  const currentFormulaScopeKey = `${authScopeKey ?? 'no-session'}:${getFormulaScopeKey(
    effectiveCustomerId,
    effectiveProjectId
  )}`
  const currentFormulaScopeRef = useRef<FormulaSaveScope>({
    key: currentFormulaScopeKey,
    authScopeKey,
    customerId: effectiveCustomerId,
    projectId: effectiveProjectId,
  })

  useEffect(() => {
    currentFormulaScopeRef.current = {
      key: currentFormulaScopeKey,
      authScopeKey,
      customerId: effectiveCustomerId,
      projectId: effectiveProjectId,
    }
  }, [authScopeKey, currentFormulaScopeKey, effectiveCustomerId, effectiveProjectId])

  useEffect(() => {
    latestFormulasRef.current = customFormulas
  }, [customFormulas])

  useEffect(() => {
    return formulaSaveQueue.subscribe((task, succeeded) => {
      if (
        currentFormulaScopeRef.current.key !== task.key ||
        formulaRevisionRef.current !== task.revision
      ) {
        return
      }

      setFormulaDirty(!succeeded)
      setSaveFailed(!succeeded)
      setSaveStatus(
        succeeded
          ? language === 'en'
            ? 'Auto-saved!'
            : 'தானாகச் சேமிக்கப்பட்டது!'
          : language === 'en'
            ? 'Save failed. Changes remain pending; please retry.'
            : 'சேமிப்பு தோல்வியடைந்தது. மாற்றங்கள் நிலுவையில் உள்ளன; மீண்டும் முயற்சிக்கவும்.'
      )
      if (succeeded) {
        setTimeout(() => setSaveStatus(''), 2000)
      }
    })
  }, [language])

  useEffect(() => {
    let cancelled = false

    const loadCustomersAndProjects = async () => {
      try {
        const [custResp, projResp] = await Promise.all([
          authFetch(apiUrl('/customers/')),
          authFetch(apiUrl('/projects/')),
        ])

        if (!cancelled && custResp.ok) {
          const custList: unknown = await custResp.json()
          if (Array.isArray(custList)) {
            const activeList = (custList as Customer[]).filter((c) => c.is_active)
            if (
              selectedCustomer &&
              !activeList.some((c) => c.id === selectedCustomer.id)
            ) {
              activeList.unshift(selectedCustomer)
            }
            setCustomers(activeList)
          }
        }

        if (!cancelled && projResp.ok) {
          const projList: unknown = await projResp.json()
          if (Array.isArray(projList)) {
            const map: Record<string, SettingsProjectSummary> = {}
            for (const proj of projList as SettingsProjectSummary[]) {
              if (proj.customer_id && !map[proj.customer_id]) {
                map[proj.customer_id] = proj
              }
            }
            setProjectByCustomerId(map)
          }
        }
      } catch {
        // Offline cache remains usable for customer list
      }
    }

    void loadCustomersAndProjects()
    return () => {
      cancelled = true
    }
  }, [selectedCustomer])

  const activePreset = FORMULA_PRESETS[selectedModel]
  const activeOverrides = customFormulas[selectedModel] || {}

  useEffect(() => {
    let cancelled = false
    const scope: FormulaSaveScope = {
      key: `${getShopDefaultFormulasStorageKey() ?? 'no-session'}:${getFormulaScopeKey(
        effectiveCustomerId,
        effectiveProjectId
      )}`,
      authScopeKey: getShopDefaultFormulasStorageKey(),
      customerId: effectiveCustomerId,
      projectId: effectiveProjectId,
    }
    const revisionAtLoad = formulaRevisionRef.current

    const loadFromBackend = async () => {
      const pendingTask = formulaSaveQueue.getPendingTask(scope.key)
      if (pendingTask) {
        latestFormulasRef.current = pendingTask.formulas
        formulaRevisionRef.current = pendingTask.revision
        setCustomFormulas(pendingTask.formulas)
        setFormulaSource(
          pendingTask.projectId
            ? 'project'
            : pendingTask.customerId
              ? 'customer'
              : 'shop_default'
        )
        setFormulaDirty(true)

        const succeeded = await formulaSaveQueue.flush(scope.key)
        if (
          !cancelled &&
          currentFormulaScopeRef.current.key === scope.key &&
          formulaRevisionRef.current === pendingTask.revision &&
          !succeeded
        ) {
          setSaveFailed(true)
          setSaveStatus(
            language === 'en'
              ? 'Save failed. Changes remain pending; please retry.'
              : 'சேமிப்பு தோல்வியடைந்தது. மாற்றங்கள் நிலுவையில் உள்ளன; மீண்டும் முயற்சிக்கவும்.'
          )
        }
        return
      }

      const result = await fetchCustomerOrProjectFormulaSettings(
        scope.customerId,
        scope.projectId
      )
      if (
        !cancelled &&
        currentFormulaScopeRef.current.key === scope.key &&
        formulaRevisionRef.current === revisionAtLoad
      ) {
        latestFormulasRef.current = result.formulas
        setCustomFormulas(result.formulas)
        setFormulaSource(result.source)
        setFormulaDirty(false)
        setSaveFailed(false)
      }
    }

    void loadFromBackend()
    return () => {
      cancelled = true
      void formulaSaveQueue.flush(scope.key, true)
    }
  }, [effectiveCustomerId, effectiveProjectId, language])

  const handleCustomerDropdownChange = async (nextCustomerId: string) => {
    const scope = currentFormulaScopeRef.current
    if (formulaSaveQueue.getPendingTask(scope.key)) {
      setIsSyncing(true)
      const succeeded = await formulaSaveQueue.flush(scope.key)
      setIsSyncing(false)
      if (!succeeded) {
        setFormulaDirty(true)
        setSaveFailed(true)
        setSaveStatus(
          language === 'en'
            ? 'Save failed. Changes remain pending; please retry before switching.'
            : 'சேமிப்பு தோல்வியடைந்தது. மாற்றங்கள் நிலுவையில் உள்ளன; மீண்டும் முயற்சிக்கவும்.'
        )
        return
      }
    }

    if (!nextCustomerId) {
      onSelectCustomer?.(null, null)
      return
    }
    const nextCustomer = customers.find((c) => c.id === nextCustomerId) || null
    const matchedProjId = projectByCustomerId[nextCustomerId]?.id ?? null
    onSelectCustomer?.(nextCustomer, matchedProjId)
  }

  const updateOverride = (
    field: keyof CustomDeductionOverrides,
    value: number | undefined
  ) => {
    setFormulaSource(
      effectiveProjectId
        ? 'project'
        : effectiveCustomerId
          ? 'customer'
          : 'shop_default'
    )
    const currentFormulas = latestFormulasRef.current
    const current = currentFormulas[selectedModel] || {}
    const updatedOverrides: CustomDeductionOverrides = {
      ...current,
      [field]: value,
    }
    if (field === 'meshWidthAdditionMM') {
      delete updatedOverrides.meshWidthDeductionMM
    } else if (field === 'meshWidthDeductionMM') {
      delete updatedOverrides.meshWidthAdditionMM
    }
    const updatedAll = {
      ...currentFormulas,
      [selectedModel]: updatedOverrides,
    }
    latestFormulasRef.current = updatedAll
    setCustomFormulas(updatedAll)
    setFormulaDirty(true)
    setSaveFailed(false)
    setSaveStatus(language === 'en' ? 'Saving...' : 'சேமிக்கிறது...')
    const task = formulaSaveQueue.schedule(
      currentFormulaScopeRef.current,
      updatedAll
    )
    formulaRevisionRef.current = task.revision
  }

  const saveFormulasNow = async () => {
    const scope = currentFormulaScopeRef.current
    const pendingTask = formulaSaveQueue.getPendingTask(scope.key)
    if (!formulaDirty && !pendingTask) {
      setSaveStatus(
        language === 'en'
          ? 'No changes to save'
          : 'சேமிக்க மாற்றங்கள் இல்லை'
      )
      setTimeout(() => setSaveStatus(''), 2500)
      return
    }

    const revision = pendingTask?.revision ?? formulaRevisionRef.current
    setIsSyncing(true)
    setSaveFailed(false)
    setSaveStatus(language === 'en' ? 'Saving...' : 'சேமிக்கிறது...')
    const ok = await formulaSaveQueue.flush(scope.key)
    setIsSyncing(false)

    if (
      currentFormulaScopeRef.current.key !== scope.key ||
      formulaRevisionRef.current !== revision
    ) {
      return
    }
    setFormulaDirty(!ok)
    setSaveFailed(!ok)
    setSaveStatus(
      ok
          ? scope.projectId
            ? language === 'en'
              ? 'Customer Order Formula Settings Saved!'
              : 'ஆர்டர் ஃபார்முலா அமைப்புகள் சேமிக்கப்பட்டன!'
            : scope.customerId
              ? language === 'en'
                ? 'Customer Formula Settings Saved!'
                : 'வாடிக்கையாளர் ஃபார்முலா அமைப்புகள் சேமிக்கப்பட்டன!'
              : language === 'en'
                ? 'Shop-Wide Formula Default Saved!'
                : 'கடைமுழுவதுமான இயல்புநிலை ஃபார்முலா சேமிக்கப்பட்டது!'
          : language === 'en'
            ? 'Save failed. Changes remain pending; please retry.'
            : 'சேமிப்பு தோல்வியடைந்தது. மாற்றங்கள் நிலுவையில் உள்ளன; மீண்டும் முயற்சிக்கவும்.'
    )
    if (ok) setTimeout(() => setSaveStatus(''), 2500)
  }

  const persistReset = async (
    nextFormulas: Record<string, CustomDeductionOverrides>,
    successMessage: string
  ) => {
    const scope = currentFormulaScopeRef.current
    latestFormulasRef.current = nextFormulas
    setCustomFormulas(nextFormulas)
    setFormulaDirty(true)
    setSaveFailed(false)
    setIsSyncing(true)
    setSaveStatus(language === 'en' ? 'Saving...' : 'சேமிக்கிறது...')
    const task = formulaSaveQueue.schedule(scope, nextFormulas)
    formulaRevisionRef.current = task.revision

    const succeeded = await formulaSaveQueue.flush(scope.key)
    setIsSyncing(false)
    if (
      currentFormulaScopeRef.current.key !== scope.key ||
      formulaRevisionRef.current !== task.revision
    ) {
      return
    }
    if (!succeeded) {
      setFormulaDirty(true)
      setSaveFailed(true)
      setSaveStatus(
          language === 'en'
            ? 'Save failed. Changes remain pending; please retry.'
            : 'சேமிப்பு தோல்வியடைந்தது. மாற்றங்கள் நிலுவையில் உள்ளன; மீண்டும் முயற்சிக்கவும்.'
      )
      return
    }

    const result = await fetchCustomerOrProjectFormulaSettings(
      scope.customerId,
      scope.projectId
    )
    if (
      currentFormulaScopeRef.current.key !== scope.key ||
      formulaRevisionRef.current !== task.revision
    ) {
      return
    }
    latestFormulasRef.current = result.formulas
    setCustomFormulas(result.formulas)
    setFormulaSource(result.source)
    setFormulaDirty(false)
    setSaveFailed(false)
    setSaveStatus(successMessage)
    setTimeout(() => setSaveStatus(''), 2000)
  }

  const resetCurrentModel = () => {
    if (
      formulaSource === 'builtin' &&
      !effectiveCustomerId &&
      !effectiveProjectId
    ) {
      setFormulaDirty(false)
      setSaveFailed(false)
      setSaveStatus(
          language === 'en'
            ? 'Reset to workshop defaults'
            : 'பணிமனை இயல்புநிலைக்கு மீட்டமைக்கப்பட்டது'
      )
      setTimeout(() => setSaveStatus(''), 2000)
      return
    }

    const updated = { ...latestFormulasRef.current }
    if (formulaSource !== 'shop_default' || !effectiveCustomerId) {
      delete updated[selectedModel]
    } else {
      for (const modelId of Object.keys(updated)) delete updated[modelId]
    }
    setSaveStatus(
      language === 'en' ? 'Saving...' : 'சேமிக்கிறது...'
    )
    void persistReset(
      updated,
      language === 'en'
          ? 'Reset to workshop defaults'
          : 'பணிமனை இயல்புநிலைக்கு மீட்டமைக்கப்பட்டது'
    )
  }

  const resetAllModels = () => {
    const confirmed = window.confirm(
      language === 'en'
        ? 'Are you sure you want to reset ALL profile formulas for this customer to workshop standards?'
        : 'இந்த வாடிக்கையாளருக்கான அனைத்து ஃபார்முலாக்களையும் ஆரம்ப நிலைக்கு மீட்டமைக்க விரும்புகிறீர்களா?'
    )
    if (!confirmed) return

    void persistReset(
      {},
      language === 'en'
        ? 'All models reset to defaults'
        : 'அனைத்து மாடல்களும் இயல்புநிலைக்கு மீட்டமைக்கப்பட்டன'
    )
  }

  // Calculate live preview cuts for a standard test dimension (48" x 60" / 1219 x 1524 mm)
  const previewResult = calculateSlidingWindow({
    modelId: selectedModel,
    height: 60,
    width: 48,
    unit: 'inches',
    applyTolerance: false,
    customOverrides: activeOverrides,
  })

  const categories = [
    {
      id: 'sliding',
      labelEn: '58mm Sliding Series',
      labelTa: '58mm ஸ்லைடிங் தொடர்',
      models: WINDOW_MODELS.filter(
        (m) => m.category === 'sliding' && m.material === '58 mm'
      ),
    },
    {
      id: 'sliding66',
      labelEn: '66mm Sliding Series',
      labelTa: '66mm ஸ்லைடிங் தொடர்',
      models: WINDOW_MODELS.filter(
        (m) => m.category === 'sliding' && m.material === '66 mm'
      ),
    },
    {
      id: 'door85',
      labelEn: '85mm Heavy Sliding Doors',
      labelTa: '85mm கனரக ஸ்லைடிங் கதவு',
      models: WINDOW_MODELS.filter(
        (m) => m.category === 'sliding' && m.material === '85 mm'
      ),
    },
    {
      id: 'open',
      labelEn: '60mm Casement / Open Windows',
      labelTa: '60mm திறக்கும் ஜன்னல்கள்',
      models: WINDOW_MODELS.filter((m) => m.category === 'open'),
    },
    {
      id: 'door108',
      labelEn: '108mm Open Doors',
      labelTa: '108mm ஓபன் கதவுகள்',
      models: WINDOW_MODELS.filter((m) => m.category === 'door'),
    },
    {
      id: 'fixedVent',
      labelEn: 'Fixed & Ventilators',
      labelTa: 'நிலையான ஜன்னல் & வென்டிலேட்டர்',
      models: WINDOW_MODELS.filter(
        (m) =>
          (m.category === 'fixed' || m.category === 'ventilator') &&
          m.id !== 'ventilator-fan'
      ),
    },
  ]

  return (
    <div className="settings-workspace">
      <div className="settings-header">
        <h2>
          {language === 'en'
            ? 'Fabrication Formula Settings'
            : 'ஃபார்முலா அமைப்புகள்'}
        </h2>
        <p>
          {language === 'en'
            ? 'Customize millimeter cutting deductions and glass formulas independently for each customer. Every new customer starts at workshop defaults.'
            : 'ஒவ்வொரு வாடிக்கையாளருக்கும் தனித்தனியாக வெட்டு கழித்தல் மற்றும் கண்ணாடி கணக்கீடுகளை மாற்றவும்.'}
        </p>

        <section className="settings-shop-default" aria-labelledby="settings-shop-default-title">
          <div className="settings-shop-default-header">
            <div>
              <h3 id="settings-shop-default-title">
                {language === 'en'
                  ? 'Shop-Wide Default Formula'
                  : 'கடைமுழுவதுமான இயல்புநிலை ஃபார்முலா'}
              </h3>
              <p>
                {language === 'en'
                  ? 'Set the baseline fabrication formulas used when no customer or project override applies.'
                  : 'வாடிக்கையாளர் அல்லது திட்ட மாற்று ஃபார்முலா இல்லாதபோது பயன்படுத்தப்படும் அடிப்படை ஃபார்முலாக்களை அமைக்கவும்.'}
              </p>
            </div>
            <button
              type="button"
              className="settings-shop-default-btn"
              onClick={() => void handleCustomerDropdownChange('')}
              aria-pressed={!effectiveCustomerId && !effectiveProjectId}
            >
              {language === 'en'
                ? 'Edit Shop Default'
                : 'கடை இயல்புநிலையைத் திருத்து'}
            </button>
          </div>

          <div className="settings-scope-status" aria-live="polite">
            <span>
              {language === 'en' ? 'Active scope:' : 'செயலில் உள்ள வரம்பு:'}
            </span>
            <strong>
              {effectiveProjectId
                ? language === 'en'
                  ? 'Project-Specific Override'
                  : 'திட்டத்திற்கான மாற்று ஃபார்முலா'
                : effectiveCustomerId
                  ? language === 'en'
                    ? 'Customer-Specific Override'
                    : 'வாடிக்கையாளருக்கான மாற்று ஃபார்முலா'
                  : language === 'en'
                    ? 'Shop-Wide Default'
                    : 'கடைமுழுவதுமான இயல்புநிலை'}
            </strong>
          </div>

          <p className="settings-formula-priority">
            {language === 'en'
              ? 'Formula priority: Project → Customer → Shop Default → Built-in.'
              : 'ஃபார்முலா முன்னுரிமை: திட்டம் → வாடிக்கையாளர் → கடை இயல்புநிலை → உள்ளமைந்தது.'}
          </p>
        </section>

        <div
          style={{
            marginTop: '12px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            alignItems: 'center',
            padding: '10px 14px',
            borderRadius: '8px',
            background: effectiveCustomerId ? '#ecfdf5' : '#fffbeb',
            border: effectiveCustomerId
              ? '1px solid #a7f3d0'
              : '1px solid #fde68a',
          }}
        >
          <label
            htmlFor="settings-customer-select"
            style={{
              fontSize: '13px',
              fontWeight: 700,
              color: effectiveCustomerId ? '#065f46' : '#92400e',
            }}
          >
            {language === 'en' ? 'Customer:' : 'வாடிக்கையாளர்:'}
          </label>
          <select
            id="settings-customer-select"
            value={effectiveCustomerId || ''}
            onChange={(e) => void handleCustomerDropdownChange(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '13px',
              fontWeight: 600,
              background: '#ffffff',
              color: '#0f172a',
              minWidth: '240px',
              maxWidth: '100%',
            }}
          >
            <option value="">
              {language === 'en'
                ? 'Shop-Wide Default'
                : 'கடைமுழுவதுமான இயல்புநிலை'}
            </option>
            {customers.map((customer) => {
              const proj = projectByCustomerId[customer.id]
              const projTag = proj?.serial_number
                ? ` [${proj.serial_number}]`
                : ''
              return (
                <option key={customer.id} value={customer.id}>
                  {customer.serial_number ? `${customer.serial_number} · ` : ''}
                  {customer.name}
                  {customer.phone ? ` (${customer.phone})` : ''}
                  {projTag}
                </option>
              )
            })}
          </select>

          <span
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: effectiveCustomerId ? '#065f46' : '#92400e',
            }}
          >
            {effectiveCustomerId
              ? effectiveProjectId
                ? language === 'en'
                  ? `Isolated formula settings for ${selectedCustomer?.name || 'Customer'}${matchedCustomerProject?.serial_number ? ` (${matchedCustomerProject.serial_number})` : ''}`
                  : `${selectedCustomer?.name || 'வாடிக்கையாளர்'} — தனிப்பட்ட ஃபார்முலா அமைப்புகள்`
                : language === 'en'
                  ? `Isolated formula settings for ${selectedCustomer?.name || 'Customer'} (New Order — starts at Workshop Default)`
                  : `${selectedCustomer?.name || 'வாடிக்கையாளர்'} — புதிய ஆர்டர் (ஆரம்ப நிலை)`
              : language === 'en'
                ? 'Select or create a customer to save isolated formula settings permanently.'
                : 'நிரந்தரமாக சேமிக்க ஒரு வாடிக்கையாளரைத் தேர்ந்தெடுக்கவும்.'}
          </span>
        </div>
      </div>

      <div className="settings-layout">
        {/* Profile Series Navigation Sidebar */}
        <aside className="settings-sidebar">
          {categories.map((cat) => (
            <div key={cat.id}>
              <div className="settings-category-title">
                {language === 'en' ? cat.labelEn : cat.labelTa}
              </div>
              {cat.models.map((model) => (
                <button
                  type="button"
                  key={model.id}
                  className={`settings-model-btn ${
                    selectedModel === model.id ? 'active' : ''
                  }`}
                  onClick={() => setSelectedModel(model.id)}
                >
                  <span>
                    {language === 'en'
                      ? model.name
                      : FORMULA_PRESETS[model.id]?.tamilName || model.name}
                  </span>
                  <span className="settings-model-badge">
                    {model.shortCode}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </aside>

        {/* Selected Profile Settings Card */}
        <div className="settings-content-card">
          <div className="settings-model-header">
            <div>
              <h3>
                {language === 'en'
                  ? activePreset.name
                  : activePreset.tamilName}
              </h3>
              <span>
                {language === 'en' ? 'Material Series' : 'பொருள் தொடர்'}:{' '}
                <strong>{activePreset.material}</strong> |{' '}
                {language === 'en' ? 'Code' : 'குறியீடு'}:{' '}
                <code>{activePreset.category.toUpperCase()}</code>
              </span>
            </div>

            {saveStatus && (
              <span
                className="settings-save-indicator"
                style={saveFailed ? { color: '#b91c1c' } : undefined}
              >
                {saveFailed ? '⚠' : '✓'} {saveStatus}
              </span>
            )}
          </div>

          {/* Workshop Rule Reference Box */}
          <div className="settings-rule-box">
            <span className="settings-rule-title">
              {language === 'en'
                ? 'Workshop Standard Fabrication Rule'
                : 'பணிமனை நிலையான ஃபார்முலா'}
            </span>
            <p className="settings-rule-desc">
              {activePreset.formulaDescription}
            </p>
            <div className="settings-glass-badge">
              {activePreset.glassReference === 'shutter' &&
                (language === 'en'
                  ? '✓ Glass Formula: Deducted directly from Sash (Shutter) Dimensions'
                  : '✓ கண்ணாடி: ஷட்டர் அளவிலிருந்து நேரடியாக கழிக்கப்படுகிறது')}
              {activePreset.glassReference === 'frame' &&
                (language === 'en'
                  ? '✓ Glass Formula: Deducted directly from Outer Frame (OU) Dimensions'
                  : '✓ கண்ணாடி: வெளிப்புற சட்ட அளவிலிருந்து நேரடியாக கழிக்கப்படுகிறது')}
              {activePreset.glassReference === 'none' &&
                (language === 'en'
                  ? '✓ Solid Panel / Louver Opening (No Glass Cut Required)'
                  : '✓ கண்ணாடி தேவையில்லை')}
            </div>
          </div>

          {/* Custom Deduction Override Inputs */}
          <div className="settings-inputs-grid">
            {/* Height Deduction */}
            {activePreset.heightDeduction > 0 && (
              <div className="settings-field">
                <label>
                  {language === 'en'
                    ? 'Sash Height Deduction (mm)'
                    : 'ஷட்டர் உயரம் கழித்தல் (mm)'}
                </label>
                <input
                  type="number"
                  placeholder={`${language === 'en' ? 'Default' : 'இயல்புநிலை'}: ${activePreset.heightDeduction} mm (H - ${activePreset.heightDeduction})`}
                  value={activeOverrides.heightDeductionMM ?? ''}
                  onChange={(e) =>
                    updateOverride(
                      'heightDeductionMM',
                      e.target.value === '' ? undefined : Number(e.target.value)
                    )
                  }
                />
                <span className="settings-field-note">
                  {language === 'en' ? 'Outer Frame H' : 'வெளி சட்டகம் H'} - {activeOverrides.heightDeductionMM ?? activePreset.heightDeduction} mm
                </span>
              </div>
            )}

            {/* Width Deduction or Overlap Addition */}
            {activePreset.widthType !== 'none' && (
              <div className="settings-field">
                <label>
                  {language === 'en'
                    ? `${activePreset.widthLabel} (mm)`
                    : activePreset.widthType === 'addition'
                      ? 'அகலம் கூடுதல் / ஓவர்லேப் (mm)'
                      : activePreset.widthLabel.includes('W/2')
                        ? 'அகலம் கழித்தல் (W/2 - X) (mm)'
                        : activePreset.widthLabel.includes('W/3')
                          ? 'அகலம் கழித்தல் (W/3 - X) (mm)'
                          : activePreset.widthLabel.includes('W/4')
                            ? 'அகலம் கழித்தல் (W/4 - X) (mm)'
                            : 'அகலம் கழித்தல் (mm)'}
                </label>
                <input
                  type="number"
                  placeholder={`${language === 'en' ? 'Default' : 'இயல்புநிலை'}: ${activePreset.widthValue} mm`}
                  value={
                    activePreset.widthType === 'addition'
                      ? activeOverrides.widthAdditionMM ?? ''
                      : activeOverrides.widthDeductionMM ?? ''
                  }
                  onChange={(e) => {
                    const val =
                      e.target.value === '' ? undefined : Number(e.target.value)
                    if (activePreset.widthType === 'addition') {
                      updateOverride('widthAdditionMM', val)
                    } else {
                      updateOverride('widthDeductionMM', val)
                    }
                  }}
                />
                <span className="settings-field-note">
                  {activePreset.widthType === 'addition'
                    ? `W + ${activeOverrides.widthAdditionMM ?? activePreset.widthValue} mm ${language === 'en' ? 'overlap' : 'கூடுதல்'}`
                    : activePreset.widthLabel.includes('W/2')
                    ? `(W / 2) - ${activeOverrides.widthDeductionMM ?? activePreset.widthValue} mm ${language === 'en' ? 'deduction' : 'கழித்தல்'}`
                    : activePreset.widthLabel.includes('W/3')
                    ? `(W / 3) - ${activeOverrides.widthDeductionMM ?? activePreset.widthValue} mm ${language === 'en' ? 'deduction' : 'கழித்தல்'}`
                    : activePreset.widthLabel.includes('W/4')
                    ? `(W / 4) - ${activeOverrides.widthDeductionMM ?? activePreset.widthValue} mm ${language === 'en' ? 'deduction' : 'கழித்தல்'}`
                    : `W - ${activeOverrides.widthDeductionMM ?? activePreset.widthValue} mm ${language === 'en' ? 'deduction' : 'கழித்தல்'}`}
                </span>
              </div>
            )}

            {/* Glass Deduction */}
            {activePreset.glassReference !== 'none' ? (
              <div className="settings-field">
                <label>
                  {activePreset.glassReference === 'shutter'
                    ? language === 'en'
                      ? 'Glass Deduction from Shutter (mm)'
                      : 'ஷட்டரிலிருந்து கண்ணாடி கழித்தல் (mm)'
                    : language === 'en'
                      ? 'Glass Deduction from Outer Frame (mm)'
                      : 'வெளிப்புற சட்டத்திலிருந்து கண்ணாடி கழித்தல் (mm)'}
                </label>
                <input
                  type="number"
                  placeholder={`${language === 'en' ? 'Default' : 'இயல்புநிலை'}: ${activePreset.glassDeduction} mm`}
                  value={activeOverrides.glassDeductionMM ?? ''}
                  onChange={(e) =>
                    updateOverride(
                      'glassDeductionMM',
                      e.target.value === '' ? undefined : Number(e.target.value)
                    )
                  }
                />
                <span className="settings-field-note">
                  {activePreset.glassReference === 'shutter'
                    ? `${language === 'en' ? 'Glass' : 'கண்ணாடி'} = ${language === 'en' ? 'Shutter' : 'ஷட்டர்'} - ${activeOverrides.glassDeductionMM ?? activePreset.glassDeduction} mm`
                    : `${language === 'en' ? 'Glass' : 'கண்ணாடி'} = ${language === 'en' ? 'Outer Frame (OU)' : 'வெளி சட்டகம்'} - ${activeOverrides.glassDeductionMM ?? activePreset.glassDeduction} mm`}
                </span>
              </div>
            ) : (
              <div className="settings-field">
                <label>
                  {language === 'en' ? 'Glazing Schedule' : 'கண்ணாடி அளவு'}
                </label>
                <div
                  style={{
                    padding: '10px 12px',
                    background: '#f8fafc',
                    border: '1px dashed #cbd5e1',
                    borderRadius: '6px',
                    fontSize: '13px',
                    color: '#64748b',
                  }}
                >
                  ℹ{' '}
                  {language === 'en'
                    ? 'Solid door / louver profile: No glass cut required.'
                    : 'கண்ணாடி தேவையில்லை.'}
                </div>
              </div>
            )}

            {/* Mullion Deduction (for casement double and triple) */}
            {activePreset.hasMullion && (
              <div className="settings-field">
                <label>
                  {language === 'en'
                    ? 'Mullion Deduction from Frame Height (mm)'
                    : 'முல்லியன் கழித்தல் (mm)'}
                </label>
                <input
                  type="number"
                  placeholder={`${language === 'en' ? 'Default' : 'இயல்புநிலை'}: ${activePreset.defaultMullionDeduction ?? 6} mm (H - 6)`}
                  value={activeOverrides.mullionDeductionMM ?? ''}
                  onChange={(e) =>
                    updateOverride(
                      'mullionDeductionMM',
                      e.target.value === '' ? undefined : Number(e.target.value)
                    )
                  }
                />
                <span className="settings-field-note">
                  {language === 'en' ? 'Mullion Cut = Outer Frame H' : 'முல்லியன் = வெளி சட்டகம் H'} - {activeOverrides.mullionDeductionMM ?? activePreset.defaultMullionDeduction ?? 6} mm
                </span>
              </div>
            )}

            {/* Mosquito Mesh Height & Specific Width Settings (for all 2.5 track mm) */}
            {activePreset.hasMesh && (
              <>
                <div className="settings-field">
                  <label>
                    {language === 'en'
                      ? 'Mosquito Mesh Height Deduction (mm)'
                      : 'கொசுவலை உயரம் கழித்தல் (mm)'}
                  </label>
                  <input
                    type="number"
                    placeholder={`${language === 'en' ? 'Default' : 'இயல்புநிலை'}: ${activePreset.defaultMeshDeduction ?? 0} mm`}
                    value={
                      activeOverrides.meshHeightDeductionMM ??
                      activeOverrides.meshDeductionMM ??
                      ''
                    }
                    onChange={(e) =>
                      updateOverride(
                        'meshHeightDeductionMM',
                        e.target.value === '' ? undefined : Number(e.target.value)
                      )
                    }
                  />
                  <span className="settings-field-note">
                    {(selectedModel === '85-2.5' || selectedModel === '85-3-mesh') &&
                    activeOverrides.meshHeightDeductionMM === undefined &&
                    activeOverrides.meshDeductionMM === undefined
                      ? language === 'en'
                        ? 'Mesh Height = Same as Sash Height (or enter H - X mm)'
                        : 'கொசுவலை உயரம் = ஷட்டர் உயரத்திற்கு சமம்'
                      : `${language === 'en' ? 'Mesh Height = Outer Frame H' : 'கொசுவலை உயரம் = வெளி சட்டகம் H'} - ${
                          activeOverrides.meshHeightDeductionMM ??
                          activeOverrides.meshDeductionMM ??
                          activePreset.defaultMeshDeduction ??
                          0
                        } mm`}
                  </span>
                </div>

                <div className="settings-field">
                  <label>
                    {language === 'en'
                      ? activePreset.meshWidthLabel || 'Mosquito Mesh Width Setting (mm)'
                      : 'கொசுவலை அகலம் அமைப்பு (mm)'}
                  </label>
                  <input
                    type="number"
                    placeholder={`${language === 'en' ? 'Default' : 'இயல்புநிலை'}: ${
                      activePreset.defaultMeshWidthDeduction ?? activePreset.widthValue
                    } mm`}
                    value={
                      activePreset.meshWidthType === 'addition'
                        ? activeOverrides.meshWidthAdditionMM ?? ''
                        : activeOverrides.meshWidthDeductionMM ?? ''
                    }
                    onChange={(e) => {
                      const val =
                        e.target.value === '' ? undefined : Number(e.target.value)
                      if (activePreset.meshWidthType === 'addition') {
                        updateOverride('meshWidthAdditionMM', val)
                      } else {
                        updateOverride('meshWidthDeductionMM', val)
                      }
                    }}
                  />
                  <span className="settings-field-note">
                    {activePreset.meshWidthType === 'addition'
                      ? `Mesh Width = (W + ${
                          activeOverrides.meshWidthAdditionMM ??
                          activePreset.defaultMeshWidthDeduction ??
                          activePreset.widthValue
                        }) / 2 mm`
                      : `Mesh Width = (W - ${
                          activeOverrides.meshWidthDeductionMM ??
                          activePreset.defaultMeshWidthDeduction ??
                          activePreset.widthValue
                        }) / 2 mm`}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Live Calculation Preview Box */}
          <div className="settings-preview-box">
            <div className="settings-preview-title">
              🔍{' '}
              {language === 'en'
                ? 'Live Calculation Simulation (Test Dimension: 48" × 60" / 1219 × 1524 mm)'
                : 'நேரடி கணக்கீடு முன்னோட்டம் (48" × 60")'}
            </div>
            <table className="settings-preview-table">
              <thead>
                <tr>
                  <th>{language === 'en' ? 'Outer Frame (H × W)' : 'வெளி சட்டகம் (H × W)'}</th>
                  <th>{language === 'en' ? 'Sash Cut (H × W)' : 'ஷட்டர் கட்டிங் (H × W)'}</th>
                  <th>{language === 'en' ? 'Sash Pieces' : 'ஷட்டர் எண்'}</th>
                  <th>{language === 'en' ? 'Interlock' : 'இன்டர்லாக்'}</th>
                  <th>{language === 'en' ? 'Mullion' : 'முல்லியன்'}</th>
                  <th>{language === 'en' ? 'Mesh Cut' : 'கொசுவலை'}</th>
                  <th>{language === 'en' ? 'Glass Cut (H × W)' : 'கண்ணாடி கட்டிங் (H × W)'}</th>
                  <th>{language === 'en' ? 'Glass Pcs' : 'கண்ணாடி எண்'}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    {previewResult.outerFrameHeight} × {previewResult.outerFrameWidth} mm
                  </td>
                  <td>
                    {previewResult.sashHeight !== null
                      ? `${previewResult.sashHeight} × ${previewResult.sashWidth} mm`
                      : '-'}
                  </td>
                  <td>
                    {previewResult.sashHeightPieces > 0
                      ? `${previewResult.sashHeightPieces} ${language === 'en' ? 'pcs' : 'எண்'}`
                      : '-'}
                  </td>
                  <td>
                    {previewResult.interlock !== null
                      ? `${previewResult.interlock} mm`
                      : '-'}
                  </td>
                  <td>
                    {previewResult.mullion !== null
                      ? `${previewResult.mullion} mm (${previewResult.mullionPieces} ${language === 'en' ? 'pc' : 'எண்'})`
                      : '-'}
                  </td>
                  <td>
                    {previewResult.meshHeight !== null
                      ? `${previewResult.meshHeight} × ${previewResult.meshWidth} mm`
                      : '-'}
                  </td>
                  <td>
                    {previewResult.glassHeight !== null
                      ? `${previewResult.glassHeight} × ${previewResult.glassWidth} mm`
                      : '-'}
                  </td>
                  <td>
                    {previewResult.glassPieces > 0
                      ? `${previewResult.glassPieces} ${language === 'en' ? 'pcs' : 'எண்'}`
                      : '-'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Action buttons */}
          <div className="settings-actions">
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => void saveFormulasNow()}
                disabled={isSyncing}
                style={{
                  background: isSyncing ? '#9ca3af' : '#16a34a',
                  color: '#ffffff',
                  border: 'none',
                  padding: '9px 16px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: isSyncing ? 'not-allowed' : 'pointer',
                }}
              >
                {isSyncing
                  ? language === 'en'
                    ? '⏳ Saving...'
                    : '⏳ சேமிக்கிறது...'
                  : language === 'en'
                    ? '💾 Save Formula Settings'
                    : '💾 ஃபார்முலாவை சேமி'}
              </button>

              <button
                type="button"
                className="settings-btn-reset-model"
                onClick={resetCurrentModel}
              >
                {language === 'en'
                  ? 'Reset This Profile'
                  : 'இந்த சுயவிவரத்தை மீட்டமை'}
              </button>

              <button
                type="button"
                className="settings-btn-reset-all"
                onClick={resetAllModels}
              >
                {language === 'en'
                  ? 'Reset All Profiles to Defaults'
                  : 'அனைத்தையும் மீட்டமை'}
              </button>
            </div>

            <span style={{ fontSize: '13px', color: '#64748b' }}>
              {language === 'en'
                ? 'All formula changes take effect immediately on Measurements & Orders.'
                : 'மாற்றங்கள் உடனடியாக அளவீடுகளில் பிரதிபலிக்கும்.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
