import { beforeEach, describe, expect, it } from 'vitest'
import { repo } from '../data/repository'
import { generateSampleData } from '../data/sampleData'
import { localToday } from './dates'
import { balanceFromMovements, customerSummary, dashboard } from './ledger'
import { payablesBook, supplierLedger } from './payables'

const today = localToday()
const balance = (id: string) => customerSummary(payablesBook(repo.getData()), id, today).balance
const receivable = () => dashboard(repo.getData(), today).totalReceivable
const supplier = () =>
  repo.createSupplier({
    legalName: 'Gomería Test',
    category: 'Neumáticos',
    cuit: '30-11111111-8',
    address: '',
    city: '',
    province: 'Santa Fe',
    phone: '',
    email: '',
    taxCondition: 'Responsable Inscripto',
    paymentTermDays: 30,
    createdOn: today,
    active: true,
  })
const bill = (supplierId: string, number: number, total: number, type: 'FA' | 'NCA' = 'FA') =>
  repo.createBill({ supplierId, type, pointOfSale: 1, number, date: today, dueDate: today, net: total, vat: 0, otherTaxes: 0, total }, 'u1')
const pay = (supplierId: string, documentId: string, amount: number) =>
  repo.createSupplierPayment(
    {
      supplierId,
      date: today,
      lines: [{ id: 'l', kind: 'payment', method: 'transfer', amount }],
      allocations: [{ documentId, amount }],
    },
    'u1',
  )

describe('Payables', () => {
  beforeEach(() => repo.reset())

  it('A bill, a partial payment and a credit note move the balance, and leave receivables untouched', () => {
    const before = receivable()
    const s = supplier()
    const b = bill(s.id, 1, 100_000)
    expect(balance(s.id)).toBe(100_000)
    pay(s.id, b.id, 40_000)
    expect(balance(s.id)).toBe(60_000)
    bill(s.id, 2, 10_000, 'NCA')
    expect(balance(s.id)).toBe(50_000)
    expect(supplierLedger(repo.getData(), s.id).at(-1)!.balance).toBe(50_000)
    expect(receivable()).toBe(before)
  })

  it('Rejects duplicates and overpayments, and allows the same number from another supplier', () => {
    const s = supplier()
    const b = bill(s.id, 1, 100_000)
    expect(() => bill(s.id, 1, 100_000)).toThrow('ya está cargada')
    expect(() => bill('s1', 1, 100_000)).not.toThrow()
    expect(() => pay(s.id, b.id, 100_001)).toThrow('pendientes')
  })

  it('A paid bill is voided only after its payment', () => {
    const s = supplier()
    const b = bill(s.id, 1, 100_000)
    const p = pay(s.id, b.id, 100_000)
    expect(() => repo.voidRecord('bill', b.id, 'error', 'u1')).toThrow('Anulá eso primero')
    repo.voidRecord('supplierPayment', p.id, 'error', 'u1')
    expect(balance(s.id)).toBe(100_000)
    repo.voidRecord('bill', b.id, 'error', 'u1')
    expect(balance(s.id)).toBe(0)
  })

  it('Sample balances agree both ways', () => {
    const d = generateSampleData(today)
    const book = payablesBook(d)
    for (const s of d.suppliers) expect(customerSummary(book, s.id, today).balance).toBe(balanceFromMovements(book, s.id))
    expect(dashboard(book, today).overdue).toBeGreaterThan(0)
  })
})
