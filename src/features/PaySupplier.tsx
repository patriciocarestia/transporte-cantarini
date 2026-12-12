import { useEffect, useMemo, useState } from 'react'
import { useCurrentUser } from '../app/context'
import { BusinessError, repo, useData } from '../data/repository'
import { BANK_ACCOUNTS } from '../data/sampleData'
import { localToday } from '../domain/dates'
import { formatDate, money } from '../domain/format'
import { allocateFifo, customerSummary, documentLabel, openItems, PAYMENT_METHOD_NAME } from '../domain/ledger'
import { payablesBook, paymentLabel } from '../domain/payables'
import type { Id, PaymentMethod } from '../domain/types'
import { Button, cx, Field, Input, Modal, MoneyInput, OverdueBadge, Select, useToast } from '../ui/ui'

export function PaySupplier({ supplierId: preset, billId, onClose }: { supplierId?: Id; billId?: Id; onClose: () => void }) {
  const d = useData()
  const me = useCurrentUser()
  const toast = useToast()
  const today = localToday()
  const book = useMemo(() => payablesBook(d), [d])
  const [supplierId, setSupplierId] = useState(preset ?? '')
  const [selected, setSelected] = useState<Id[]>(billId ? [billId] : [])
  const [amount, setAmount] = useState(0)
  const [date, setDate] = useState(today)
  const [method, setMethod] = useState<PaymentMethod>('transfer')
  const [account, setAccount] = useState(BANK_ACCOUNTS[0])
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const supplier = d.suppliers.find((s) => s.id === supplierId)
  const items = useMemo(() => (supplierId ? openItems(book, today, supplierId) : []), [book, today, supplierId])
  const balance = supplier ? customerSummary(book, supplier.id, today).balance : 0
  const chosen = items.filter((i) => selected.includes(i.document.id))
  const chosenTotal = chosen.reduce((s, i) => s + i.balance, 0)
  const allocations = allocateFifo(selected.length ? chosen : items, amount)
  const onAccount = amount - allocations.reduce((s, a) => s + a.amount, 0)

  useEffect(() => {
    if (selected.length) setAmount(chosenTotal)
  }, [selected, chosenTotal])

  function save() {
    if (!supplier) return setError('Elegí el proveedor')
    try {
      const payment = repo.createSupplierPayment(
        {
          supplierId: supplier.id,
          date,
          lines: [{ id: 'payment', kind: 'payment', method, amount, account, reference: reference || undefined }],
          allocations,
          notes: notes || undefined,
        },
        me.id,
      )
      toast(
        <>
          {paymentLabel(payment)} registrado. Le debemos a {supplier.legalName}: <b>{money(balance - amount)}</b>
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
      title="Registrar pago a proveedor"
      subtitle="Marcá las facturas que pagaste, o poné el importe y se aplica a las más viejas."
      width="max-w-4xl"
      footer={
        <>
          {error && <span className="text-bad mr-auto text-sm">{error}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={!supplier || amount <= 0}>
            Registrar pago de {money(amount)}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Field label="Proveedor" className="sm:col-span-2" hint={supplier ? `Le debemos ${money(balance)}` : undefined}>
            <Select
              id="pay-supplier"
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value)
                setSelected([])
                setAmount(0)
              }}
            >
              <option value="">Elegí el proveedor…</option>
              {d.suppliers
                .filter((s) => s.active || s.id === supplierId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.legalName}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Importe pagado">
            <MoneyInput id="pay-amount" value={amount} onValueChange={setAmount} />
          </Field>
          <Field label="Fecha de pago">
            <Input id="pay-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Forma de pago">
            <Select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {Object.entries(PAYMENT_METHOD_NAME).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="N° de operación o cheque">
            <Input id="pay-reference" value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          <Field label="Sale de" className="sm:col-span-2">
            <Select id="pay-account" value={account} onChange={(e) => setAccount(e.target.value)}>
              {BANK_ACCOUNTS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </Select>
          </Field>
          <Field label="Observaciones" className="sm:col-span-2">
            <Input id="pay-notes" placeholder="Opcional" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>

        <div className="border-rule flex min-h-0 flex-col rounded-xl border">
          <p className="border-rule border-b px-4 py-3 text-sm font-medium">Facturas pendientes</p>
          {items.length === 0 ? (
            <p className="text-muted px-4 py-10 text-center text-sm">
              {supplier ? 'No le debemos ninguna factura. El pago queda a cuenta.' : 'Elegí el proveedor para ver qué le debemos.'}
            </p>
          ) : (
            <ul className="divide-rule max-h-80 divide-y overflow-y-auto">
              {items.map((i) => {
                const id = i.document.id
                const applied = allocations.find((a) => a.documentId === id)?.amount ?? 0
                return (
                  <li key={id}>
                    <label className={cx('flex cursor-pointer items-center gap-3 px-4 py-2.5', applied > 0 && 'bg-brand-50/60')}>
                      <input
                        type="checkbox"
                        className="accent-brand-800 size-4"
                        checked={selected.includes(id)}
                        onChange={(e) => {
                          const next = e.target.checked ? [...selected, id] : selected.filter((x) => x !== id)
                          setSelected(next)
                          if (!next.length) setAmount(0)
                        }}
                      />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block font-medium">{documentLabel(i.document)}</span>
                        <span className="text-muted flex flex-wrap items-center gap-x-2 text-xs">
                          Vence {formatDate(i.document.dueDate)} {i.daysOverdue > 0 && <OverdueBadge days={i.daysOverdue} />}
                        </span>
                      </span>
                      <span className="text-right text-sm">
                        <span className="num block font-medium">{money(i.balance)}</span>
                        {applied > 0 && applied < i.balance && <span className="text-muted num text-xs">se pagan {money(applied)}</span>}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
          {supplier && onAccount > 0 && (
            <p className="border-rule text-brand-800 mt-auto flex justify-between border-t px-4 py-3 text-sm">
              <span>Queda a cuenta (a favor nuestro)</span>
              <span className="num font-medium">{money(onAccount)}</span>
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}
