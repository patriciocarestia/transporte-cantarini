import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { allocateFifo, balanceFromMovements, bucketFor, customerLedger, customerSummary, findDuplicate, openItems } from './ledger'
import type { Data, Document } from './types'

const TODAY = '2026-12-10'
const ars = (pesos: number) => pesos * 100
const audit = { createdBy: 'u1', createdAt: '2026-12-01T10:00:00Z' }

function base(): Data {
  return {
    users: [{ id: 'u1', name: 'Test', email: 't@t' }],
    suppliers: [],
    bills: [],
    supplierPayments: [],
    customers: [
      {
        id: 'c1',
        code: 'C001',
        legalName: 'Cliente de prueba S.A.',
        cuit: '30712345678',
        address: '',
        city: '',
        province: '',
        phone: '',
        email: '',
        taxCondition: 'Responsable Inscripto',
        paymentTermDays: 30,
        createdOn: '2026-01-01',
        active: true,
      },
    ],
    documents: [],
    receipts: [],
  }
}

const invoice = (id: string, total: number, date = '2026-12-01', dueDate = '2026-12-31'): Document => ({
  id,
  customerId: 'c1',
  type: 'FA',
  pointOfSale: 3,
  number: Number(id.replace(/\D/g, '')) || 1,
  date,
  dueDate,
  net: Math.round(total / 1.21),
  vat: total - Math.round(total / 1.21),
  otherTaxes: 0,
  total,
  audit,
})

describe('Spec acceptance tests', () => {
  const d = base()
  d.documents.push(invoice('f1', ars(1_000_000)))
  const balance = () => customerSummary(d, 'c1', TODAY).balance

  it('1. Invoice of $1,000,000 → balance due $1,000,000', () => {
    expect(balance()).toBe(ars(1_000_000))
  })

  it('2. Transfer of $600,000 → balance $400,000', () => {
    d.receipts.push({
      id: 'r1',
      customerId: 'c1',
      number: 1,
      date: '2026-12-05',
      lines: [{ id: 'l1', kind: 'payment', method: 'transfer', amount: ars(600_000) }],
      allocations: [{ documentId: 'f1', amount: ars(600_000) }],
      audit,
    })
    expect(balance()).toBe(ars(400_000))
  })

  it('3. Withholdings of $20,000 + $15,000 → balance $365,000', () => {
    d.receipts.push({
      id: 'r2',
      customerId: 'c1',
      number: 2,
      date: '2026-12-05',
      lines: [
        { id: 'l2', kind: 'withholding', withholding: 'income', amount: ars(20_000) },
        { id: 'l3', kind: 'withholding', withholding: 'grossIncome', amount: ars(15_000) },
      ],
      allocations: [{ documentId: 'f1', amount: ars(35_000) }],
      audit,
    })
    expect(balance()).toBe(ars(365_000))
  })

  it('4. Credit note of $50,000 → balance $315,000', () => {
    d.documents.push({ ...invoice('nc1', ars(50_000)), type: 'NCA', allocations: [{ documentId: 'f1', amount: ars(50_000) }] })
    expect(balance()).toBe(ars(315_000))
    expect(openItems(d, TODAY, 'c1')[0].balance).toBe(ars(315_000))
  })

  it('Balance by movements matches balance by open invoices and the ledger', () => {
    expect(balanceFromMovements(d, 'c1')).toBe(balance())
    expect(customerLedger(d, 'c1').at(-1)!.balance).toBe(balance())
  })

  it('5. Loading the same invoice again → duplicate detected', () => {
    expect(findDuplicate(d, { type: 'FA', pointOfSale: 3, number: 1 })?.id).toBe('f1')
    expect(findDuplicate(d, { type: 'FA', pointOfSale: 3, number: 2 })).toBeUndefined()
    expect(findDuplicate(d, { type: 'FB', pointOfSale: 3, number: 1 })).toBeUndefined()
  })

  it('Voiding a receipt restores the balance; the row stays visible but is not added', () => {
    const r = d.receipts[0]
    r.audit = { ...audit, voided: { by: 'u1', at: '2026-12-06T00:00:00Z', reason: 'Error' } }
    expect(balance()).toBe(ars(915_000))
    expect(customerLedger(d, 'c1').find((f) => f.id === 'r1')?.voided).toBe(true)
    r.audit = audit
  })
})

describe('Aging', () => {
  it('7. Invoice 45 days overdue → 31–60 bucket', () => {
    const d = base()
    d.documents.push(invoice('f9', ars(100), '2026-09-26', addDays(TODAY, -45)))
    const [p] = openItems(d, TODAY, 'c1')
    expect(p.daysOverdue).toBe(45)
    expect(p.bucket).toBe('d31_60')
  })

  it('Bucket boundaries', () => {
    expect([0, 1, 30, 31, 60, 61, 90, 91].map(bucketFor)).toEqual([
      'current',
      'd1_30',
      'd1_30',
      'd31_60',
      'd31_60',
      'd61_90',
      'd61_90',
      'd90',
    ])
  })
})

describe('Allocation', () => {
  it('Applies to the oldest invoices first', () => {
    const d = base()
    d.documents.push(invoice('f1', ars(100), '2026-10-01', '2026-10-31'), invoice('f2', ars(200), '2026-11-01', '2026-11-30'))
    expect(allocateFifo(openItems(d, TODAY, 'c1'), ars(250))).toEqual([
      { documentId: 'f1', amount: ars(100) },
      { documentId: 'f2', amount: ars(150) },
    ])
  })

  it('A payment larger than the debt becomes customer credit', () => {
    const d = base()
    d.documents.push(invoice('f1', ars(100)))
    d.receipts.push({
      id: 'r1',
      customerId: 'c1',
      number: 1,
      date: '2026-12-05',
      lines: [{ id: 'l', kind: 'payment', method: 'cash', amount: ars(150) }],
      allocations: [{ documentId: 'f1', amount: ars(100) }],
      audit,
    })
    const s = customerSummary(d, 'c1', TODAY)
    expect(s.unappliedCredit).toBe(ars(50))
    expect(s.balance).toBe(-ars(50))
  })
})
