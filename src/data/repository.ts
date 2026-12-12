import { useSyncExternalStore } from 'react'
import { localToday } from '../domain/dates'
import { allocatedByDocument, documentLabel, findCustomerByCuit, findDuplicate, isCredit } from '../domain/ledger'
import { money } from '../domain/format'
import type { Allocation, Customer, Data, Document, Id, Receipt } from '../domain/types'
import { generateSampleData, SAMPLE_USERS } from './sampleData'

const STORAGE_KEY = 'tc-prototype-v1'

export class BusinessError extends Error {}

export type NewDocument = Omit<Document, 'id' | 'audit'>
export type NewReceipt = Omit<Receipt, 'id' | 'number' | 'audit'>
export type NewCustomer = Omit<Customer, 'id' | 'code'>
export type VoidableKind = 'document' | 'receipt'

export interface Repository {
  getData(): Data
  subscribe(fn: () => void): () => void
  createCustomer(c: NewCustomer, userId: Id): Customer
  updateCustomer(id: Id, changes: Partial<NewCustomer>): void
  createDocument(c: NewDocument, userId: Id): Document
  createReceipt(r: NewReceipt, userId: Id): Receipt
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
      return raw ? { ...(JSON.parse(raw) as Data), users: SAMPLE_USERS } : null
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

  private validateAllocations(allocations: Allocation[], customerId: Id) {
    const applied = allocatedByDocument(this.data)
    for (const a of allocations) {
      const doc = this.data.documents.find((c) => c.id === a.documentId)
      if (!doc || doc.customerId !== customerId) throw new BusinessError('La factura aplicada no es de este cliente')
      if (a.amount <= 0) throw new BusinessError('Los importes aplicados tienen que ser mayores a cero')
      const open = doc.total - (applied.get(doc.id) ?? 0)
      if (a.amount > open) throw new BusinessError(`A ${documentLabel(doc)} le quedan solo ${money(open)} por cobrar`)
    }
  }

  createDocument(c: NewDocument, userId: Id): Document {
    if (findDuplicate(this.data, c)) throw new BusinessError(`${documentLabel(c)} ya está cargado`)
    if (c.total <= 0) throw new BusinessError('El total tiene que ser mayor a cero')
    if (isCredit(c.type)) {
      this.validateAllocations(c.allocations ?? [], c.customerId)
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
    this.validateAllocations(r.allocations, r.customerId)
    const total = lines.reduce((s, l) => s + l.amount, 0)
    const applied = r.allocations.reduce((s, a) => s + a.amount, 0)
    if (applied > total) throw new BusinessError('Se aplica más de lo que se cobró')
    const number = Math.max(0, ...this.data.receipts.map((x) => x.number)) + 1
    const receipt: Receipt = { ...r, lines, id: newId(), number, audit: { createdBy: userId, createdAt: now() } }
    this.commit({ ...this.data, receipts: [...this.data.receipts, receipt] })
    return receipt
  }

  voidRecord(kind: VoidableKind, id: Id, reason: string, userId: Id) {
    if (!reason.trim()) throw new BusinessError('Indicá el motivo de la anulación')
    const voided = { by: userId, at: now(), reason: reason.trim() }
    if (kind === 'document') {
      const inUse =
        this.data.receipts.some((r) => !r.audit.voided && r.allocations.some((a) => a.documentId === id)) ||
        this.data.documents.some((n) => !n.audit.voided && n.allocations?.some((a) => a.documentId === id))
      if (inUse) throw new BusinessError('Tiene cobros o notas de crédito aplicados. Anulá eso primero.')
      this.commit({ ...this.data, documents: this.data.documents.map((x) => (x.id === id ? { ...x, audit: { ...x.audit, voided } } : x)) })
    } else {
      this.commit({ ...this.data, receipts: this.data.receipts.map((x) => (x.id === id ? { ...x, audit: { ...x.audit, voided } } : x)) })
    }
  }

  reset() {
    this.commit(generateSampleData(localToday()))
  }
}

export const repo: Repository = new LocalRepository()

export function useData(): Data {
  return useSyncExternalStore(repo.subscribe, repo.getData)
}
