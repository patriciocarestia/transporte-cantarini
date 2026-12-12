import { FileText, Wallet } from 'lucide-react'
import { useMemo } from 'react'
import { useData } from '../data/repository'
import { daysBetween, localToday } from '../domain/dates'
import { formatDate, formatDateShort, money, moneyShort, moneyWhole, timeAgo } from '../domain/format'
import { BUCKETS, dashboard, documentLabel, linesTotal, openItems, receiptLabel } from '../domain/ledger'
import { Badge, BUCKET_COLOR, BucketBar, Card, cx, SectionTitle } from '../ui/ui'

export function Dashboard() {
  const d = useData()
  const today = localToday()
  const p = useMemo(() => dashboard(d, today), [d, today])
  const gross = p.overdue + p.current
  const overduePct = gross > 0 ? Math.round((p.overdue / gross) * 100) : 0
  const maxDebt = Math.max(1, ...p.ranking.map((r) => r.summary.balance))

  const dueSoon = useMemo(() => openItems(d, today).filter((x) => x.daysOverdue <= 0 && x.daysOverdue >= -7), [d, today])

  const activity = useMemo(() => {
    const userName = (id: string) => d.users.find((u) => u.id === id)?.name ?? '—'
    const customerName = (id: string) => d.customers.find((c) => c.id === id)?.legalName ?? ''
    const events = [
      ...d.documents
        .filter((c) => c.type !== 'OB')
        .map((c) => ({
          at: c.audit.createdAt,
          who: userName(c.audit.createdBy),
          what: `cargó ${documentLabel(c)}`,
          isDoc: true,
          customer: customerName(c.customerId),
          customerId: c.customerId,
          amount: c.total,
          voided: !!c.audit.voided,
        })),
      ...d.receipts.map((r) => ({
        at: r.audit.createdAt,
        who: userName(r.audit.createdBy),
        what: `registró ${receiptLabel(r).toLowerCase()}`,
        isDoc: false,
        customer: customerName(r.customerId),
        customerId: r.customerId,
        amount: linesTotal(r.lines),
        voided: !!r.audit.voided,
      })),
    ]
    return events.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 7)
  }, [d])

  return (
    <div className="flex flex-col gap-6">
      <Card className="overflow-hidden">
        <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:p-8">
          <div>
            <p className="text-muted text-sm">Total a cobrar hoy, {formatDate(today)}</p>
            <p className="num mt-2 text-[clamp(36px,4.6vw,50px)] leading-[1.05] font-semibold tracking-[-0.035em]">
              {moneyWhole(p.totalReceivable)}
            </p>
            <p className="mt-3 text-[15px]">
              <span className="text-bad font-semibold">{moneyWhole(p.overdue)} vencido</span>
              <span className="text-muted"> · {overduePct}% del total</span>
            </p>
            {p.unappliedCredit > 0 && (
              <p className="text-muted mt-1 text-sm">Ya descontados {moneyWhole(p.unappliedCredit)} de cobros a cuenta sin aplicar.</p>
            )}
          </div>
          <div className="flex flex-col justify-end">
            <div className="mb-3 flex items-baseline justify-between">
              <p className="text-sm font-medium">Antigüedad de la deuda</p>
              <a href="#/antiguedad" className="text-brand-800 text-sm hover:underline">
                Ver detalle
              </a>
            </div>
            <BucketBar values={p.byBucket} height="h-3" />
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-5">
              {BUCKETS.map((b) => (
                <div key={b.id}>
                  <div className="text-muted flex items-center gap-1.5 text-xs">
                    <span className={cx('size-2 rounded-full', BUCKET_COLOR[b.id])} />
                    {b.label}
                  </div>
                  <div className="num mt-0.5 text-[15px] font-semibold">{moneyShort(p.byBucket[b.id])}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="border-rule grid grid-cols-2 border-t sm:grid-cols-4">
          <Stat
            title="Cobrado este mes"
            value={moneyShort(p.collectedThisMonth)}
            note={p.withheldThisMonth ? `+ ${moneyShort(p.withheldThisMonth)} en retenciones` : undefined}
          />
          <Stat title="Facturas pendientes" value={String(p.openInvoices)} />
          <Stat title="Clientes con deuda" value={`${p.customersWithDebt} de ${p.activeCustomers}`} />
          <Stat
            title="Vencen esta semana"
            value={moneyShort(dueSoon.reduce((s, x) => s + x.balance, 0))}
            note={`${dueSoon.length} facturas`}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card>
          <SectionTitle
            action={
              <a href="#/clientes" className="text-brand-800 text-sm hover:underline">
                Todos los clientes
              </a>
            }
          >
            Quién debe más
          </SectionTitle>
          <ul className="pb-3">
            {p.ranking
              .filter((r) => r.summary.balance > 0)
              .slice(0, 7)
              .map(({ customer, summary }) => (
                <li key={customer.id}>
                  <a
                    href={`#/clientes/${customer.id}`}
                    className="hover:bg-wash grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-6 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{customer.legalName}</div>
                      <div className="text-muted text-xs">
                        {summary.openItems.length} {summary.openItems.length === 1 ? 'factura' : 'facturas'}
                        {summary.overdue > 0 && <span className="text-bad"> · {moneyShort(summary.overdue)} vencido</span>}
                      </div>
                    </div>
                    <div className="num text-right text-sm font-semibold">{moneyWhole(summary.balance)}</div>
                    <div className="col-span-2" style={{ width: `${Math.max(4, (summary.balance / maxDebt) * 100)}%` }}>
                      <DebtBar current={summary.current} overdue={summary.overdue} />
                    </div>
                  </a>
                </li>
              ))}
          </ul>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <SectionTitle>Vencen en los próximos 7 días</SectionTitle>
            {dueSoon.length === 0 ? (
              <p className="text-muted px-6 py-6 text-sm">No vence nada esta semana.</p>
            ) : (
              <ul className="pb-3">
                {dueSoon.slice(0, 5).map((x) => (
                  <li key={x.document.id} className="flex items-center gap-3 px-6 py-2.5">
                    <div className="text-muted num w-10 text-xs">
                      {daysBetween(today, x.document.dueDate) === 0 ? 'Hoy' : formatDateShort(x.document.dueDate)}
                    </div>
                    <a href={`#/clientes/${x.document.customerId}`} className="min-w-0 flex-1 truncate text-sm hover:underline">
                      {d.customers.find((c) => c.id === x.document.customerId)?.legalName}
                    </a>
                    <span className="num text-sm font-medium">{moneyWhole(x.balance)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionTitle>Últimos movimientos</SectionTitle>
            <ul className="pb-3">
              {activity.map((a, i) => (
                <li key={i} className="flex items-start gap-3 px-6 py-2.5">
                  <div
                    className={cx(
                      'mt-0.5 grid size-7 shrink-0 place-items-center rounded-full',
                      a.isDoc ? 'bg-wash text-muted' : 'bg-brand-50 text-brand-800',
                    )}
                  >
                    {a.isDoc ? <FileText size={14} /> : <Wallet size={14} />}
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <div className={cx('truncate', a.voided && 'line-through opacity-60')}>
                      <b className="font-medium">{a.who}</b> {a.what}
                    </div>
                    <a href={`#/clientes/${a.customerId}`} className="text-muted block truncate text-xs hover:underline">
                      {a.customer}
                    </a>
                  </div>
                  <div className="text-right">
                    <div className="num text-sm">{money(a.amount)}</div>
                    <div className="text-muted text-xs">{a.voided ? <Badge tone="severe">Anulado</Badge> : timeAgo(a.at)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <p className="text-muted text-xs">Prototipo con clientes e importes inventados.</p>
    </div>
  )
}

function DebtBar({ current, overdue }: { current: number; overdue: number }) {
  return (
    <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full">
      {overdue > 0 && <div className="bg-late-3" style={{ flexGrow: overdue }} />}
      {current > 0 && <div className="bg-brand-700" style={{ flexGrow: current }} />}
    </div>
  )
}

function Stat({ title, value, note }: { title: string; value: string; note?: string }) {
  return (
    <div className="border-rule px-6 py-5 not-last:border-r max-sm:nth-[-n+2]:border-b max-sm:nth-[2]:border-r-0 lg:px-8">
      <div className="text-muted text-xs">{title}</div>
      <div className="num mt-1 text-xl font-semibold">{value}</div>
      {note && <div className="text-muted text-xs">{note}</div>}
    </div>
  )
}
