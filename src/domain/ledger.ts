import { daysBetween, startOfMonth } from './dates'
import type { Allocation, Book, Customer, DocType, Document, Id, Receipt, ReceiptLine } from './types'

export const isCredit = (t: DocType) => t === 'NCA' || t === 'NCB' || t === 'NCC'
export const isDebit = (t: DocType) => !isCredit(t)
export const isActive = (x: { audit: { voided?: unknown } }) => !x.audit.voided

export const linesTotal = (ls: ReceiptLine[]) => ls.reduce((s, l) => s + l.amount, 0)
export const cashTotal = (ls: ReceiptLine[]) => ls.filter((l) => l.kind === 'payment').reduce((s, l) => s + l.amount, 0)
export const withholdingsTotal = (ls: ReceiptLine[]) => ls.filter((l) => l.kind === 'withholding').reduce((s, l) => s + l.amount, 0)
const sumAllocations = (as: Allocation[] = []) => as.reduce((s, a) => s + a.amount, 0)
export function allocatedByDocument(d: Book): Map<Id, number> {
  const m = new Map<Id, number>()
  const add = (as: Allocation[] = []) => as.forEach((a) => m.set(a.documentId, (m.get(a.documentId) ?? 0) + a.amount))
  d.receipts.filter(isActive).forEach((r) => add(r.allocations))
  d.documents.filter((c) => isActive(c) && isCredit(c.type)).forEach((c) => add(c.allocations))
  return m
}

export type Bucket = 'current' | 'd1_30' | 'd31_60' | 'd61_90' | 'd90'
export const BUCKETS: { id: Bucket; label: string }[] = [
  { id: 'current', label: 'No vencido' },
  { id: 'd1_30', label: '1 a 30 días' },
  { id: 'd31_60', label: '31 a 60 días' },
  { id: 'd61_90', label: '61 a 90 días' },
  { id: 'd90', label: 'Más de 90 días' },
]

export function bucketFor(daysOverdue: number): Bucket {
  if (daysOverdue <= 0) return 'current'
  if (daysOverdue <= 30) return 'd1_30'
  if (daysOverdue <= 60) return 'd31_60'
  if (daysOverdue <= 90) return 'd61_90'
  return 'd90'
}

export interface OpenItem {
  document: Document
  balance: number
  daysOverdue: number
  bucket: Bucket
}

export function openItems(d: Book, today: string, customerId?: Id): OpenItem[] {
  const applied = allocatedByDocument(d)
  return d.documents
    .filter((c) => isActive(c) && isDebit(c.type) && (!customerId || c.customerId === customerId))
    .map((c) => {
      const balance = c.total - (applied.get(c.id) ?? 0)
      const daysOverdue = daysBetween(c.dueDate, today)
      return { document: c, balance, daysOverdue, bucket: bucketFor(daysOverdue) }
    })
    .filter((p) => p.balance > 0)
    .sort((a, b) => a.document.dueDate.localeCompare(b.document.dueDate))
}

export interface Summary {
  balance: number
  overdue: number
  current: number
  unappliedCredit: number
  openItems: OpenItem[]
  maxDaysOverdue: number
  byBucket: Record<Bucket, number>
}

const emptyBuckets = (): Record<Bucket, number> => ({ current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0 })
export function unappliedCredit(d: Book, customerId: Id): number {
  const fromReceipts = d.receipts
    .filter((x) => isActive(x) && x.customerId === customerId)
    .reduce((s, x) => s + linesTotal(x.lines) - sumAllocations(x.allocations), 0)
  const fromNotes = d.documents
    .filter((c) => isActive(c) && isCredit(c.type) && c.customerId === customerId)
    .reduce((s, c) => s + c.total - sumAllocations(c.allocations), 0)
  return fromReceipts + fromNotes
}

export function customerSummary(d: Book, customerId: Id, today: string): Summary {
  const items = openItems(d, today, customerId)
  const byBucket = emptyBuckets()
  items.forEach((p) => (byBucket[p.bucket] += p.balance))
  const overdue = items.filter((p) => p.daysOverdue > 0).reduce((s, p) => s + p.balance, 0)
  const credit = unappliedCredit(d, customerId)
  return {
    balance: overdue + byBucket.current - credit,
    overdue,
    current: byBucket.current,
    unappliedCredit: credit,
    openItems: items,
    maxDaysOverdue: Math.max(0, ...items.map((p) => p.daysOverdue)),
    byBucket,
  }
}

export function balanceFromMovements(d: Book, customerId: Id): number {
  const mine = d.documents.filter((c) => isActive(c) && c.customerId === customerId)
  const debits = mine.filter((c) => isDebit(c.type)).reduce((s, c) => s + c.total, 0)
  const credits = mine.filter((c) => isCredit(c.type)).reduce((s, c) => s + c.total, 0)
  const received = d.receipts.filter((r) => isActive(r) && r.customerId === customerId).reduce((s, r) => s + linesTotal(r.lines), 0)
  return debits - credits - received
}

export const DOC_TYPE_NAME: Record<DocType, string> = {
  FA: 'Factura A',
  FB: 'Factura B',
  NDA: 'Nota de débito A',
  NDB: 'Nota de débito B',
  NCA: 'Nota de crédito A',
  NCB: 'Nota de crédito B',
  FC: 'Factura C',
  NCC: 'Nota de crédito C',
  OB: 'Saldo inicial',
}

