import { ArrowLeft, Ban, ChevronRight, Download, Eye, Paperclip, Pencil, Printer } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useActions } from '../app/context'
import { useData } from '../data/repository'
import { localToday } from '../domain/dates'
import { formatCuit, formatDate, money, moneyShort } from '../domain/format'
import {
  BUCKETS,
  customerLedger,
  customerSummary,
  DOC_TYPE_NAME,
  documentLabel,
  PAYMENT_METHOD_NAME,
  WITHHOLDING_NAME,
} from '../domain/ledger'
import type { Receipt } from '../domain/types'
import { downloadExcel, printPdf } from '../ui/export'
import { Logo } from '../ui/Logo'
import { Badge, BUCKET_COLOR, BucketBar, Button, Card, cx, EmptyState, OverdueBadge, Tabs } from '../ui/ui'

type Tab = 'open' | 'ledger' | 'details'

export function CustomerDetail({ id }: { id: string }) {
  const d = useData()
  const today = localToday()
  const actions = useActions()
  const [tab, setTab] = useState<Tab>('open')
  const [expanded, setExpanded] = useState<string | null>(null)
  const c = d.customers.find((x) => x.id === id)
  const s = useMemo(() => customerSummary(d, id, today), [d, id, today])
  const ledger = useMemo(() => customerLedger(d, id), [d, id])

  if (!c)
    return (
      <EmptyState title="No encontramos ese cliente">
        <a href="#/clientes" className="text-brand-800 underline">
          Volver a clientes
        </a>
      </EmptyState>
    )

  const exportLedger = () =>
    downloadExcel(
      `cuenta-corriente-${c.code}-${today}`,
      ['Fecha', 'Comprobante', 'Concepto', 'Debe', 'Haber', 'Saldo', 'Estado'],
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

  return (
    <div className="flex flex-col gap-5">
      <a href="#/clientes" className="no-print text-muted hover:text-ink flex w-fit items-center gap-1 text-sm">
        <ArrowLeft size={15} /> Clientes
      </a>
      <div className="hidden items-center justify-between text-xs print:flex">
        <Logo className="h-auto w-44" />
        Estado de cuenta al {formatDate(today)}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(24px,3vw,30px)] leading-tight font-semibold tracking-[-0.02em]">{c.legalName}</h1>
          <p className="text-muted mt-1 text-sm">
            CUIT {formatCuit(c.cuit)} · {c.taxCondition} · {c.city}, {c.province} · Paga a {c.paymentTermDays} días
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <Button icon={<Download size={16} />} onClick={exportLedger}>
            Excel
          </Button>
          <Button
            icon={<Printer size={16} />}
            onClick={() => {
              setTab('ledger')
              setTimeout(printPdf, 50)
            }}
          >
            PDF
          </Button>
        </div>
      </div>

      <Card>
        <div className="divide-rule grid grid-cols-2 sm:grid-cols-4 sm:divide-x">
          <Figure
            title="Saldo"
            value={money(s.balance)}
            large
            tone={s.balance < 0 ? 'ok' : undefined}
            note={s.balance < 0 ? 'A favor del cliente' : undefined}
          />
          <Figure
            title="Vencido"
            value={money(s.overdue)}
            tone={s.overdue > 0 ? 'bad' : undefined}
            note={s.maxDaysOverdue > 0 ? `La más vieja: ${s.maxDaysOverdue} días` : undefined}
          />
          <Figure title="A vencer" value={money(s.current)} />
          <Figure
            title="Cobros a cuenta sin aplicar"
            value={money(s.unappliedCredit)}
            note={s.unappliedCredit > 0 ? 'Ya descontado del saldo' : undefined}
          />
        </div>
        {s.openItems.length > 0 && (
          <div className="border-rule border-t px-5 py-4">
            <BucketBar values={s.byBucket} height="h-2.5" />
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {BUCKETS.filter((b) => s.byBucket[b.id] > 0).map((b) => (
                <span key={b.id} className="text-muted flex items-center gap-1.5 text-xs">
                  <span className={cx('size-2 rounded-full', BUCKET_COLOR[b.id])} /> {b.label}:{' '}
                  <b className="num text-ink font-medium">{moneyShort(s.byBucket[b.id])}</b>
                </span>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card>
        <div className="no-print">
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              { id: 'open', label: `Facturas pendientes (${s.openItems.length})` },
              { id: 'ledger', label: 'Cuenta corriente' },
              { id: 'details', label: 'Datos del cliente' },
            ]}
          />
        </div>

        {tab === 'open' &&
          (s.openItems.length === 0 ? (
            <EmptyState title="No tiene facturas pendientes">Todo lo facturado a este cliente está cobrado.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-rule text-muted border-b text-left text-xs">
                    <th className="px-5 py-2.5 font-medium">Comprobante</th>
                    <th className="px-3 py-2.5 font-medium">Emisión</th>
                    <th className="px-3 py-2.5 font-medium">Vencimiento</th>
                    <th className="px-3 py-2.5 text-right font-medium">Total</th>
                    <th className="px-3 py-2.5 text-right font-medium">Pendiente</th>
                    <th className="px-3 py-2.5 font-medium">Estado</th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-rule divide-y">
                  {s.openItems.map((p) => (
                    <tr key={p.document.id} className="hover:bg-wash">
                      <td className="px-5 py-3">
                        <button
                          onClick={() => actions.viewDocument(p.document.id)}
                          className="text-left font-medium whitespace-nowrap hover:underline"
                        >
                          {documentLabel(p.document)}
                        </button>
                        <div className="text-muted text-xs">{DOC_TYPE_NAME[p.document.type]}</div>
                      </td>
                      <td className="num px-3 py-3">{formatDate(p.document.date)}</td>
                      <td className="num px-3 py-3">{formatDate(p.document.dueDate)}</td>
                      <td className="num text-muted px-3 py-3 text-right">{money(p.document.total)}</td>
                      <td className="num px-3 py-3 text-right font-semibold">
                        {money(p.balance)}
                        {p.balance < p.document.total && <div className="text-muted text-xs font-normal">pago parcial</div>}
                      </td>
                      <td className="px-3 py-3">
                        <OverdueBadge days={p.daysOverdue} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => actions.recordPayment({ customerId: c.id, documentId: p.document.id })}
                          className="text-brand-800 text-sm font-medium whitespace-nowrap hover:underline"
                        >
                          Cobrar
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
                  <th className="px-3 py-2.5 text-right font-medium">Debe</th>
                  <th className="px-3 py-2.5 text-right font-medium">Haber</th>
                  <th className="px-3 py-2.5 text-right font-medium">Saldo</th>
                  <th className="no-print px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-rule divide-y">
                {ledger.map((row) => {
                  const receipt = row.source === 'receipt' ? d.receipts.find((x) => x.id === row.id) : undefined
                  const isOpen = expanded === row.id
                  return (
                    <Fragment key={row.id}>
                      <tr
                        className={cx('group', row.voided && 'text-muted', receipt && 'hover:bg-wash cursor-pointer')}
                        onClick={() => receipt && setExpanded(isOpen ? null : row.id)}
                      >
                        <td className="num px-5 py-2.5">{formatDate(row.date)}</td>
                        <td className="px-3 py-2.5">
                          <span className={cx('flex items-center gap-1 font-medium whitespace-nowrap', row.voided && 'line-through')}>
                            {receipt && (
                              <ChevronRight
                                size={14}
                                className={cx('no-print text-muted -ml-1 transition-transform', isOpen && 'rotate-90')}
                              />
                            )}
                            {row.reference}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className={cx(row.voided && 'line-through')}>{row.concept}</div>
                          {row.detail && <div className="text-muted text-xs">{row.detail}</div>}
                          {row.voided && (
                            <div className="mt-0.5">
                              <Badge tone="severe">Anulado</Badge> <span className="text-xs">{row.voidReason}</span>
                            </div>
                          )}
                        </td>
                        <td className={cx('num px-3 py-2.5 text-right', row.voided && 'line-through')}>
                          {row.debit ? money(row.debit) : ''}
                        </td>
                        <td className={cx('num px-3 py-2.5 text-right', row.voided && 'line-through')}>
                          {row.credit ? money(row.credit) : ''}
                        </td>
                        <td className="num px-3 py-2.5 text-right font-medium">{money(row.balance)}</td>
                        <td className="no-print px-5 py-2.5">
                          <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                            {row.source === 'document' && row.attachment && (
                              <button
                                title="Ver PDF"
                                onClick={() => actions.viewDocument(row.id)}
                                className="text-muted hover:bg-wash hover:text-ink rounded-md p-1.5"
                              >
                                <Eye size={15} />
                              </button>
                            )}
                            {receipt?.attachment && <Paperclip size={15} className="text-muted m-1.5" />}
                            {!row.voided && row.reference !== 'Saldo inicial' && (
                              <button
                                title="Anular"
                                onClick={() => actions.voidRecord(row.source, row.id)}
                                className="text-muted hover:text-bad rounded-md p-1.5 opacity-0 group-hover:opacity-100 hover:bg-red-50 focus:opacity-100"
                              >
                                <Ban size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isOpen && receipt && <ReceiptBreakdown receipt={receipt} />}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-ink/80 border-t-2">
                  <td colSpan={5} className="px-5 py-3 text-right font-medium">
                    Saldo al {formatDate(today)}
                  </td>
                  <td className="num px-3 py-3 text-right text-base font-semibold">{money(s.balance)}</td>
                  <td className="no-print" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {tab === 'details' && (
          <div className="p-5">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['Código interno', c.code],
                ['Razón social', c.legalName],
                ['CUIT', formatCuit(c.cuit)],
                ['Condición fiscal', c.taxCondition],
                ['Domicilio', c.address],
                ['Localidad', `${c.city}, ${c.province}`],
                ['Teléfono', c.phone],
                ['Mail', c.email],
                ['Plazo de pago habitual', `${c.paymentTermDays} días`],
                ['Cliente desde', formatDate(c.createdOn)],
                ['Estado', c.active ? 'Activo' : 'Inactivo'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted text-xs">{k}</dt>
                  <dd className="mt-0.5">{v}</dd>
                </div>
              ))}
            </dl>
            <Button className="mt-6" icon={<Pencil size={15} />} onClick={() => actions.editCustomer(c.id)}>
              Editar datos
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}

function ReceiptBreakdown({ receipt }: { receipt: Receipt }) {
  const d = useData()
  const userName = (id: string) => d.users.find((u) => u.id === id)?.name ?? '—'
  return (
    <tr className="bg-wash/60">
      <td />
      <td colSpan={6} className="px-3 pb-4">
        <div className="grid gap-4 py-2 md:grid-cols-2">
          <div>
            <div className="text-muted mb-1 text-xs font-medium">Cómo pagó</div>
            {receipt.lines.map((l) => (
              <div key={l.id} className="flex justify-between gap-3 py-0.5">
                <span>
                  {l.kind === 'payment' ? PAYMENT_METHOD_NAME[l.method] : WITHHOLDING_NAME[l.withholding]}
                  <span className="text-muted text-xs">
                    {l.kind === 'payment' ? (l.reference ? ` · Op. ${l.reference}` : '') : l.certificate ? ` · Cert. ${l.certificate}` : ''}
                  </span>
                </span>
                <span className="num">{money(l.amount)}</span>
              </div>
            ))}
          </div>
          <div>
            <div className="text-muted mb-1 text-xs font-medium">A qué facturas se aplicó</div>
            {receipt.allocations.length === 0 && <div className="text-muted">Sin aplicar: queda a cuenta</div>}
            {receipt.allocations.map((a) => {
              const doc = d.documents.find((x) => x.id === a.documentId)
              return (
                <div key={a.documentId} className="flex justify-between gap-3 py-0.5">
                  <span>{doc ? documentLabel(doc) : '—'}</span>
                  <span className="num">{money(a.amount)}</span>
                </div>
              )
            })}
            {receipt.notes && <div className="text-muted mt-2 text-xs">{receipt.notes}</div>}
          </div>
        </div>
        <div className="text-muted text-xs">
          Cargado por {userName(receipt.audit.createdBy)}
          {receipt.audit.voided && ` · Anulado por ${userName(receipt.audit.voided.by)}`}
        </div>
      </td>
    </tr>
  )
}

export function Figure({
  title,
  value,
  note,
  large,
  tone,
}: {
  title: string
  value: string
  note?: string
  large?: boolean
  tone?: 'bad' | 'ok'
}) {
  return (
    <div className="border-rule px-4 py-4 max-sm:not-last:border-b max-sm:first:col-span-2 max-sm:last:col-span-2 max-sm:nth-2:border-r sm:px-5">
      <div className="text-muted text-xs">{title}</div>
      <div
        className={cx(
          'num mt-1 font-semibold',
          large ? 'text-2xl tracking-[-0.02em]' : 'text-base sm:text-lg',
          tone === 'bad' && 'text-bad',
          tone === 'ok' && 'text-good',
        )}
      >
        {value}
      </div>
      {note && <div className="text-muted text-xs">{note}</div>}
    </div>
  )
}
