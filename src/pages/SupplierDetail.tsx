import { ArrowLeft, Ban, Download, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../app/context'
import { useData } from '../data/repository'
import { localToday } from '../domain/dates'
import { formatCuit, formatDate, money } from '../domain/format'
import { customerSummary, DOC_TYPE_NAME, documentLabel } from '../domain/ledger'
import { payablesBook, supplierLedger } from '../domain/payables'
import { downloadExcel } from '../ui/export'
import { Badge, Button, Card, cx, EmptyState, OverdueBadge, Tabs } from '../ui/ui'
import { Figure } from './CustomerDetail'

export function SupplierDetail({ id }: { id: string }) {
  const d = useData()
  const today = localToday()
  const actions = useActions()
  const [tab, setTab] = useState<'open' | 'ledger'>('open')
  const supplier = d.suppliers.find((x) => x.id === id)
  const s = useMemo(() => customerSummary(payablesBook(d), id, today), [d, id, today])
  const ledger = useMemo(() => supplierLedger(d, id), [d, id])
  if (!supplier)
    return (
      <EmptyState title="No encontramos ese proveedor">
        <a href="#/proveedores" className="text-brand-800 underline">
          Volver a proveedores
        </a>
      </EmptyState>
    )

  return (
    <div className="flex flex-col gap-5">
      <a href="#/proveedores" className="text-muted hover:text-ink flex w-fit items-center gap-1 text-sm">
        <ArrowLeft size={15} /> Proveedores
      </a>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(24px,3vw,30px)] leading-tight font-semibold tracking-[-0.02em]">{supplier.legalName}</h1>
          <p className="text-muted mt-1 text-sm">
            {supplier.category} · CUIT {formatCuit(supplier.cuit)} · {supplier.city ? `${supplier.city}, ` : ''}
            {supplier.province} · Le pagamos a {supplier.paymentTermDays} días
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            icon={<Download size={16} />}
            onClick={() =>
              downloadExcel(
                `cuenta-proveedor-${supplier.code}-${today}`,
                ['Fecha', 'Comprobante', 'Concepto', 'Facturado', 'Pagado', 'Le debemos', 'Estado'],
                ledger.map((r) => [
                  { date: r.date },
                  r.reference,
                  r.detail ? `${r.concept} (${r.detail})` : r.concept,
                  r.debit / 100 || null,
                  r.credit / 100 || null,
                  r.balance / 100,
                  r.voided ? 'Anulado' : '',
                ]),
              )
            }
          >
            Excel
          </Button>
          <Button icon={<Pencil size={15} />} onClick={() => actions.editSupplier(supplier.id)}>
            Editar
          </Button>
        </div>
      </div>

      <Card>
        <div className="divide-rule grid grid-cols-2 sm:grid-cols-4 sm:divide-x">
          <Figure
            title="Le debemos"
            value={money(s.balance)}
            large
            tone={s.balance < 0 ? 'ok' : undefined}
            note={s.balance < 0 ? 'A favor nuestro' : undefined}
          />
          <Figure
            title="Vencido"
            value={money(s.overdue)}
            tone={s.overdue > 0 ? 'bad' : undefined}
            note={s.maxDaysOverdue > 0 ? `La más vieja: ${s.maxDaysOverdue} días` : undefined}
          />
          <Figure title="A vencer" value={money(s.current)} />
          <Figure
            title="Pagos a cuenta"
            value={money(s.unappliedCredit)}
            note={s.unappliedCredit > 0 ? 'Ya descontado de lo que debemos' : undefined}
          />
        </div>
      </Card>

      <Card>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { id: 'open', label: `Facturas a pagar (${s.openItems.length})` },
            { id: 'ledger', label: 'Movimientos' },
          ]}
        />
        {tab === 'open' &&
          (s.openItems.length === 0 ? (
            <EmptyState title="No le debemos nada">Todas las facturas de este proveedor están pagadas.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-rule text-muted border-b text-left text-xs">
                    <th className="px-5 py-2.5 font-medium">Factura</th>
                    <th className="px-3 py-2.5 font-medium">Fecha</th>
                    <th className="px-3 py-2.5 font-medium">Vencimiento</th>
                    <th className="px-3 py-2.5 text-right font-medium">Total</th>
                    <th className="px-3 py-2.5 text-right font-medium">Falta pagar</th>
                    <th className="px-3 py-2.5 font-medium">Estado</th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-rule divide-y">
                  {s.openItems.map((i) => (
                    <tr key={i.document.id} className="hover:bg-wash">
                      <td className="px-5 py-3">
                        <div className="font-medium whitespace-nowrap">{documentLabel(i.document)}</div>
                        <div className="text-muted text-xs">{DOC_TYPE_NAME[i.document.type]}</div>
                      </td>
                      <td className="num px-3 py-3">{formatDate(i.document.date)}</td>
                      <td className="num px-3 py-3">{formatDate(i.document.dueDate)}</td>
                      <td className="num text-muted px-3 py-3 text-right">{money(i.document.total)}</td>
                      <td className="num px-3 py-3 text-right font-semibold">{money(i.balance)}</td>
                      <td className="px-3 py-3">
                        <OverdueBadge days={i.daysOverdue} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => actions.paySupplier({ supplierId: id, billId: i.document.id })}
                          className="text-brand-800 font-medium hover:underline"
                        >
                          Pagar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        {tab === 'ledger' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-rule text-muted border-b text-left text-xs">
                  <th className="px-5 py-2.5 font-medium">Fecha</th>
                  <th className="px-3 py-2.5 font-medium">Comprobante</th>
                  <th className="px-3 py-2.5 font-medium">Concepto</th>
                  <th className="px-3 py-2.5 text-right font-medium">Facturado</th>
                  <th className="px-3 py-2.5 text-right font-medium">Pagado</th>
                  <th className="px-3 py-2.5 text-right font-medium">Le debemos</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-rule divide-y">
                {ledger.map((r) => (
                  <tr key={r.id} className={cx('group hover:bg-wash', r.voided && 'text-muted')}>
                    <td className="num px-5 py-2.5">{formatDate(r.date)}</td>
                    <td className={cx('px-3 py-2.5 font-medium whitespace-nowrap', r.voided && 'line-through')}>{r.reference}</td>
                    <td className="px-3 py-2.5">
                      <div className={cx(r.voided && 'line-through')}>{r.concept}</div>
                      {r.detail && <div className="text-muted text-xs">{r.detail}</div>}
                      {r.voided && (
                        <div className="mt-0.5 text-xs">
                          <Badge tone="severe">Anulado</Badge> {r.voidReason}
                        </div>
                      )}
                    </td>
                    <td className={cx('num px-3 py-2.5 text-right', r.voided && 'line-through')}>{r.debit ? money(r.debit) : ''}</td>
                    <td className={cx('num px-3 py-2.5 text-right', r.voided && 'line-through')}>{r.credit ? money(r.credit) : ''}</td>
                    <td className="num px-3 py-2.5 text-right font-medium">{money(r.balance)}</td>
                    <td className="px-5 py-2.5 text-right">
                      {!r.voided && (
                        <button
                          title="Anular"
                          onClick={() => actions.voidRecord(r.source === 'receipt' ? 'supplierPayment' : 'bill', r.id)}
                          className="text-muted hover:text-bad rounded-md p-1.5 opacity-0 group-hover:opacity-100 hover:bg-red-50 focus:opacity-100"
                        >
                          <Ban size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {ledger.length === 0 && <EmptyState title="Todavía no hay movimientos" />}
          </div>
        )}
      </Card>
    </div>
  )
}