export const WITHHOLDING_NAME = {
  income: 'Ret. Ganancias',
  vat: 'Ret. IVA',
  grossIncome: 'Ret. Ingresos Brutos',
  social: 'Ret. SUSS',
  other: 'Otra retención',
} as const

export const PAYMENT_METHOD_NAME = {
  transfer: 'Transferencia',
  check: 'Cheque',
  cash: 'Efectivo',
  other: 'Otro',
} as const

export function documentLabel(c: Pick<Document, 'type' | 'pointOfSale' | 'number'>) {
  if (c.type === 'OB') return 'Saldo inicial'
  return `${c.type} ${String(c.pointOfSale).padStart(4, '0')}-${String(c.number).padStart(8, '0')}`
}

export const receiptLabel = (r: Pick<Receipt, 'number'>) => `Recibo ${String(r.number).padStart(6, '0')}`

const receiptDetail = (r: Receipt) =>
  r.lines.map((l) => (l.kind === 'payment' ? PAYMENT_METHOD_NAME[l.method] : WITHHOLDING_NAME[l.withholding])).join(' + ')

export interface LedgerRow {
  id: Id
  source: 'document' | 'receipt'
  date: string
  concept: string
  reference: string
  debit: number
  credit: number
  balance: number
  voided: boolean
  voidReason?: string
  attachment?: string
  createdBy: Id
  detail?: string
}

export function customerLedger(d: Book, customerId: Id): LedgerRow[] {
  const rows: Omit<LedgerRow, 'balance'>[] = []
  for (const c of d.documents.filter((x) => x.customerId === customerId)) {
    const credit = isCredit(c.type)
    rows.push({
      id: c.id,
      source: 'document',
      date: c.date,
      concept: DOC_TYPE_NAME[c.type],
      reference: documentLabel(c),
      debit: credit ? 0 : c.total,
      credit: credit ? c.total : 0,
      voided: !!c.audit.voided,
      voidReason: c.audit.voided?.reason,
      attachment: c.pdf,
      createdBy: c.audit.createdBy,
      detail: c.type === 'OB' ? 'Migrado desde el sistema anterior' : undefined,
    })
  }
  for (const r of d.receipts.filter((x) => x.customerId === customerId)) {
    rows.push({
      id: r.id,
      source: 'receipt',
      date: r.date,
      concept: 'Cobro',
      reference: receiptLabel(r),
      debit: 0,
      credit: linesTotal(r.lines),
      voided: !!r.audit.voided,
      voidReason: r.audit.voided?.reason,
      attachment: r.attachment,
      createdBy: r.audit.createdBy,
      detail: receiptDetail(r),
    })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || b.debit - a.debit)
  let balance = 0
  return rows.map((f) => {
    if (!f.voided) balance += f.debit - f.credit
    return { ...f, balance }
  })
}

export function allocateFifo(items: OpenItem[], amount: number): Allocation[] {
  const out: Allocation[] = []
  let left = amount
  for (const p of items) {
    if (left <= 0) break
    const a = Math.min(left, p.balance)
    out.push({ documentId: p.document.id, amount: a })
    left -= a
  }
  return out
}

export function findDuplicate(d: Book, c: Pick<Document, 'type' | 'pointOfSale' | 'number'>): Document | undefined {
  if (c.type === 'OB') return undefined
  return d.documents.find((x) => isActive(x) && x.type === c.type && x.pointOfSale === c.pointOfSale && x.number === c.number)
}

export function findCustomerByCuit(d: Book, cuit: string): Customer | undefined {
  const clean = cuit.replace(/\D/g, '')
  return d.customers.find((c) => c.cuit === clean)
}

export interface Dashboard {
  totalReceivable: number
  overdue: number
  current: number
  unappliedCredit: number
  collectedThisMonth: number
  withheldThisMonth: number
  openInvoices: number
  activeCustomers: number
  customersWithDebt: number
  byBucket: Record<Bucket, number>
  ranking: { customer: Customer; summary: Summary }[]
}

export function dashboard(d: Book, today: string): Dashboard {
  const byBucket = emptyBuckets()
  let overdue = 0
  let current = 0
  let credit = 0
  let invoices = 0
  const ranking = d.customers.map((customer) => {
    const summary = customerSummary(d, customer.id, today)
    overdue += summary.overdue
    current += summary.current
    credit += summary.unappliedCredit
    invoices += summary.openItems.length
    for (const b of BUCKETS) byBucket[b.id] += summary.byBucket[b.id]
    return { customer, summary }
  })
  ranking.sort((a, b) => b.summary.balance - a.summary.balance)
  const from = startOfMonth(today)
  const monthReceipts = d.receipts.filter((r) => isActive(r) && r.date >= from && r.date <= today)
  return {
    totalReceivable: overdue + current - credit,
    overdue,
    current,
    unappliedCredit: credit,
    collectedThisMonth: monthReceipts.reduce((s, r) => s + cashTotal(r.lines), 0),
    withheldThisMonth: monthReceipts.reduce((s, r) => s + withholdingsTotal(r.lines), 0),
    openInvoices: invoices,
    activeCustomers: d.customers.filter((c) => c.active).length,
    customersWithDebt: ranking.filter((r) => r.summary.balance > 0).length,
    byBucket,
    ranking,
  }
}
