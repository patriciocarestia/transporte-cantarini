import { describe, expect, it } from 'vitest'
import { isValidCuit } from '../domain/format'
import { allocatedByDocument, balanceFromMovements, customerSummary, dashboard, findDuplicate } from '../domain/ledger'
import { generateSampleData } from './sampleData'

describe('Sample data', () => {
  const today = '2026-12-10'
  const d = generateSampleData(today)

  it('Balances agree both ways for every customer', () => {
    for (const c of d.customers) expect(customerSummary(d, c.id, today).balance).toBe(balanceFromMovements(d, c.id))
  })

  it('No document receives more than its total', () => {
    const applied = allocatedByDocument(d)
    for (const c of d.documents) expect(applied.get(c.id) ?? 0).toBeLessThanOrEqual(c.total)
  })

  it('No duplicated documents and every CUIT is valid', () => {
    const without = (id: string) => ({ ...d, documents: d.documents.filter((x) => x.id !== id) })
    for (const c of d.documents) expect(findDuplicate(without(c.id), c)).toBeUndefined()
    for (const c of d.customers) expect(isValidCuit(c.cuit)).toBe(true)
  })

  it('There is debt in every aging bucket', () => {
    for (const v of Object.values(dashboard(d, today).byBucket)) expect(v).toBeGreaterThan(0)
  })
})
