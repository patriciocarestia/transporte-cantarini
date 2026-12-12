import { addDays } from '../domain/dates'
import { cuitCheckDigit } from '../domain/format'
import type { Bill, Data, DocType, Supplier, SupplierPayment } from '../domain/types'
import { rng } from './rng'

export const SUPPLIER_CATEGORIES = [
  'Combustible',
  'Taller y repuestos',
  'Neumáticos',
  'Seguros',
  'Peajes',
  'Fletes de terceros',
  'Servicios',
  'Otros',
]

const SUPPLIERS: {
  name: string
  category: string
  city: string
  term: number
  every: number
  pesos: number
  delay: number
  type?: DocType
}[] = [
  { name: 'Combustibles Ruta 9 S.A.', category: 'Combustible', city: 'Rosario', term: 15, every: 10, pesos: 4_200_000, delay: 0 },
  { name: 'Neumáticos El Trébol S.R.L.', category: 'Neumáticos', city: 'Rosario', term: 30, every: 45, pesos: 3_100_000, delay: 18 },
  {
    name: 'Taller Diesel Pellegrini',
    category: 'Taller y repuestos',
    city: 'Roldán',
    term: 15,
    every: 24,
    pesos: 890_000,
    delay: 35,
    type: 'FC',
  },
  { name: 'Repuestos del Litoral S.A.', category: 'Taller y repuestos', city: 'Santa Fe', term: 30, every: 28, pesos: 1_250_000, delay: 5 },
  { name: 'Aseguradora del Plata S.A.', category: 'Seguros', city: 'Rosario', term: 10, every: 30, pesos: 2_450_000, delay: 0 },
  { name: 'Peajes Integrados S.A.', category: 'Peajes', city: 'San Nicolás', term: 10, every: 30, pesos: 780_000, delay: 0 },
  {
    name: 'Fletes Bertolini',
    category: 'Fletes de terceros',
    city: 'Casilda',
    term: 7,
    every: 20,
    pesos: 1_400_000,
    delay: 12,
    type: 'FC',
  },
]

export function generateSampleSuppliers(today: string): Pick<Data, 'suppliers' | 'bills' | 'supplierPayments'> {
  const r = rng(90412)
  const stamp = (date: string) => `${date}T${String(9 + Math.floor(r() * 8)).padStart(2, '0')}:15:00-03:00`
  const audit = (date: string) => ({ createdBy: ['u1', 'u2', 'u3'][Math.floor(r() * 3)], createdAt: stamp(date) })
  const newCuit = (prefix: string) => {
    let base = ''
    do base = `${prefix}${60000000 + Math.floor(r() * 9999999)}`
    while (cuitCheckDigit(base) === 10)
    return base + cuitCheckDigit(base)
  }

  const suppliers: Supplier[] = SUPPLIERS.map((s, i) => ({
    id: `s${i + 1}`,
    code: `P${String(i + 1).padStart(3, '0')}`,
    legalName: s.name,
    category: s.category,
    cuit: newCuit(s.type === 'FC' ? '20' : '30'),
    address: `Calle ${100 + Math.floor(r() * 900)}`,
    city: s.city,
    province: s.city === 'San Nicolás' ? 'Buenos Aires' : 'Santa Fe',
    phone: `0341 555-${1000 + Math.floor(r() * 8999)}`,
    email: '',
    taxCondition: s.type === 'FC' ? 'Monotributo' : 'Responsable Inscripto',
    paymentTermDays: s.term,
    createdOn: addDays(today, -500 - Math.floor(r() * 400)),
    active: true,
  }))

  const bills: Bill[] = []
  const unnumbered: Omit<SupplierPayment, 'number'>[] = []
  SUPPLIERS.forEach((s, i) => {
    let number = 1000 + Math.floor(r() * 8000)
    const pointOfSale = 1 + Math.floor(r() * 6)
    for (let offset = -120 + Math.floor(r() * s.every); offset < 0; offset += s.every) {
      const date = addDays(today, offset)
      const dueDate = addDays(date, s.term)
      const total = Math.round((s.pesos * (0.8 + r() * 0.4)) / 100) * 10_000
      const net = s.type === 'FC' ? total : Math.round(total / 1.21)
      number += 1 + Math.floor(r() * 30)
      const type = s.type ?? 'FA'
      const bill: Bill = {
        id: `b${bills.length + 1}`,
        supplierId: suppliers[i].id,
        type,
        pointOfSale,
        number,
        date,
        dueDate,
        net,
        vat: total - net,
        otherTaxes: 0,
        total,
        audit: audit(date),
      }
      bills.push(bill)
      const paidOn = addDays(dueDate, s.delay)
      if (paidOn > today) continue
      unnumbered.push({
        id: `sp${bills.length}`,
        supplierId: bill.supplierId,
        date: paidOn,
        lines: [
          {
            id: `spl${bills.length}`,
            kind: 'payment',
            method: r() < 0.75 ? 'transfer' : 'check',
            amount: total,
            account: 'Banco Nación CC 4521/09',
            reference: String(100000000 + Math.floor(r() * 899999999)),
          },
        ],
        allocations: [{ documentId: bill.id, amount: total }],
        audit: audit(paidOn),
      })
    }
  })

  const supplierPayments = unnumbered.sort((a, b) => a.date.localeCompare(b.date)).map((p, i) => ({ ...p, number: 812 + i }))
  return { suppliers, bills, supplierPayments }
}
