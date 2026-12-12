import { Ban, Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../app/context'
import { useData } from '../data/repository'
import { localToday } from '../domain/dates'
import { formatCuit, formatDate, money } from '../domain/format'
import { dashboard, DOC_TYPE_NAME, documentLabel, linesTotal, openItems, PAYMENT_METHOD_NAME } from '../domain/ledger'
import { payablesBook, paymentLabel } from '../domain/payables'
import type { SupplierPayment } from '../domain/types'
import { downloadExcel } from '../ui/export'
import { Badge, Button, Card, cx, EmptyState, OverdueBadge, Tabs } from '../ui/ui'
import { Figure } from './CustomerDetail'

const methods = (p: SupplierPayment) => p.lines.map((l) => (l.kind === 'payment' ? PAYMENT_METHOD_NAME[l.method] : '')).join(' + ')

export function Payables() {
  const d = useData()
  const today = localToday()
  const actions = useActions()
  const [tab, setTab] = useState<'open' | 'payments'>('open')
  const book = useMemo(() => payablesBook(d), [d])
  const items = useMemo(() => openItems(book, today), [book, today])
  const p = useMemo(() => dashboard(book, today), [book, today])
  const supplier = (id: string) => d.suppliers.find((s) => s.id === id)!
  const nextWeek = items.filter((i) => i.daysOverdue <= 0 && i.daysOverdue >= -7).reduce((s, i) => s + i.balance, 0)
  const payments = [...d.supplierPayments].sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number)

  const exportCurrent = () =>
    tab === 'open'
      ? downloadExcel(
          `facturas-a-pagar-${today}`,
          ['Vencimiento', 'Proveedor', 'CUIT', 'Factura', 'Fecha', 'Total', 'Falta pagar', 'Días de atraso'],
          items.map((i) => [
            { date: i.document.dueDate },
            supplier(i.document.customerId).legalName,
            formatCuit(supplier(i.document.customerId).cuit),
            documentLabel(i.document),
            { date: i.document.date },
            i.document.total / 100,
            i.balance / 100,
            { count: Math.max(0, i.daysOverdue) },
          ]),
        )
      : downloadExcel(
          `pagos-${today}`,
          ['Fecha', 'Pago', 'Proveedor', 'CUIT', 'Forma de pago', 'Importe', 'Estado'],
          payments.map((x) => [
            { date: x.date },
            paymentLabel(x),
            supplier(x.supplierId).legalName,
            formatCuit(supplier(x.supplierId).cuit),
            methods(x),
            linesTotal(x.lines) / 100,
            x.audit.voided ? 'Anulado' : '',
          ]),
        )

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em]">Facturas a pagar</h1>
        <p className="text-muted text-sm">Lo que les debemos a los proveedores, primero lo más urgente</p>
      </div>

      <Card>
        <div className="divide-rule grid grid-cols-2 sm:grid-cols-4 sm:divide-x">
          <Figure title="Debemos" value={money(p.totalReceivable)} large />
          <Figure title="Vencido" value={money(p.overdue)} tone={p.overdue > 0 ? 'bad' : undefined} />
          <Figure title="Vence en 7 días" value={money(nextWeek)} />
          <Figure title="Pagado este mes" value={money(p.collectedThisMonth)} />
        </div>
      </Card>

      <Card>
        <div className="border-rule flex items-center justify-between gap-3 border-b pr-3 [&_[role=tablist]]:border-b-0">
          <div className="min-w-0 flex-1">
            <Tabs
              value={tab}
              onChange={setTab}
              options={[
                { id: 'open', label: `A pagar (${items.length})` },
                { id: 'payments', label: 'Pagos hechos' },
              ]}
            />
          </div>
          <Button variant="ghost" icon={<Download size={15} />} onClick={exportCurrent}>
            Excel
          </Button>
        </div>
        {tab === 'open' ? (
          items.length === 0 ? (
            <EmptyState title="No hay nada para pagar">Cuando cargues una factura recibida, aparece acá.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-rule text-muted border-b text-left text-xs">
                    <th className="px-5 py-2.5 font-medium">Vencimiento</th>
                    <th className="px-3 py-2.5 font-medium">Proveedor</th>
                    <th className="px-3 py-2.5 font-medium">Factura</th>
                    <th className="px-3 py-2.5 text-right font-medium">Falta pagar</th>
                    <th className="px-3 py-2.5 font-medium">Estado</th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-rule divide-y">
                  {items.map((i) => (
                    <tr key={i.document.id} className="hover:bg-wash">
                      <td className="num px-5 py-3">{formatDate(i.document.dueDate)}</td>
                      <td className="px-3 py-3">
                        <a href={`#/proveedores/${i.document.customerId}`} className="font-medium hover:underline">
                          {supplier(i.document.customerId).legalName}
                        </a>
                        <div className="text-muted text-xs">{supplier(i.document.customerId).category}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="whitespace-nowrap">{documentLabel(i.document)}</div>
                        <div className="text-muted text-xs">{DOC_TYPE_NAME[i.document.type]}</div>
                      </td>
                      <td className="num px-3 py-3 text-right font-semibold">
                        {money(i.balance)}
                        {i.balance < i.document.total && <div className="text-muted text-xs font-normal">de {money(i.document.total)}</div>}
                      </td>
                      <td className="px-3 py-3">
                        <OverdueBadge days={i.daysOverdue} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => actions.paySupplier({ supplierId: i.document.customerId, billId: i.document.id })}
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
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-rule text-muted border-b text-left text-xs">
                  <th className="px-5 py-2.5 font-medium">Fecha</th>
                  <th className="px-3 py-2.5 font-medium">Proveedor</th>
                  <th className="px-3 py-2.5 font-medium">Forma de pago</th>
                  <th className="px-3 py-2.5 text-right font-medium">Importe</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-rule divide-y">
                {payments.map((x) => {
                  const voided = !!x.audit.voided
                  return (
                    <tr key={x.id} className={cx('group hover:bg-wash', voided && 'text-muted')}>
                      <td className="px-5 py-2.5">
                        <div className="num">{formatDate(x.date)}</div>
                        <div className="text-muted text-xs whitespace-nowrap">{paymentLabel(x)}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <a href={`#/proveedores/${x.supplierId}`} className="hover:underline">
                          {supplier(x.supplierId).legalName}
                        </a>
                        {voided && (
                          <div className="text-xs">
                            <Badge tone="severe">Anulado</Badge> {x.audit.voided!.reason}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone="brand">{methods(x)}</Badge>
                      </td>
                      <td className={cx('num px-3 py-2.5 text-right font-medium', voided && 'line-through')}>
                        {money(linesTotal(x.lines))}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        {!voided && (
                          <button
                            title="Anular"
                            onClick={() => actions.voidRecord('supplierPayment', x.id)}
                            className="text-muted hover:text-bad rounded-md p-1.5 opacity-0 group-hover:opacity-100 hover:bg-red-50 focus:opacity-100"
                          >
                            <Ban size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {payments.length === 0 && <EmptyState title="Todavía no hay pagos" />}
          </div>
        )}
      </Card>
    </div>
  )
}
