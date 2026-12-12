import { Download, Printer } from 'lucide-react'
import { useMemo } from 'react'
import { useData } from '../data/repository'
import { localToday } from '../domain/dates'
import { formatDate, moneyWhole } from '../domain/format'
import { BUCKETS, dashboard } from '../domain/ledger'
import { downloadExcel, printPdf } from '../ui/export'
import { BUCKET_COLOR, Button, Card, cx } from '../ui/ui'

export function Aging() {
  const d = useData()
  const today = localToday()
  const p = useMemo(() => dashboard(d, today), [d, today])
  const rows = p.ranking.filter((r) => r.summary.openItems.length > 0)
  const gross = p.overdue + p.current
  const max = Math.max(1, ...BUCKETS.map((b) => p.byBucket[b.id]))

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em]">Antigüedad de deuda</h1>
          <p className="text-muted text-sm">Facturas pendientes al {formatDate(today)}, según los días que pasaron desde su vencimiento</p>
        </div>
        <div className="no-print flex gap-2">
          <Button
            icon={<Download size={16} />}
            onClick={() =>
              downloadExcel(
                `antiguedad-deuda-${today}`,
                ['Cliente', ...BUCKETS.map((b) => b.label), 'Total'],
                [
                  ...rows.map(({ customer, summary }) => [
                    customer.legalName,
                    ...BUCKETS.map((b) => summary.byBucket[b.id] / 100),
                    (summary.overdue + summary.current) / 100,
                  ]),
                  ['TOTAL', ...BUCKETS.map((b) => p.byBucket[b.id] / 100), gross / 100],
                ],
              )
            }
          >
            Excel
          </Button>
          <Button icon={<Printer size={16} />} onClick={printPdf}>
            PDF
          </Button>
        </div>
      </div>

      <Card className="p-5">
        <div className="flex flex-col gap-3">
          {BUCKETS.map((b) => (
            <div
              key={b.id}
              className="grid grid-cols-[7.5rem_minmax(0,1fr)_7rem] items-center gap-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_9rem]"
            >
              <span className="text-muted">{b.label}</span>
              <div className="bg-wash h-5 rounded-md">
                <div className={cx('h-full rounded-md', BUCKET_COLOR[b.id])} style={{ width: `${(p.byBucket[b.id] / max) * 100}%` }} />
              </div>
              <span className="num text-right font-semibold">{moneyWhole(p.byBucket[b.id])}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-rule text-muted border-b text-left text-xs">
                <th className="px-5 py-2.5 font-medium">Cliente</th>
                {BUCKETS.map((b) => (
                  <th key={b.id} className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={cx('size-2 rounded-full', BUCKET_COLOR[b.id])} />
                      {b.label}
                    </span>
                  </th>
                ))}
                <th className="px-5 py-2.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-rule divide-y">
              {rows.map(({ customer, summary }) => (
                <tr key={customer.id} className="hover:bg-wash">
                  <td className="max-w-64 px-5 py-2.5">
                    <a href={`#/clientes/${customer.id}`} className="block truncate font-medium hover:underline">
                      {customer.legalName}
                    </a>
                  </td>
                  {BUCKETS.map((b) => {
                    const v = summary.byBucket[b.id]
                    return (
                      <td
                        key={b.id}
                        className={cx(
                          'num px-3 py-2.5 text-right',
                          !v && 'text-slate-300',
                          v > 0 && b.id === 'd90' && 'text-late-4 font-semibold',
                          v > 0 && b.id === 'd61_90' && 'text-late-3',
                        )}
                      >
                        {v ? moneyWhole(v) : '—'}
                      </td>
                    )
                  })}
                  <td className="num px-5 py-2.5 text-right font-semibold">{moneyWhole(summary.overdue + summary.current)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-ink/80 border-t-2 font-semibold">
                <td className="px-5 py-3">Total</td>
                {BUCKETS.map((b) => (
                  <td key={b.id} className="num px-3 py-3 text-right">
                    {moneyWhole(p.byBucket[b.id])}
                  </td>
                ))}
                <td className="num px-5 py-3 text-right">{moneyWhole(gross)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {p.unappliedCredit > 0 && (
          <p className="border-rule text-muted border-t px-5 py-3 text-xs">
            Además hay {moneyWhole(p.unappliedCredit)} cobrados a cuenta sin aplicar a facturas. El total a cobrar neto es{' '}
            {moneyWhole(p.totalReceivable)}.
          </p>
        )}
      </Card>
    </div>
  )
}
