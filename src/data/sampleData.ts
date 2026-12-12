import { addDays, daysBetween } from '../domain/dates'
import { cuitCheckDigit } from '../domain/format'
import type { Customer, Data, Document, ReceiptLine, Receipt, TaxCondition, WithholdingType } from '../domain/types'

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

type Profile = 'onTime' | 'late' | 'delinquent' | 'partial' | 'advance' | 'new'

const CUSTOMERS: [string, string, string, number, Profile, boolean, TaxCondition?][] = [
  ['Aceitera Río Paraná S.A.', 'San Lorenzo', 'Santa Fe', 60, 'onTime', true],
  ['Agroindustrias del Litoral S.A.', 'Rosario', 'Santa Fe', 30, 'partial', true],
  ['Molienda San Martín S.R.L.', 'Venado Tuerto', 'Santa Fe', 30, 'late', false],
  ['Cooperativa Agrícola La Unión Ltda.', 'Marcos Juárez', 'Córdoba', 45, 'onTime', true],
  ['Frigorífico Las Acacias S.A.', 'Rafaela', 'Santa Fe', 30, 'late', true],
  ['Materiales Constructivos Delta S.R.L.', 'Campana', 'Buenos Aires', 30, 'delinquent', false],
  ['Logística Andina S.A.', 'Luján de Cuyo', 'Mendoza', 30, 'late', false],
  ['Semillera El Ombú S.A.', 'Junín', 'Buenos Aires', 30, 'onTime', false],
  ['Lácteos Valle Verde S.A.', 'Sunchales', 'Santa Fe', 15, 'onTime', true],
  ['Ferretería Industrial Norte S.R.L.', 'San Miguel de Tucumán', 'Tucumán', 30, 'delinquent', false],
  ['Granos del Oeste S.A.', 'Trenque Lauquen', 'Buenos Aires', 30, 'advance', true],
  ['Envases Plásticos Sur S.A.', 'Bahía Blanca', 'Buenos Aires', 45, 'onTime', false],
  ['Gómez Hnos. Acopio', 'Pergamino', 'Buenos Aires', 15, 'new', false, 'Monotributo'],
  ['Metalúrgica Paraná Medio S.A.', 'Paraná', 'Entre Ríos', 30, 'late', false],
]

const STREETS = [
  'Ruta 9 km 312',
  'Av. San Martín 1450',
  'Bv. Oroño 2210',
  'Ruta 34 km 228',
  'Belgrano 845',
  'Av. Mitre 3120',
  'Parque Industrial, Lote 14',
  'Ruta 5 km 451',
]

const GROSS_INCOME_JURISDICTION: Record<string, string> = {
  'Santa Fe': 'Santa Fe (API)',
  Córdoba: 'Córdoba (Rentas)',
  'Buenos Aires': 'Buenos Aires (ARBA)',
}

export const SAMPLE_USERS = [
  { id: 'u1', name: 'Ornella', email: 'ornella@cantarini.demo' },
  { id: 'u2', name: 'Nazareno', email: 'nazareno@cantarini.demo' },
  { id: 'u3', name: 'Maria Luján', email: 'marialujan@cantarini.demo' },
]

export const BANK_ACCOUNTS = ['Banco Nación CC 4521/09', 'Banco Santa Fe CC 0128/3', 'Caja (efectivo)']

