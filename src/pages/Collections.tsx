import { Ban, Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../app/context'
import { useData } from '../data/repository'
import { addDays, localToday, startOfMonth } from '../domain/dates'
import { formatCuit, formatDate, money } from '../domain/format'
import { cashTotal, isActive, PAYMENT_METHOD_NAME, receiptLabel, WITHHOLDING_NAME, withholdingsTotal } from '../domain/ledger'
import type { WithholdingType } from '../domain/types'
import { downloadExcel } from '../ui/export'
import { Badge, Button, Card, cx, Select, Tabs } from '../ui/ui'

type Period = 'month' | 'previous' | 'last90' | 'all'

export function Collections() {
  const d = useData()
  const today = localToday()
  const actions = useActions()
  const [tab, setTab] = useState<'receipts' | 'withholdings'>('receipts')
  const [period, setPeriod] = useState<Period>('month')
  const [from, to] = useMemo((): [string, string] => {
    const monthStart = startOfMonth(today)
    if (period === 'month') return [monthStart, today]
    if (period === 'previous') return [startOfMonth(addDays(monthStart, -1)), addDays(monthStart, -1)]
    if (period === 'last90') return [addDays(today, -90), today]
    return ['0000-00-00', '9999-12-31']
  }, [period, today])

  const receipts = d.receipts
    .filter((r) => r.date >= from && r.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number)
  const active = receipts.filter(isActive)
  const customer = (id: string) => d.customers.find((c) => c.id === id)!
  const userName = (id: string) => d.users.find((u) => u.id === id)?.name ?? '—'
  const withholdings = active.flatMap((r) => r.lines.flatMap((l) => (l.kind === 'withholding' ? [{ r, l }] : [])))
  const cash = active.reduce((s, r) => s + cashTotal(r.lines), 0)
  const withheld = active.reduce((s, r) => s + withholdingsTotal(r.lines), 0)
  const byType = new Map<WithholdingType, number>()
  withholdings.forEach(({ l }) => byType.set(l.withholding, (byType.get(l.withholding) ?? 0) + l.amount))

  const exportCurrent = () =>
    tab === 'receipts'
      ? downloadExcel(
          `cobros-${from}-${to}`,
          ['Fecha', 'Recibo', 'Cliente', 'CUIT', 'Dinero', 'Retenciones', 'Total', 'Estado'],
          receipts.map((r) => [
            { date: r.date },
            receiptLabel(r),
            customer(r.customerId).legalName,
            formatCuit(customer(r.customerId).cuit),
            cashTotal(r.lines) / 100,
            withholdingsTotal(r.lines) / 100,
            (cashTotal(r.lines) + withholdingsTotal(r.lines)) / 100,
            r.audit.voided ? 'Anulado' : '',
          ]),
        )
      : downloadExcel(
          `retenciones-${from}-${to}`,
          ['Fecha', 'Cliente (agente)', 'CUIT agente', 'Tipo', 'Régimen', 'Jurisdicción', 'Certificado', 'Importe'],
          withholdings.map(({ r, l }) => [
            { date: r.date },
            customer(r.customerId).legalName,
            formatCuit(customer(r.customerId).cuit),
            WITHHOLDING_NAME[l.withholding],
            l.regime ?? '',
            l.jurisdiction ?? '',
            l.certificate ?? '',
            l.amount / 100,
          ]),
        )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em]">Cobranzas</h1>
          <p className="text-muted text-sm">Cobros recibidos y retenciones sufridas</p>
        </div>
        <div className="flex gap-2">
          <Select id="collections-period" value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="w-auto!">
            <option value="month">Este mes</option>
            <option value="previous">Mes anterior</option>
            <option value="last90">Últimos 90 días</option>
            <option value="all">Todo</option>
          </Select>
        </div>
      </div>

      <Card>
        <div className="divide-rule grid grid-cols-1 sm:grid-cols-3 sm:divide-x">
          <div className="px-5 py-4">
            <div className="text-muted text-xs">Dinero recibido</div>
            <div className="num mt-1 text-2xl font-semibold tracking-[-0.02em]">{money(cash)}</div>
            <div className="text-muted text-xs">{active.length} cobros</div>
          </div>
          <div className="px-5 py-4">
            <div className="text-muted text-xs">Retenciones sufridas</div>
            <div className="num mt-1 text-lg font-semibold">{money(withheld)}</div>
            <div className="text-muted text-xs">{withholdings.length} certificados</div>
          </div>
          <div className="px-5 py-4">
            <div className="text-muted text-xs">Por tipo de retención</div>
            <div className="mt-1 flex flex-col gap-0.5 text-sm">
              {byType.size === 0 && <span className="text-muted">—</span>}
              {[...byType].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <span>{WITHHOLDING_NAME[k]}</span>
                  <span className="num">{money(v)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <div className="border-rule flex items-center justify-between gap-3 border-b pr-3 [&_[role=tablist]]:border-b-0">
          <div className="min-w-0 flex-1">
            <Tabs
              value={tab}
              onChange={setTab}
              options={[
                { id: 'receipts', label: 'Cobros' },
                { id: 'withholdings', label: 'Retenciones' },
              ]}
            />
          </div>
          <Button variant="ghost" icon={<Download size={15} />} onClick={exportCurrent}>
            Excel
          </Button>
        </div>

        {tab === 'receipts' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-rule text-muted border-b text-left text-xs">
                  <th className="px-5 py-2.5 font-medium">Fecha</th>
                  <th className="px-3 py-2.5 font-medium">Cliente</th>
                  <th className="px-3 py-2.5 font-medium">Forma de pago</th>
                  <th className="px-3 py-2.5 text-right font-medium">Dinero</th>
                  <th className="px-3 py-2.5 text-right font-medium">Retenciones</th>
                  <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Cargó</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-rule divide-y">
                {receipts.map((r) => {
                  const voided = !!r.audit.voided
                  return (
                    <tr key={r.id} className={cx('group hover:bg-wash', voided && 'text-muted')}>
                      <td className="px-5 py-2.5">
                        <div className="num">{formatDate(r.date)}</div>
                        <div className={cx('text-muted text-xs', voided && 'line-through')}>{receiptLabel(r)}</div>
                      </td>
                      <td className="max-w-64 px-3 py-2.5">
                        <a href={`#/clientes/${r.customerId}`} className="block truncate hover:underline">
                          {customer(r.customerId).legalName}
                        </a>
                        {voided && (
                          <div className="text-xs">
                            <Badge tone="severe">Anulado</Badge> {r.audit.voided!.reason}
                          </div>
                        )}
                        {!voided && r.allocations.length === 0 && <div className="text-muted text-xs">A cuenta, sin aplicar</div>}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {r.lines.map((l) => (
                            <Badge key={l.id} tone={l.kind === 'payment' ? 'brand' : 'neutral'}>
                              {l.kind === 'payment' ? PAYMENT_METHOD_NAME[l.method] : WITHHOLDING_NAME[l.withholding]}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className={cx('num px-3 py-2.5 text-right font-medium', voided && 'line-through')}>
                        {money(cashTotal(r.lines))}
                      </td>
                      <td className={cx('num px-3 py-2.5 text-right', voided && 'line-through')}>
                        {withholdingsTotal(r.lines) ? money(withholdingsTotal(r.lines)) : '—'}
                      </td>
                      <td className="text-muted hidden px-3 py-2.5 lg:table-cell">{userName(r.audit.createdBy)}</td>
                      <td className="px-5 py-2.5 text-right">
                        {!voided && (
                          <button
                            title="Anular"
                            onClick={() => actions.voidRecord('receipt', r.id)}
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
            {receipts.length === 0 && <p className="text-muted px-5 py-10 text-center text-sm">No hay cobros en este período.</p>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-rule text-muted border-b text-left text-xs">
                  <th className="px-5 py-2.5 font-medium">Fecha</th>
                  <th className="px-3 py-2.5 font-medium">Agente de retención</th>
                  <th className="px-3 py-2.5 font-medium">Tipo</th>
                  <th className="px-3 py-2.5 font-medium">Certificado</th>
                  <th className="px-5 py-2.5 text-right font-medium">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-rule divide-y">
                {withholdings.map(({ r, l }) => (
                  <tr key={l.id} className="hover:bg-wash">
                    <td className="num px-5 py-2.5">{formatDate(r.date)}</td>
                    <td className="px-3 py-2.5">
                      <a href={`#/clientes/${r.customerId}`} className="hover:underline">
                        {customer(r.customerId).legalName}
                      </a>
                      <div className="text-muted text-xs">CUIT {formatCuit(customer(r.customerId).cuit)}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      {WITHHOLDING_NAME[l.withholding]}
                      <div className="text-muted text-xs">{l.regime ?? l.jurisdiction}</div>
                    </td>
                    <td className="num px-3 py-2.5">{l.certificate ?? '—'}</td>
                    <td className="num px-5 py-2.5 text-right font-medium">{money(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {withholdings.length === 0 && <p className="text-muted px-5 py-10 text-center text-sm">No hay retenciones en este período.</p>}
          </div>
        )}
      </Card>
    </div>
  )
}
