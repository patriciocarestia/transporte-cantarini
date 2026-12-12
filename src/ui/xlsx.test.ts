import { expect, it } from 'vitest'
import { createXlsx } from './xlsx'

it('writes typed cells and escapes text', () => {
  const file = new TextDecoder().decode(
    createXlsx({
      headers: ['Cliente', 'Fecha', 'Total', 'Días'],
      rows: [['Gómez & Hnos. <SA>', { date: '2026-12-12' }, -1234.5, { count: 130 }]],
    }),
  )
  expect(file).toContain('Gómez &amp; Hnos. &lt;SA&gt;')
  expect(file).toContain('<c r="B2" s="3"><v>46368</v></c>')
  expect(file).toContain('<c r="C2" s="2"><v>-1234.5</v></c>')
  expect(file).toContain('<c r="D2" s="4"><v>130</v></c>')
})
