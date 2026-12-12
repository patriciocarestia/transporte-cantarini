import { useSyncExternalStore } from 'react'
import { localToday } from '../domain/dates'
import {
  allocatedByDocument,
  allocateFifo,
  documentLabel,
  findCustomerByCuit,
  findDuplicate,
  isCredit,
  linesTotal,
  openItems,
} from '../domain/ledger'
import { money } from '../domain/format'
import { billsConflict, payablesBook } from '../domain/payables'
import type { Allocation, Audit, Bill, Book, Customer, Data, Document, Id, Receipt, Supplier, SupplierPayment } from '../domain/types'
import { generateSampleData, SAMPLE_USERS } from './sampleData'

const STORAGE_KEY = 'tc-prototype-v1'

export class BusinessError extends Error {}

export type NewDocument = Omit<Document, 'id' | 'audit'>
export type NewReceipt = Omit<Receipt, 'id' | 'number' | 'audit'>
export type NewCustomer = Omit<Customer, 'id' | 'code'>
export type NewSupplier = Omit<Supplier, 'id' | 'code'>
export type NewBill = Omit<Bill, 'id' | 'audit' | 'allocations'>
export type NewSupplierPayment = Omit<SupplierPayment, 'id' | 'number' | 'audit'>
export type VoidableKind = 'document' | 'receipt' | 'bill' | 'supplierPayment'

export interface Repository {
  getData(): Data
  subscribe(fn: () => void): () => void
  createCustomer(c: NewCustomer, userId: Id): Customer
  updateCustomer(id: Id, changes: Partial<NewCustomer>): void
  createDocument(c: NewDocument, userId: Id): Document
  createReceipt(r: NewReceipt, userId: Id): Receipt
  createSupplier(s: NewSupplier): Supplier
  updateSupplier(id: Id, changes: Partial<NewSupplier>): void
  createBill(b: NewBill, userId: Id): Bill
  createSupplierPayment(p: NewSupplierPayment, userId: Id): SupplierPayment
  voidRecord(kind: VoidableKind, id: Id, reason: string, userId: Id): void
  reset(): void
}

const newId = () => Math.random().toString(36).slice(2, 10)
const now = () => new Date().toISOString()

class LocalRepository implements Repository {
  private data: Data
  private listeners = new Set<() => void>()

  constructor() {
    this.data = this.load() ?? generateSampleData(localToday())
  }

