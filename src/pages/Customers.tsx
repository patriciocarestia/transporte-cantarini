import { Download, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { navigate, useActions } from '../app/context'
import { useData } from '../data/repository'
import { localToday } from '../domain/dates'
import { formatCuit, money } from '../domain/format'
import { customerSummary, type Summary } from '../domain/ledger'
import type { Customer } from '../domain/types'
import { downloadExcel } from '../ui/export'
import { Badge, BucketBar, Button, Card, cx, Input, OverdueBadge } from '../ui/ui'

type Filter = 'all' | 'withBalance' | 'overdue' | 'inactive'

const FILTERS: [Filter, string][] = [
  ['withBalance', 'Con saldo'],
  ['overdue', 'Con vencidos'],
  ['all', 'Todos'],
  ['inactive', 'Inactivos'],
]

const matches = (f: Filter, c: Customer, s: Summary) =>
  f === 'withBalance' ? s.balance > 0 && c.active : f === 'overdue' ? s.overdue > 0 : f === 'inactive' ? !c.active : true

export function Customers() {
  const d = useData()
  const today = localToday()
  const actions = useActions()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('withBalance')
  const rows = useMemo(
    () => d.customers.map((c) => ({ c, s: customerSummary(d, c.id, today) })).sort((a, b) => b.s.balance - a.s.balance),
    [d, today],
  )

  const q = query.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  const visible = rows.filter(
    ({ c, s }) => (!q || c.legalName.toLowerCase().includes(q) || (digits && c.cuit.includes(digits))) && matches(filter, c, s),
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em]">Clientes</h1>
          <p className="text-muted text-sm">Ordenados por saldo pendiente</p>
        </div>
        <div className="flex gap-2">
          <Button
            icon={<Download size={16} />}
            onClick={() =>
              downloadExcel(
                `clientes-saldos-${today}`,
                ['Código', 'Razón social', 'CUIT', 'Saldo', 'Vencido', 'No vencido', 'Cobros sin aplicar', 'Días de atraso'],
                visible.map(({ c, s }) => [
                  c.code,
                  c.legalName,
                  formatCuit(c.cuit),
                  s.balance / 100,
                  s.overdue / 100,
                  s.current / 100,
                  s.unappliedCredit / 100,
                  { count: s.maxDaysOverdue },
                ]),
              )
            }
          >
            Excel
          </Button>
          <Button icon={<Plus size={16} />} onClick={actions.newCustomer}>
            Nuevo cliente
          </Button>
        </div>
      </div>

      <Card>
        <div className="border-rule flex flex-wrap items-center gap-3 border-b p-3">
          <div className="relative min-w-52 flex-1">
            <Search size={16} className="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <Input
              id="customers-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nombre o CUIT"
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {FILTERS.map(([f, label]) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cx(
                  'min-h-9 rounded-lg px-3 text-sm',
                  filter === f ? 'bg-brand-50 text-brand-800 font-medium' : 'text-muted hover:bg-wash',
                )}
              >
                {label} <span className="opacity-70">{rows.filter(({ c, s }) => matches(f, c, s)).length}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-rule text-muted border-b text-left text-xs">
                <th className="px-5 py-2.5 font-medium">Cliente</th>
                <th className="px-3 py-2.5 text-right font-medium">Saldo</th>
                <th className="px-3 py-2.5 text-right font-medium">Vencido</th>
                <th className="hidden px-3 py-2.5 font-medium md:table-cell">Composición</th>
                <th className="px-5 py-2.5 font-medium">Atraso</th>
              </tr>
            </thead>
            <tbody className="divide-rule divide-y">
              {visible.map(({ c, s }) => (
                <tr key={c.id} className="hover:bg-wash cursor-pointer" onClick={() => navigate(`clientes/${c.id}`)}>
                  <td className="px-5 py-3">
                    <a href={`#/clientes/${c.id}`} className="font-medium hover:underline">
                      {c.legalName}
                    </a>
                    <div className="text-muted text-xs">
                      CUIT {formatCuit(c.cuit)} · {c.city} {!c.active && <Badge>Inactivo</Badge>}
                    </div>
                  </td>
                  <td className={cx('num px-3 py-3 text-right font-semibold', s.balance < 0 && 'text-good')}>{money(s.balance)}</td>
                  <td className={cx('num px-3 py-3 text-right', s.overdue > 0 ? 'text-bad' : 'text-muted')}>
                    {s.overdue > 0 ? money(s.overdue) : '—'}
                  </td>
                  <td className="hidden w-48 px-3 py-3 md:table-cell">
                    <BucketBar values={s.byBucket} height="h-2" />
                  </td>
                  <td className="px-5 py-3">
                    {s.balance < 0 ? (
                      <Badge tone="brand">Saldo a favor</Badge>
                    ) : s.openItems.length ? (
                      <OverdueBadge days={s.maxDaysOverdue} />
                    ) : (
                      <span className="text-muted text-xs">Sin deuda</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && <p className="text-muted px-5 py-10 text-center text-sm">No hay clientes con ese filtro.</p>}
        </div>
      </Card>
    </div>
  )
}
