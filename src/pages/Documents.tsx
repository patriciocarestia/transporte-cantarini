import { Ban, Download, Eye, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../app/context'
import { useData } from '../data/repository'
import { daysBetween, localToday } from '../domain/dates'
import { formatCuit, formatDate, money } from '../domain/format'
import { allocatedByDocument, DOC_TYPE_NAME, documentLabel, isCredit } from '../domain/ledger'
import { downloadExcel } from '../ui/export'
import { Badge, Button, Card, cx, Input, OverdueBadge, Select } from '../ui/ui'

type Status = 'all' | 'open' | 'paid' | 'voided'
type Kind = 'all' | 'invoices' | 'credit'

export function Documents() {
  const d = useData()
  const today = localToday()
  const actions = useActions()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [status, setStatus] = useState<Status>('all')

  const rows = useMemo(() => {
    const applied = allocatedByDocument(d)
    return d.documents
      .filter((c) => c.type !== 'OB')
      .map((doc) => {
        const customer = d.customers.find((x) => x.id === doc.customerId)!
        const credit = isCredit(doc.type)
        const open = credit ? 0 : doc.total - (applied.get(doc.id) ?? 0)
        const st: Status = doc.audit.voided ? 'voided' : !credit && open > 0 ? 'open' : 'paid'
        return { doc, customer, open, status: st, credit }
      })
      .sort((a, b) => b.doc.date.localeCompare(a.doc.date) || b.doc.number - a.doc.number)
  }, [d])

  const q = query.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  const visible = rows.filter(({ doc, customer, status: st, credit }) => {
    if (kind === 'invoices' && credit) return false
    if (kind === 'credit' && !credit) return false
    if (status !== 'all' && st !== status) return false
    return (
      !q ||
      customer.legalName.toLowerCase().includes(q) ||
      (digits && (String(doc.number).includes(digits) || customer.cuit.includes(digits)))
    )
  })
  const userName = (id: string) => d.users.find((u) => u.id === id)?.name ?? '—'

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em]">Facturas y notas de crédito</h1>
          <p className="text-muted text-sm">Los comprobantes emitidos en ARCA, cargados desde su PDF</p>
        </div>
        <div className="flex gap-2">
          <Button
            icon={<Download size={16} />}
            onClick={() =>
              downloadExcel(
                `comprobantes-${today}`,
                ['Tipo', 'Número', 'Fecha', 'Vencimiento', 'Cliente', 'CUIT', 'Neto', 'IVA', 'Total', 'Pendiente', 'Estado'],
                visible.map(({ doc, customer, open, status: st, credit }) => [
                  DOC_TYPE_NAME[doc.type],
                  documentLabel(doc),
                  { date: doc.date },
                  { date: doc.dueDate },
                  customer.legalName,
                  formatCuit(customer.cuit),
                  ((credit ? -1 : 1) * doc.net) / 100,
                  ((credit ? -1 : 1) * doc.vat) / 100,
                  ((credit ? -1 : 1) * doc.total) / 100,
                  open / 100,
                  credit && st === 'paid' ? 'Aplicada' : STATUS_LABEL[st],
                ]),
              )
            }
          >
            Excel
          </Button>
        </div>
      </div>

      <Card>
        <div className="border-rule flex flex-wrap items-center gap-3 border-b p-3">
          <div className="relative min-w-52 flex-1">
            <Search size={16} className="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <Input
              id="documents-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cliente, CUIT o número"
              className="pl-9"
            />
          </div>
          <Select id="documents-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className="w-auto!">
            <option value="all">Facturas y notas</option>
            <option value="invoices">Solo facturas</option>
            <option value="credit">Solo notas de crédito</option>
          </Select>
          <Select id="documents-status" value={status} onChange={(e) => setStatus(e.target.value as Status)} className="w-auto!">
            <option value="all">Cualquier estado</option>
            <option value="open">Pendientes de cobro</option>
            <option value="paid">Cobradas</option>
            <option value="voided">Anuladas</option>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-rule text-muted border-b text-left text-xs">
                <th className="px-5 py-2.5 font-medium">Comprobante</th>
                <th className="px-3 py-2.5 font-medium">Cliente</th>
                <th className="px-3 py-2.5 font-medium">Emisión</th>
                <th className="px-3 py-2.5 text-right font-medium">Total</th>
                <th className="px-3 py-2.5 text-right font-medium">Pendiente</th>
                <th className="px-3 py-2.5 font-medium">Estado</th>
                <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Cargó</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-rule divide-y">
              {visible.slice(0, 200).map(({ doc, customer, open, status: st, credit }) => (
                <tr key={doc.id} className={cx('group hover:bg-wash', st === 'voided' && 'text-muted')}>
                  <td className="px-5 py-2.5">
                    <button
                      onClick={() => actions.viewDocument(doc.id)}
                      className={cx('font-medium whitespace-nowrap hover:underline', st === 'voided' && 'line-through')}
                    >
                      {documentLabel(doc)}
                    </button>
                    <div className="text-muted text-xs">{DOC_TYPE_NAME[doc.type]}</div>
                  </td>
                  <td className="max-w-64 px-3 py-2.5">
                    <a href={`#/clientes/${customer.id}`} className="block truncate hover:underline">
                      {customer.legalName}
                    </a>
                  </td>
                  <td className="num px-3 py-2.5">{formatDate(doc.date)}</td>
                  <td className={cx('num px-3 py-2.5 text-right', credit && 'text-good')}>
                    {credit ? `− ${money(doc.total)}` : money(doc.total)}
                  </td>
                  <td className="num px-3 py-2.5 text-right font-medium">{open > 0 ? money(open) : '—'}</td>
                  <td className="px-3 py-2.5">
                    {st === 'voided' ? (
                      <Badge tone="severe">Anulada</Badge>
                    ) : st === 'open' ? (
                      <OverdueBadge days={daysBetween(doc.dueDate, today)} />
                    ) : credit ? (
                      <Badge tone="brand">Aplicada</Badge>
                    ) : (
                      <Badge tone="ok">Cobrada</Badge>
                    )}
                  </td>
                  <td className="text-muted hidden px-3 py-2.5 lg:table-cell">{userName(doc.audit.createdBy)}</td>
                  <td className="px-5 py-2.5">
                    <div className="flex justify-end gap-1">
                      <button
                        title="Ver PDF"
                        onClick={() => actions.viewDocument(doc.id)}
                        className="text-muted hover:text-ink rounded-md p-1.5 hover:bg-white"
                      >
                        <Eye size={15} />
                      </button>
                      {st !== 'voided' && (
                        <button
                          title="Anular"
                          onClick={() => actions.voidRecord('document', doc.id)}
                          className="text-muted hover:text-bad rounded-md p-1.5 opacity-0 group-hover:opacity-100 hover:bg-red-50 focus:opacity-100"
                        >
                          <Ban size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && <p className="text-muted px-5 py-10 text-center text-sm">No hay comprobantes con ese filtro.</p>}
        </div>
        <div className="border-rule text-muted border-t px-5 py-2.5 text-xs">{visible.length} comprobantes</div>
      </Card>
    </div>
  )
}

const STATUS_LABEL: Record<Status, string> = { all: '', open: 'Pendiente', paid: 'Cobrada', voided: 'Anulada' }