export function generateSampleData(today: string): Data {
  const r = rng(20261210)
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)]
  const someUser = () => pick(['u1', 'u1', 'u2', 'u3'])
  let seq = 0
  const id = (p: string) => `${p}${++seq}`
  const stamp = (date: string) =>
    `${date}T${String(9 + Math.floor(r() * 8)).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}:00-03:00`
  const audit = (date: string) => ({ createdBy: someUser(), createdAt: stamp(date) })
  const newCuit = (prefix: string) => {
    let base = ''
    do base = `${prefix}${70000000 + Math.floor(r() * 9999999)}`
    while (cuitCheckDigit(base) === 10)
    return base + cuitCheckDigit(base)
  }

  const customers: Customer[] = CUSTOMERS.map(([legalName, city, province, term, , , tax], i) => ({
    id: `c${i + 1}`,
    code: `C${String(i + 1).padStart(3, '0')}`,
    legalName,
    cuit: newCuit(tax === 'Monotributo' ? '20' : '30'),
    address: pick(STREETS),
    city,
    province,
    phone: `0341 555-${String(1000 + Math.floor(r() * 8999))}`,
    email: `administracion@${
      legalName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[^a-z ]/g, '')
        .split(' ')[0]
    }.com.ar`,
    taxCondition: tax ?? 'Responsable Inscripto',
    paymentTermDays: term,
    createdOn: addDays(today, -400 - Math.floor(r() * 900)),
    active: true,
  }))

  const invoices: Document[] = []
  const notes: Document[] = []
  const receipts: Receipt[] = []
  const cutoff = addDays(today, -180)

  const openingBalance = (ci: number, pesos: number) =>
    invoices.push({
      id: id('ob'),
      customerId: customers[ci].id,
      type: 'OB',
      pointOfSale: 0,
      number: 0,
      date: cutoff,
      dueDate: cutoff,
      net: pesos * 100,
      vat: 0,
      otherTaxes: 0,
      total: pesos * 100,
      audit: { createdBy: 'u1', createdAt: stamp(cutoff) },
    })
  openingBalance(5, 1_840_000)
  openingBalance(3, 2_310_500)

  CUSTOMERS.forEach(([, , , term, profile], i) => {
    const c = customers[i]
    const perMonth = profile === 'new' ? 0 : 1 + Math.floor(r() * 3)
    const offsets: number[] = profile === 'new' ? [-12, -4] : Array.from({ length: perMonth * 6 }, () => -Math.floor(1 + r() * 175))
    offsets.sort((a, b) => a - b)
    for (const off of offsets) {
      const date = addDays(today, off)
      const total = Math.round((450_000 + r() * 3_800_000) / 100) * 100 * 100
      const net = Math.round(total / 1.21)
      invoices.push({
        id: id('f'),
        customerId: c.id,
        type: c.taxCondition === 'Monotributo' ? 'FB' : 'FA',
        pointOfSale: 3,
        number: 0,
        date,
        dueDate: addDays(date, term),
        net,
        vat: total - net,
        otherTaxes: 0,
        total,
        cae: String(76000000000000 + Math.floor(r() * 999999999999)),
        audit: audit(date),
      })
    }
  })

  invoices.sort((a, b) => a.date.localeCompare(b.date))
  const lastNumber: Record<string, number> = { FA: 1180, FB: 214 }
  invoices.forEach((f) => {
    if (f.type === 'OB') return
    f.number = ++lastNumber[f.type]
    f.pdf = `${f.type}_${String(f.pointOfSale).padStart(4, '0')}-${String(f.number).padStart(8, '0')}.pdf`
  })

  const dairyInvoice = invoices.filter((f) => f.customerId === 'c9' && f.type === 'FA').at(-1)
  if (dairyInvoice) {
    const total = Math.round(dairyInvoice.total * 0.1)
    const net = Math.round(total / 1.21)
    const date = addDays(dairyInvoice.date, 3) > today ? today : addDays(dairyInvoice.date, 3)
    notes.push({
      id: id('nc'),
      customerId: 'c9',
      type: 'NCA',
      pointOfSale: 3,
      number: 87,
      date,
      dueDate: date,
      net,
      vat: total - net,
      otherTaxes: 0,
      total,
      cae: String(76000000000000 + Math.floor(r() * 999999999999)),
      pdf: 'NCA_0003-00000087.pdf',
      allocations: [{ documentId: dairyInvoice.id, amount: total }],
      audit: audit(date),
    })
  }

  let receiptNumber = 4310
  const balanceOf = new Map(invoices.map((f) => [f.id, f.total]))
  notes.forEach((n) => n.allocations?.forEach((a) => balanceOf.set(a.documentId, balanceOf.get(a.documentId)! - a.amount)))

  function collect(customerId: string, docIds: string[], date: string, opts: { partialPct?: number; agent?: boolean } = {}) {
    if (date > today) date = today
    const allocations = docIds.map((documentId) => ({ documentId, amount: balanceOf.get(documentId)! }))
    if (opts.partialPct) {
      const last = allocations[allocations.length - 1]
      last.amount = Math.round((last.amount * opts.partialPct) / 10000) * 100
    }
    const total = allocations.reduce((s, a) => s + a.amount, 0)
    if (total <= 0) return
    const lines: ReceiptLine[] = []
    let withheld = 0
    const customer = customers.find((c) => c.id === customerId)!
    if (opts.agent && !opts.partialPct) {
      const net = Math.round(total / 1.21)
      const withhold = (type: WithholdingType, pct: number, extra: { regime?: string; jurisdiction?: string }) => {
        const amount = Math.round((net * pct) / 100 / 100) * 100
        withheld += amount
        lines.push({
          id: id('l'),
          kind: 'withholding',
          withholding: type,
          amount,
          certificate: `${Math.floor(r() * 9000) + 1000}-${Math.floor(r() * 90000000) + 10000000}`,
          ...extra,
        })
      }
      withhold('income', 2, { regime: '830 – Transporte de carga' })
      if (GROSS_INCOME_JURISDICTION[customer.province])
        withhold('grossIncome', 1.5, { jurisdiction: GROSS_INCOME_JURISDICTION[customer.province] })
    }
    lines.unshift({
      id: id('l'),
      kind: 'payment',
      method: r() < 0.82 ? 'transfer' : 'check',
      amount: total - withheld,
      account: pick(BANK_ACCOUNTS.slice(0, 2)),
      reference: String(Math.floor(r() * 900000000) + 100000000),
    })
    allocations.forEach((a) => balanceOf.set(a.documentId, balanceOf.get(a.documentId)! - a.amount))
    receipts.push({ id: id('r'), customerId, number: ++receiptNumber, date, lines, allocations, audit: audit(date) })
  }

  CUSTOMERS.forEach(([, , , , profile, agent], i) => {
    const cid = customers[i].id
    const docs = invoices.filter((f) => f.customerId === cid)
    const lastOverdue = docs.filter((x) => daysBetween(x.dueDate, today) > 0).at(-1)?.id
    docs.forEach((f, k) => {
      const overdue = daysBetween(f.dueDate, today)
      if (profile === 'onTime' && overdue >= 0) collect(cid, [f.id], addDays(f.dueDate, -Math.floor(r() * 4)), { agent })
      if (profile === 'partial' && overdue >= 0)
        collect(cid, [f.id], addDays(f.dueDate, Math.floor(r() * 5)), { agent, partialPct: f.id === lastOverdue ? 60 : undefined })
      if (profile === 'advance' && overdue >= 0) collect(cid, [f.id], addDays(f.dueDate, 1), { agent })
      if (profile === 'late' && overdue > 38 + (i % 3) * 9) collect(cid, [f.id], addDays(f.dueDate, 25 + Math.floor(r() * 12)), { agent })
      if (profile === 'delinquent' && overdue > 125 && k < 2) collect(cid, [f.id], addDays(f.dueDate, 40), { agent })
    })
  })

  receipts.push({
    id: id('r'),
    customerId: 'c11',
    number: ++receiptNumber,
    date: addDays(today, -6),
    lines: [{ id: id('l'), kind: 'payment', method: 'transfer', amount: 750_000_00, account: BANK_ACCOUNTS[0], reference: '482215930' }],
    allocations: [],
    notes: 'Anticipo a cuenta de viajes de cosecha',
    audit: audit(addDays(today, -6)),
  })

  const unionOpening = invoices.find((f) => f.type === 'OB' && f.customerId === 'c4')!
  collect('c4', [unionOpening.id], addDays(cutoff, 28))

  const duplicated = receipts.filter((x) => x.customerId === 'c1').at(-1)
  if (duplicated) {
    receipts.push({
      ...structuredClone(duplicated),
      id: id('r'),
      number: ++receiptNumber,
      audit: {
        createdBy: 'u3',
        createdAt: stamp(duplicated.date),
        voided: {
          by: 'u1',
          at: stamp(duplicated.date),
          reason: `Cargado dos veces: es el mismo cobro que el recibo ${String(duplicated.number).padStart(6, '0')}`,
        },
      },
    })
  }

  receipts.sort((a, b) => a.date.localeCompare(b.date))
  return { users: SAMPLE_USERS, customers, documents: [...invoices, ...notes], receipts }
}
