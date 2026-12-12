// Prototype: extraction is simulated. The real version reads the ARCA QR code and the PDF text with pdf.js.
import { addDays, localToday } from '../domain/dates'
import { cuitCheckDigit } from '../domain/format'
import { allocatedByDocument, isDebit } from '../domain/ledger'
import type { Data, DocType, Id } from '../domain/types'
import { COMPANY } from './DocumentPreview'

export interface Extraction {
  issuerCuit: string
  recipientCuit: string
  recipientName: string
  type: DocType
  pointOfSale: number
  number: number
  date: string
  dueDate?: string
  net: number
  vat: number
  otherTaxes: number
  total: number
  currency: 'PES'
  cae: string
  originalInvoiceId?: Id
}

export type Scenario = 'invoice' | 'creditNote' | 'duplicate' | 'unknownCustomer'

const randomInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min))
const roundTo100 = (cents: number) => Math.round(cents / 10000) * 10000

const nextNumber = (d: Data, type: DocType) => Math.max(0, ...d.documents.filter((c) => c.type === type).map((c) => c.number)) + 1

const amounts = (total: number) => {
  const net = Math.round(total / 1.21)
  return { net, vat: total - net, otherTaxes: 0, total }
}

export const scenarioFromFileName = (name: string): Scenario => (/n\.?c|cr[eé]dito/i.test(name) ? 'creditNote' : 'invoice')

export async function readDocument(d: Data, scenario: Scenario, customerId?: Id): Promise<Extraction> {
  await new Promise((r) => setTimeout(r, 1400))
  const today = localToday()
  const candidates = d.customers.filter((c) => c.active && c.taxCondition !== 'Monotributo')
  const customer = d.customers.find((c) => c.id === customerId) ?? candidates[randomInt(0, candidates.length)]
  const cae = String(76000000000000 + randomInt(0, 999999999))
  const base = { issuerCuit: COMPANY.cuit, currency: 'PES' as const, cae }

  if (scenario === 'duplicate') {
    const existing = [...d.documents].reverse().find((c) => c.type === 'FA' && !c.audit.voided)!
    const owner = d.customers.find((c) => c.id === existing.customerId)!
    return { ...base, ...existing, recipientCuit: owner.cuit, recipientName: owner.legalName, cae: existing.cae ?? cae }
  }

  if (scenario === 'creditNote') {
    const applied = allocatedByDocument(d)
    const invoice = d.documents
      .filter(
        (c) =>
          isDebit(c.type) &&
          c.type !== 'OB' &&
          !c.audit.voided &&
          c.total - (applied.get(c.id) ?? 0) > 0 &&
          (!customerId || c.customerId === customerId),
      )
      .sort((a, b) => b.date.localeCompare(a.date))[0]
    const owner = d.customers.find((c) => c.id === (invoice?.customerId ?? customer.id))!
    return {
      ...base,
      recipientCuit: owner.cuit,
      recipientName: owner.legalName,
      type: 'NCA',
      pointOfSale: 3,
      number: nextNumber(d, 'NCA'),
      date: addDays(today, -1),
      ...amounts(roundTo100((invoice?.total ?? 5_000_000_00) * 0.08)),
      originalInvoiceId: invoice?.id,
    }
  }

  if (scenario === 'unknownCustomer') {
    let first10 = ''
    do first10 = `30${randomInt(71000000, 72000000)}`
    while (cuitCheckDigit(first10) === 10)
    return {
      ...base,
      recipientCuit: first10 + cuitCheckDigit(first10),
      recipientName: 'Cereales y Oleaginosas Pampa S.A.',
      type: 'FA',
      pointOfSale: 3,
      number: nextNumber(d, 'FA'),
      date: addDays(today, -1),
      ...amounts(roundTo100(randomInt(900_000_00, 4_200_000_00))),
    }
  }

  const date = addDays(today, -randomInt(0, 3))
  return {
    ...base,
    recipientCuit: customer.cuit,
    recipientName: customer.legalName,
    type: 'FA',
    pointOfSale: 3,
    number: nextNumber(d, 'FA'),
    date,
    dueDate: addDays(date, customer.paymentTermDays),
    ...amounts(roundTo100(randomInt(600_000_00, 4_500_000_00))),
  }
}
