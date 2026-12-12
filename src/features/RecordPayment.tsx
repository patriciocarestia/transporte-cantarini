import { Paperclip, Plus, Wand2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useCurrentUser } from '../app/context'
import { BANK_ACCOUNTS } from '../data/sampleData'
import { BusinessError, repo, useData } from '../data/repository'
import { localToday } from '../domain/dates'
import { formatCuit, formatDate, money } from '../domain/format'
import {
  allocateFifo,
  cashTotal,
  customerSummary,
  documentLabel,
  openItems,
  PAYMENT_METHOD_NAME,
  WITHHOLDING_NAME,
  withholdingsTotal,
} from '../domain/ledger'
import type { Allocation, Id, PaymentMethod, ReceiptLine, WithholdingType } from '../domain/types'
import { Button, cx, Field, Input, Modal, MoneyInput, OverdueBadge, Select, useToast } from '../ui/ui'

let lineSeq = 0
const lineId = () => `line${++lineSeq}`
const paymentLine = (): ReceiptLine => ({ id: lineId(), kind: 'payment', method: 'transfer', amount: 0, account: BANK_ACCOUNTS[0] })

export function RecordPayment({
  customerId: presetCustomerId,
  documentId,
  onClose,
}: {
  customerId?: Id
  documentId?: Id
  onClose: () => void
}) {
  const d = useData()
  const me = useCurrentUser()
  const toast = useToast()
  const today = localToday()
  const [customerId, setCustomerId] = useState<Id>(presetCustomerId ?? '')
  const [date, setDate] = useState(today)
  const [lines, setLines] = useState<ReceiptLine[]>(() => [paymentLine()])
  const [manual, setManual] = useState(false)
  const [allocations, setAllocations] = useState<Record<Id, number>>({})
  const [notes, setNotes] = useState('')
  const [attachment, setAttachment] = useState('')
  const [error, setError] = useState('')

  const customer = d.customers.find((c) => c.id === customerId)
  const items = useMemo(() => {
    if (!customerId) return []
    const all = openItems(d, today, customerId)
    return documentId ? [...all.filter((p) => p.document.id === documentId), ...all.filter((p) => p.document.id !== documentId)] : all
  }, [d, today, customerId, documentId])
  const total = lines.reduce((s, l) => s + l.amount, 0)
  const cash = cashTotal(lines)
  const withheld = withholdingsTotal(lines)

  useEffect(() => {
    if (manual) return
    const next: Record<Id, number> = {}
    allocateFifo(items, total).forEach((a) => (next[a.documentId] = a.amount))
    setAllocations(next)
  }, [total, items, manual])

  useEffect(() => {
    const target = documentId && items.find((x) => x.document.id === documentId)
    if (target) setLines((ls) => (ls.length === 1 && !ls[0].amount ? [{ ...ls[0], amount: target.balance }] : ls))
  }, [documentId, items])

  const applied = Object.values(allocations).reduce((s, v) => s + v, 0)
  const onAccount = total - applied
  const balance = customer ? customerSummary(d, customer.id, today).balance : 0

  const updateLine = (id: Id, changes: Partial<ReceiptLine>) =>
    setLines((ls) => ls.map((l) => (l.id === id ? ({ ...l, ...changes } as ReceiptLine) : l)))

  function save() {
    setError('')
    if (!customer) return setError('Elegí el cliente')
    if (total <= 0) return setError('Ingresá el importe cobrado')
    if (onAccount < 0) return setError('Se aplica más de lo que se cobró')
    const list: Allocation[] = Object.entries(allocations)
      .filter(([, v]) => v > 0)
      .map(([docId, amount]) => ({ documentId: docId, amount }))
    try {
      const r = repo.createReceipt(
        { customerId: customer.id, date, lines, allocations: list, notes: notes || undefined, attachment: attachment || undefined },
        me.id,
      )
      const after = customerSummary(repo.getData(), customer.id, today).balance
      toast(
        <>
          Cobro registrado (recibo {String(r.number).padStart(6, '0')}). Saldo de {customer.legalName}: {money(balance)} →{' '}
          <b>{money(after)}</b>
        </>,
      )
      onClose()
    } catch (e) {
      setError(e instanceof BusinessError ? e.message : 'No se pudo guardar')
    }
  }

  return (
    <Modal
      onClose={onClose}
      title="Registrar cobro"
      subtitle="Cargalo como el recibo: lo que entró al banco y las retenciones que te hicieron."
      width="max-w-5xl"
      footer={
        <>
          {error && <span className="text-bad mr-auto text-sm">{error}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={!customer || total <= 0}>
            Registrar cobro de {money(total)}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <Field label="Cliente" hint={customer ? `CUIT ${formatCuit(customer.cuit)} · Debe ${money(balance)}` : undefined}>
              <Select
                id="payment-customer"
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value)
                  setManual(false)
                }}
              >
                <option value="">Elegí el cliente…</option>
                {[...d.customers]
                  .sort((a, b) => a.legalName.localeCompare(b.legalName))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.legalName}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Fecha de cobro">
              <Input id="payment-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>

          <div className="flex flex-col gap-2">
            {lines.map((l) => (
              <div
                key={l.id}
                className={cx('rounded-xl border p-3', l.kind === 'payment' ? 'border-brand-100 bg-brand-50/50' : 'border-rule bg-wash/60')}
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_10.5rem_auto]">
                  {l.kind === 'payment' ? (
                    <Select
                      id={`method-${l.id}`}
                      value={l.method}
                      onChange={(e) => updateLine(l.id, { method: e.target.value as PaymentMethod })}
                    >
                      {Object.entries(PAYMENT_METHOD_NAME).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Select
                      id={`withholding-${l.id}`}
                      value={l.withholding}
                      onChange={(e) => updateLine(l.id, { withholding: e.target.value as WithholdingType })}
                    >
                      {Object.entries(WITHHOLDING_NAME).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  )}
                  <div className="max-sm:order-last max-sm:col-span-2">
                    <MoneyInput
                      id={`amount-${l.id}`}
                      value={l.amount}
                      onValueChange={(v) => updateLine(l.id, { amount: v })}
                      placeholder="0,00"
                    />
                  </div>
                  <button
                    aria-label="Quitar"
                    disabled={lines.length === 1}
                    onClick={() => setLines((ls) => ls.filter((x) => x.id !== l.id))}
                    className="text-muted grid size-10 place-items-center rounded-lg hover:bg-white disabled:opacity-30"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                  {l.kind === 'payment' ? (
                    <>
                      <Select
                        id={`account-${l.id}`}
                        value={l.account}
                        onChange={(e) => updateLine(l.id, { account: e.target.value })}
                        className="text-sm"
                      >
                        {BANK_ACCOUNTS.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </Select>
                      <Input
                        id={`reference-${l.id}`}
                        placeholder={l.method === 'check' ? 'N° de cheque' : 'N° de operación'}
                        value={l.reference ?? ''}
                        onChange={(e) => updateLine(l.id, { reference: e.target.value })}
                      />
                    </>
                  ) : (
                    <>
                      <Input
                        id={`certificate-${l.id}`}
                        placeholder="N° de certificado"
                        value={l.certificate ?? ''}
                        onChange={(e) => updateLine(l.id, { certificate: e.target.value })}
                      />
                      <Input
                        id={`regime-${l.id}`}
                        placeholder={l.withholding === 'grossIncome' ? 'Jurisdicción' : 'Régimen'}
                        value={(l.withholding === 'grossIncome' ? l.jurisdiction : l.regime) ?? ''}
                        onChange={(e) =>
                          updateLine(l.id, l.withholding === 'grossIncome' ? { jurisdiction: e.target.value } : { regime: e.target.value })
                        }
                      />
                    </>
                  )}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" icon={<Plus size={15} />} onClick={() => setLines((ls) => [...ls, paymentLine()])}>
                Otro pago
              </Button>
              <Button
                variant="ghost"
                icon={<Plus size={15} />}
                onClick={() =>
                  setLines((ls) => [
                    ...ls,
                    {
                      id: lineId(),
                      kind: 'withholding',
                      withholding: ls.some((x) => x.kind === 'withholding' && x.withholding === 'income') ? 'grossIncome' : 'income',
                      amount: 0,
                    },
                  ])
                }
              >
                Retención
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input id="payment-notes" placeholder="Observaciones (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <label className="border-rule text-muted hover:bg-wash flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm">
              <Paperclip size={15} /> <span className="max-w-40 truncate">{attachment || 'Adjuntar comprobante'}</span>
              <input id="payment-attachment" type="file" hidden onChange={(e) => setAttachment(e.target.files?.[0]?.name ?? '')} />
            </label>
          </div>

          <div className="bg-brand-50 rounded-xl p-4">
            <div className="text-muted flex justify-between text-sm">
              <span>Dinero</span>
              <span className="num">{money(cash)}</span>
            </div>
            <div className="text-muted flex justify-between text-sm">
              <span>Retenciones</span>
              <span className="num">{money(withheld)}</span>
            </div>
            <div className="border-brand-100 mt-1 flex justify-between border-t pt-1.5 font-semibold">
              <span>Total que cancela</span>
              <span className="num">{money(total)}</span>
            </div>
            {customer && total > 0 && (
              <div className="mt-2 flex justify-between text-sm">
                <span className="text-muted">Saldo del cliente después</span>
                <span className="num font-semibold">{money(balance - total)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="border-rule flex min-h-0 flex-col rounded-xl border">
          <div className="border-rule flex items-center justify-between gap-2 border-b px-4 py-3">
            <div>
              <p className="text-sm font-medium">Facturas que cancela</p>
              <p className="text-muted text-xs">{manual ? 'Aplicación manual' : 'Se aplica sola, de la más vieja a la más nueva'}</p>
            </div>
            {manual && (
              <Button variant="ghost" icon={<Wand2 size={15} />} onClick={() => setManual(false)}>
                Automático
              </Button>
            )}
          </div>
          {!customer ? (
            <p className="text-muted px-4 py-10 text-center text-sm">Elegí el cliente para ver sus facturas pendientes.</p>
          ) : items.length === 0 ? (
            <p className="text-muted px-4 py-10 text-center text-sm">No tiene facturas pendientes. El cobro queda a cuenta.</p>
          ) : (
            <ul className="divide-rule max-h-[420px] divide-y overflow-y-auto">
              {items.map((p) => {
                const v = allocations[p.document.id] ?? 0
                return (
                  <li
                    key={p.document.id}
                    className={cx('grid grid-cols-[auto_minmax(0,1fr)_9.5rem] items-center gap-3 px-4 py-2.5', v > 0 && 'bg-brand-50/60')}
                  >
                    <input
                      type="checkbox"
                      className="accent-brand-800 size-4"
                      checked={v > 0}
                      onChange={(e) => {
                        setManual(true)
                        const free = total - applied
                        setAllocations((a) => ({ ...a, [p.document.id]: e.target.checked ? Math.max(0, Math.min(p.balance, free)) : 0 }))
                      }}
                      aria-label={`Aplicar a ${documentLabel(p.document)}`}
                    />
                    <div className="min-w-0 text-sm">
                      <div className="font-medium">{documentLabel(p.document)}</div>
                      <div className="text-muted flex flex-wrap items-center gap-x-2 text-xs">
                        <span>Vence {formatDate(p.document.dueDate)}</span>
                        <span className="num">Debe {money(p.balance)}</span>
                        {p.daysOverdue > 0 && <OverdueBadge days={p.daysOverdue} />}
                      </div>
                    </div>
                    <MoneyInput
                      id={`allocation-${p.document.id}`}
                      value={v}
                      onValueChange={(x) => {
                        setManual(true)
                        setAllocations((a) => ({ ...a, [p.document.id]: Math.min(x, p.balance) }))
                      }}
                      className="text-sm"
                    />
                  </li>
                )
              })}
            </ul>
          )}
          {customer && total > 0 && (
            <div className="border-rule mt-auto border-t px-4 py-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Aplicado a facturas</span>
                <span className="num font-medium">{money(applied)}</span>
              </div>
              {onAccount !== 0 && (
                <div className={cx('flex justify-between', onAccount < 0 ? 'text-bad' : 'text-brand-800')}>
                  <span>{onAccount < 0 ? 'Se aplica de más' : 'Queda a cuenta (a favor del cliente)'}</span>
                  <span className="num font-medium">{money(Math.abs(onAccount))}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
