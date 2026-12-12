import { createXlsx, type Sheet } from './xlsx'

export function downloadExcel(fileName: string, headers: string[], rows: Sheet['rows']) {
  const blob = new Blob([createXlsx({ headers, rows })], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${fileName}.xlsx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function printPdf() {
  window.print()
}
