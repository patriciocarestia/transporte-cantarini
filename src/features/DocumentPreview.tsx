import { addDays } from '../domain/dates'
import { cuitCheckDigit, formatCuit, formatDate, money } from '../domain/format'
import { DOC_TYPE_NAME, isCredit } from '../domain/ledger'
import type { Customer, Document } from '../domain/types'

const companyCuitBase = '3071665432'
export const COMPANY = {
  legalName: 'Transporte Cantarini S.R.L.',
  cuit: companyCuitBase + cuitCheckDigit(companyCuitBase),
  address: 'Ruta 33 km 742, Rufino, Santa Fe',
}

type PreviewData = Pick<Document, 'type' | 'pointOfSale' | 'number' | 'date' | 'dueDate' | 'net' | 'vat' | 'otherTaxes' | 'total' | 'cae'>

export function DocumentPreview({
  doc,
  customer,
  recipient,
}: {
  doc: PreviewData
  customer?: Customer
  recipient?: { legalName: string; cuit: string }
}) {
  const letter = doc.type.endsWith('B') ? 'B' : 'A'
  const credit = isCredit(doc.type)
  const title = credit ? 'NOTA DE CRÉDITO' : doc.type.startsWith('ND') ? 'NOTA DE DÉBITO' : 'FACTURA'
  const code = letter === 'A' ? (credit ? '03' : '01') : credit ? '08' : '06'
  const to = customer ?? recipient
  return (
    <div className="border-rule text-ink aspect-[1/1.35] w-full overflow-hidden rounded-lg border bg-white p-[5%] text-[10px] leading-snug shadow-sm">
      <div className="text-muted text-center text-[9px] font-semibold">ORIGINAL</div>
      <div className="border-ink/70 mt-1 grid grid-cols-[1fr_auto_1fr] border">
        <div className="p-2">
          <div className="text-[13px] font-bold">{COMPANY.legalName}</div>
          <div className="text-muted mt-1">{COMPANY.address}</div>
          <div className="text-muted">IVA Responsable Inscripto</div>
        </div>
        <div className="border-ink/70 flex flex-col items-center border-x px-2 pt-1">
          <div className="border-ink/70 grid size-8 place-items-center border text-[18px] font-bold">{letter}</div>
          <div className="text-muted text-[7px]">COD. {code}</div>
        </div>
        <div className="p-2">
          <div className="text-[12px] font-bold">{title}</div>
          <div>
            Punto de venta: <b>{String(doc.pointOfSale).padStart(5, '0')}</b> Comp. Nro: <b>{String(doc.number).padStart(8, '0')}</b>
          </div>
          <div>
            Fecha de emisión: <b>{formatDate(doc.date)}</b>
          </div>
          <div>CUIT: {formatCuit(COMPANY.cuit)}</div>
        </div>
      </div>
      <div className="border-ink/70 mt-2 border p-2">
        <div>
          Fecha de vto. para el pago: <b>{formatDate(doc.dueDate)}</b>
        </div>
        <div className="mt-1">
          CUIT: <b>{to ? formatCuit(to.cuit) : '—'}</b> · Apellido y nombre / Razón social: <b>{to?.legalName ?? '—'}</b>
        </div>
        <div>Condición frente al IVA: {customer?.taxCondition ?? 'IVA Responsable Inscripto'} · Condición de venta: Cuenta corriente</div>
      </div>
      <table className="border-ink/70 mt-2 w-full border">
        <thead className="bg-wash">
          <tr className="text-left">
            <th className="p-1.5 font-semibold">Producto / Servicio</th>
            <th className="p-1.5 text-right font-semibold">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="p-1.5">{credit ? 'Bonificación s/ servicio de transporte' : 'Servicio de transporte de carga'}</td>
            <td className="num p-1.5 text-right">{money(doc.net)}</td>
          </tr>
        </tbody>
      </table>
      <div className="border-ink/70 mt-[18%] ml-auto w-3/5 border p-2">
        <Line k="Importe neto gravado" v={money(doc.net)} />
        <Line k="IVA 21%" v={money(doc.vat)} />
        <Line k="Otros tributos" v={money(doc.otherTaxes)} />
        <div className="border-ink/40 mt-1 border-t pt-1 text-[11px] font-bold">
          <Line k="Importe total" v={money(doc.total)} />
        </div>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <FakeQr seed={doc.number} />
        <div className="text-right">
          <div className="text-muted text-[9px]">{DOC_TYPE_NAME[doc.type]} · Comprobante autorizado</div>
          <div>
            CAE N°: <b>{doc.cae ?? '—'}</b>
          </div>
          <div>Fecha de vto. de CAE: {formatDate(addDays(doc.date, 10))}</div>
        </div>
      </div>
    </div>
  )
}

function FakeQr({ seed }: { seed: number }) {
  const cells = []
  for (let y = 0; y < 21; y++)
    for (let x = 0; x < 21; x++) {
      const inFinder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
      const fx = x % 14
      const fy = y % 14
      const on = inFinder
        ? fx === 0 || fy === 0 || fx === 6 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4)
        : (x * 7 + y * 13 + x * y + seed) % 5 < 2
      if (on) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />)
    }
  return (
    <svg viewBox="0 0 21 21" className="size-[18%] min-w-10" shapeRendering="crispEdges" aria-label="Código QR">
      {cells}
    </svg>
  )
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span>{k}:</span>
      <span className="num">{v}</span>
    </div>
  )
}
