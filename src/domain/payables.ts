import { customerLedger, isActive, type LedgerRow } from './ledger'
import type { Bill, Book, Data, Id, SupplierPayment } from './types'

export function payablesBook(d: Data): Book {
  return {
    customers: d.suppliers,
    documents: d.bills.map(({ supplierId, ...b }) => ({ ...b, customerId: supplierId })),
    receipts: d.supplierPayments.map(({ supplierId, ...p }) => ({ ...p, customerId: supplierId })),
  }
}

export const paymentLabel = (p: Pick<SupplierPayment, 'number'>) => `Pago ${String(p.number).padStart(6, '0')}`

export function billsConflict(bills: Bill[], b: Pick<Bill, 'supplierId' | 'type' | 'pointOfSale' | 'number'>) {
  return bills.some(
    (x) => isActive(x) && x.supplierId === b.supplierId && x.type === b.type && x.pointOfSale === b.pointOfSale && x.number === b.number,
  )
}

export function supplierLedger(d: Data, supplierId: Id): LedgerRow[] {
  const numbers = new Map(d.supplierPayments.map((p) => [p.id, paymentLabel(p)]))
  return customerLedger(payablesBook(d), supplierId).map((row) =>
    row.source === 'receipt' ? { ...row, concept: 'Pago', reference: numbers.get(row.id)! } : row,
  )
}
