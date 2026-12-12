import { Download, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { navigate, useActions } from '../app/context'
import { useData } from '../data/repository'
import { localToday } from '../domain/dates'
import { formatCuit, money } from '../domain/format'
import { customerSummary } from '../domain/ledger'
import { payablesBook } from '../domain/payables'
import { downloadExcel } from '../ui/export'
import { Badge, Button, Card, cx, Input, OverdueBadge } from '../ui/ui'

export function Suppliers() {
  const d = useData()
  const today = localToday()
  const actions = useActions()
  const [query, setQuery] = useState('')
  const rows = useMemo(() => {
    const book = payablesBook(d)
    return d.suppliers.map((s) => ({ s, sum: customerSummary(book, s.id, today) })).sort((a, b) => b.sum.balance - a.sum.balance)
  }, [d, today])
  const q = query.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  const visible = rows.filter(
    ({ s }) => !q || `${s.legalName} ${s.category}`.toLowerCase().includes(q) || (digits && s.cuit.includes(digits)),
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em]">Proveedores</h1>
          <p className="text-muted text-sm">A quién le debemos, de mayor a menor</p>
        </div>
        <div className="flex gap-2">
          <Button
            icon={<Download size={16} />}
            onClick={() =>
              downloadExcel(
                `proveedores-saldos-${today}`,
                ['Código', 'Proveedor', 'Rubro', 'CUIT', 'Le debemos', 'Vencido', 'A vencer', 'Pagos a cuenta', 'Días de atraso'],
                visible.map(({ s, sum }) => [
                  s.code,
                  s.legalName,
                  s.category,
                  formatCuit(s.cuit),
                  sum.balance / 100,
                  sum.overdue / 100,
                  sum.current / 100,
                  sum.unappliedCredit / 100,
                  { count: sum.maxDaysOverdue },
                ]),
              )
            }
          >
            Excel
          </Button>
          <Button icon={<Plus size={16} />} onClick={actions.newSupplier}>
            Nuevo proveedor
          </Button>
        </div>
      </div>

      <Card>
        <div className="border-rule relative border-b p-3">
          <Search size={16} className="text-muted pointer-events-none absolute top-1/2 left-6 -translate-y-1/2" />
          <Input
            id="suppliers-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nombre, rubro o CUIT"
            className="pl-9"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-rule text-muted border-b text-left text-xs">
                <th className="px-5 py-2.5 font-medium">Proveedor</th>
                <th className="hidden px-3 py-2.5 font-medium md:table-cell">Rubro</th>
                <th className="px-3 py-2.5 text-right font-medium">Le debemos</th>
                <th className="px-3 py-2.5 text-right font-medium">Vencido</th>
                <th className="px-5 py-2.5 font-medium">Atraso</th>
              </tr>
            </thead>
            <tbody className="divide-rule divide-y">
              {visible.map(({ s, sum }) => (
                <tr key={s.id} className="hover:bg-wash cursor-pointer" onClick={() => navigate(`proveedores/${s.id}`)}>
                  <td className="px-5 py-3">
                    <a href={`#/proveedores/${s.id}`} className="font-medium hover:underline">
                      {s.legalName}
                    </a>
                    <div className="text-muted text-xs">
                      CUIT {formatCuit(s.cuit)} {!s.active && <Badge>Inactivo</Badge>}
                    </div>
                  </td>
                  <td className="text-muted hidden px-3 py-3 md:table-cell">{s.category}</td>
                  <td className={cx('num px-3 py-3 text-right font-semibold', sum.balance < 0 && 'text-good')}>{money(sum.balance)}</td>
                  <td className={cx('num px-3 py-3 text-right', sum.overdue > 0 ? 'text-bad' : 'text-muted')}>
                    {sum.overdue > 0 ? money(sum.overdue) : '—'}
                  </td>
                  <td className="px-5 py-3">
                    {sum.balance < 0 ? (
                      <Badge tone="brand">A favor nuestro</Badge>
                    ) : sum.openItems.length ? (
                      <OverdueBadge days={sum.maxDaysOverdue} />
                    ) : (
                      <span className="text-muted text-xs">Sin deuda</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && <p className="text-muted px-5 py-10 text-center text-sm">No hay proveedores con esa búsqueda.</p>}
        </div>
      </Card>
    </div>
  )
}