  private load(): Data | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      return raw ? { ...generateSampleData(localToday()), ...(JSON.parse(raw) as Partial<Data>), users: SAMPLE_USERS } : null
    } catch {
      return null
    }
  }

  private commit(next: Data) {
    this.data = next
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    this.listeners.forEach((fn) => fn())
  }

  getData = () => this.data

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  createCustomer(c: NewCustomer): Customer {
    const cuit = c.cuit.replace(/\D/g, '')
    const existing = findCustomerByCuit(this.data, cuit)
    if (existing) throw new BusinessError(`Ya existe un cliente con ese CUIT: ${existing.legalName}`)
    const customer: Customer = { ...c, cuit, id: newId(), code: `C${String(this.data.customers.length + 1).padStart(3, '0')}` }
    this.commit({ ...this.data, customers: [...this.data.customers, customer] })
    return customer
  }

  updateCustomer(id: Id, changes: Partial<NewCustomer>) {
    if (changes.cuit) {
      const other = findCustomerByCuit(this.data, changes.cuit)
      if (other && other.id !== id) throw new BusinessError(`Ese CUIT ya es de ${other.legalName}`)
    }
    this.commit({ ...this.data, customers: this.data.customers.map((c) => (c.id === id ? { ...c, ...changes } : c)) })
  }

  private validateAllocations(book: Book, allocations: Allocation[], accountId: Id) {
    const applied = allocatedByDocument(book)
    for (const a of allocations) {
      const doc = book.documents.find((c) => c.id === a.documentId)
      if (!doc || doc.customerId !== accountId) throw new BusinessError('La factura aplicada no es de esta cuenta')
      if (a.amount <= 0) throw new BusinessError('Los importes aplicados tienen que ser mayores a cero')
      const open = doc.total - (applied.get(doc.id) ?? 0)
      if (a.amount > open) throw new BusinessError(`A ${documentLabel(doc)} le quedan solo ${money(open)} pendientes`)
    }
  }

  createDocument(c: NewDocument, userId: Id): Document {
    if (findDuplicate(this.data, c)) throw new BusinessError(`${documentLabel(c)} ya está cargado`)
    if (c.total <= 0) throw new BusinessError('El total tiene que ser mayor a cero')
    if (isCredit(c.type)) {
      this.validateAllocations(this.data, c.allocations ?? [], c.customerId)
      const applied = (c.allocations ?? []).reduce((s, a) => s + a.amount, 0)
      if (applied > c.total) throw new BusinessError('Se aplica más que el total de la nota de crédito')
    }
    const doc: Document = { ...c, id: newId(), audit: { createdBy: userId, createdAt: now() } }
    this.commit({ ...this.data, documents: [...this.data.documents, doc] })
    return doc
  }

  createReceipt(r: NewReceipt, userId: Id): Receipt {
    const lines = r.lines.filter((l) => l.amount > 0)
    if (!lines.length) throw new BusinessError('El cobro no tiene importes')
    this.validateAllocations(this.data, r.allocations, r.customerId)
    const total = lines.reduce((s, l) => s + l.amount, 0)
    const applied = r.allocations.reduce((s, a) => s + a.amount, 0)
    if (applied > total) throw new BusinessError('Se aplica más de lo que se cobró')
    const number = Math.max(0, ...this.data.receipts.map((x) => x.number)) + 1
    const receipt: Receipt = { ...r, lines, id: newId(), number, audit: { createdBy: userId, createdAt: now() } }
    this.commit({ ...this.data, receipts: [...this.data.receipts, receipt] })
    return receipt
  }

  createSupplier(s: NewSupplier): Supplier {
    const cuit = s.cuit.replace(/\D/g, '')
    const existing = this.data.suppliers.find((x) => x.cuit === cuit)
    if (existing) throw new BusinessError(`Ya existe un proveedor con ese CUIT: ${existing.legalName}`)
    const supplier: Supplier = { ...s, cuit, id: newId(), code: `P${String(this.data.suppliers.length + 1).padStart(3, '0')}` }
    this.commit({ ...this.data, suppliers: [...this.data.suppliers, supplier] })
    return supplier
  }

  updateSupplier(id: Id, changes: Partial<NewSupplier>) {
    const other = this.data.suppliers.find((x) => x.cuit === changes.cuit && x.id !== id)
    if (other) throw new BusinessError(`Ese CUIT ya es de ${other.legalName}`)
    this.commit({ ...this.data, suppliers: this.data.suppliers.map((s) => (s.id === id ? { ...s, ...changes } : s)) })
  }

  createBill(b: NewBill, userId: Id): Bill {
    if (b.total <= 0) throw new BusinessError('El total tiene que ser mayor a cero')
    if (billsConflict(this.data.bills, b)) throw new BusinessError(`${documentLabel(b)} de este proveedor ya está cargada`)
    const allocations = isCredit(b.type) ? allocateFifo(openItems(payablesBook(this.data), localToday(), b.supplierId), b.total) : undefined
    const bill: Bill = { ...b, allocations, id: newId(), audit: { createdBy: userId, createdAt: now() } }
    this.commit({ ...this.data, bills: [...this.data.bills, bill] })
    return bill
  }

  createSupplierPayment(p: NewSupplierPayment, userId: Id): SupplierPayment {
    const lines = p.lines.filter((l) => l.amount > 0)
    if (!lines.length) throw new BusinessError('El pago no tiene importe')
    this.validateAllocations(payablesBook(this.data), p.allocations, p.supplierId)
    const applied = p.allocations.reduce((s, a) => s + a.amount, 0)
    if (applied > linesTotal(lines)) throw new BusinessError('Se aplica más de lo que se pagó')
    const number = Math.max(0, ...this.data.supplierPayments.map((x) => x.number)) + 1
    const payment: SupplierPayment = { ...p, lines, id: newId(), number, audit: { createdBy: userId, createdAt: now() } }
    this.commit({ ...this.data, supplierPayments: [...this.data.supplierPayments, payment] })
    return payment
  }

  voidRecord(kind: VoidableKind, id: Id, reason: string, userId: Id) {
    if (!reason.trim()) throw new BusinessError('Indicá el motivo de la anulación')
    const voided = { by: userId, at: now(), reason: reason.trim() }
    const mark = <T extends { id: Id; audit: Audit }>(xs: T[]) => xs.map((x) => (x.id === id ? { ...x, audit: { ...x.audit, voided } } : x))
    if (kind === 'receipt') return this.commit({ ...this.data, receipts: mark(this.data.receipts) })
    if (kind === 'supplierPayment') return this.commit({ ...this.data, supplierPayments: mark(this.data.supplierPayments) })
    const book = kind === 'bill' ? payablesBook(this.data) : this.data
    if (allocatedByDocument(book).get(id))
      throw new BusinessError(`Tiene ${kind === 'bill' ? 'pagos' : 'cobros'} o notas de crédito aplicados. Anulá eso primero.`)
    if (kind === 'bill') return this.commit({ ...this.data, bills: mark(this.data.bills) })
    this.commit({ ...this.data, documents: mark(this.data.documents) })
  }

  reset() {
    this.commit(generateSampleData(localToday()))
  }
}

export const repo: Repository = new LocalRepository()

export function useData(): Data {
  return useSyncExternalStore(repo.subscribe, repo.getData)
}
