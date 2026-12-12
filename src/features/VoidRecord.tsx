import { Ban } from 'lucide-react'
import { useState } from 'react'
import { useCurrentUser } from '../app/context'
import { BusinessError, repo, useData, type VoidableKind } from '../data/repository'
import { formatDate, money } from '../domain/format'
import { documentLabel, linesTotal, receiptLabel } from '../domain/ledger'
import { payablesBook, paymentLabel } from '../domain/payables'
import type { Id } from '../domain/types'
import { Button, Field, Modal, useToast } from '../ui/ui'

export function VoidRecord({ kind, id, onClose }: { kind: VoidableKind; id: Id; onClose: () => void }) {
  const d = useData()
  const me = useCurrentUser()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const payable = kind === 'bill' || kind === 'supplierPayment'
  const book = payable ? payablesBook(d) : d
  const doc = kind === 'document' || kind === 'bill' ? book.documents.find((x) => x.id === id) : undefined
  const receipt = doc ? undefined : book.receipts.find((x) => x.id === id)
  const record = doc ?? receipt
  if (!record) return null
  const customer = book.customers.find((x) => x.id === record.customerId)
  const label = doc ? documentLabel(doc) : payable ? paymentLabel(receipt!) : receiptLabel(receipt!)
  const amount = doc ? doc.total : linesTotal(receipt!.lines)

  function submit() {
    try {
      repo.voidRecord(kind, id, reason, me.id)
      toast(`${label} anulado. El saldo se recalculó.`)
      onClose()
    } catch (e) {
      setError(e instanceof BusinessError ? e.message : 'No se pudo anular')
    }
  }

  return (
    <Modal
      onClose={onClose}
      title={`Anular ${label}`}
      width="max-w-lg"
      footer={
        <>
          {error && <span className="text-bad mr-auto text-sm">{error}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" icon={<Ban size={15} />} onClick={submit} disabled={!reason.trim()}>
            Anular
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="bg-wash rounded-lg p-3 text-sm">
          <div className="font-medium">{customer?.legalName}</div>
          <div className="text-muted">
            {label} · {formatDate(record.date)} · <span className="num">{money(amount)}</span>
          </div>
        </div>
        <p className="text-muted text-sm">
          No se borra: queda en la cuenta corriente tachado, con quién lo anuló y por qué, y deja de sumar en el saldo.
        </p>
        <Field label="Motivo">
          <textarea
            id="void-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="Por ejemplo: cargado dos veces"
            className="border-rule focus:border-brand-700 w-full rounded-lg border px-3 py-2 focus:outline-none"
          />
        </Field>
      </div>
    </Modal>
  )
}
