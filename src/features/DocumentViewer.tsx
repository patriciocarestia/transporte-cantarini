import { Ban, Download } from 'lucide-react'
import type { ReactNode } from 'react'
import { useActions } from '../app/context'
import { useData } from '../data/repository'
import { daysBetween, localDate, localToday } from '../domain/dates'
import { formatCuit, formatDate, money } from '../domain/format'
import { allocatedByDocument, DOC_TYPE_NAME, documentLabel, isCredit, receiptLabel } from '../domain/ledger'
import type { Id } from '../domain/types'
import { Badge, Button, Modal, OverdueBadge, useToast } from '../ui/ui'
import { DocumentPreview } from './DocumentPreview'

export function DocumentViewer({ id, onClose }: { id: Id; onClose: () => void }) {
  const d = useData()
  const actions = useActions()
  const toast = useToast()
  const doc = d.documents.find((x) => x.id === id)
  if (!doc) return null
  const customer = d.customers.find((x) => x.id === doc.customerId)!
  const credit = isCredit(doc.type)
  const open = credit ? 0 : doc.total - (allocatedByDocument(d).get(doc.id) ?? 0)
  const userName = (uid: string) => d.users.find((u) => u.id === uid)?.name ?? '—'

  const payments = [
    ...d.receipts
      .filter((r) => !r.audit.voided)
      .flatMap((r) =>
        r.allocations
          .filter((a) => a.documentId === id)
          .map((a) => ({ key: r.id, date: r.date, label: receiptLabel(r), amount: a.amount })),
      ),
    ...d.documents
      .filter((n) => !n.audit.voided && n.allocations)
      .flatMap((n) =>
        n
          .allocations!.filter((a) => a.documentId === id)
          .map((a) => ({ key: n.id, date: n.date, label: documentLabel(n), amount: a.amount })),
      ),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const appliedTo = credit
    ? (doc.allocations ?? []).map((a) => ({ target: d.documents.find((x) => x.id === a.documentId), amount: a.amount }))
    : []

  return (
    <Modal onClose={onClose} title={documentLabel(doc)} subtitle={`${DOC_TYPE_NAME[doc.type]} · ${customer.legalName}`} width="max-w-4xl">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <DocumentPreview doc={doc} customer={customer} />
          <p className="text-muted mt-2 text-xs">Archivo adjunto: {doc.pdf ?? '—'}</p>
        </div>
        <div className="flex flex-col gap-4 text-sm">
          <div>
            {doc.audit.voided ? (
              <Badge tone="severe">Anulado</Badge>
            ) : credit ? (
              <Badge tone="brand">Nota de crédito</Badge>
            ) : open > 0 ? (
              <OverdueBadge days={daysBetween(doc.dueDate, localToday())} />
            ) : (
              <Badge tone="ok">Cobrada</Badge>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Item
              k="Cliente"
              v={
                <a href={`#/clientes/${customer.id}`} onClick={onClose} className="text-brand-800 hover:underline">
                  {customer.legalName}
                </a>
              }
            />
            <Item k="CUIT" v={formatCuit(customer.cuit)} />
            <Item k="Emisión" v={formatDate(doc.date)} />
            {!credit && <Item k="Vencimiento" v={formatDate(doc.dueDate)} />}
            <Item k="Neto" v={money(doc.net)} />
            <Item k="IVA" v={money(doc.vat)} />
            <Item k="Total" v={<b>{money(doc.total)}</b>} />
            {!credit && <Item k="Pendiente" v={<b className={open > 0 ? 'text-bad' : ''}>{money(open)}</b>} />}
          </dl>

          {!credit && (
            <div>
              <p className="text-muted mb-1 text-xs font-medium">Cobros aplicados</p>
              {payments.length === 0 ? (
                <p className="text-muted">Todavía no se cobró nada.</p>
              ) : (
                payments.map((x) => (
                  <div key={x.key} className="flex justify-between gap-3 py-0.5">
                    <span>
                      {formatDate(x.date)} · {x.label}
                    </span>
                    <span className="num">{money(x.amount)}</span>
                  </div>
                ))
              )}
            </div>
          )}
          {credit && (
            <div>
              <p className="text-muted mb-1 text-xs font-medium">Aplicada a</p>
              {appliedTo.length === 0 ? (
                <p className="text-muted">Sin aplicar: a favor del cliente.</p>
              ) : (
                appliedTo.map((x, i) => (
                  <div key={i} className="flex justify-between gap-3 py-0.5">
                    <span>{x.target ? documentLabel(x.target) : '—'}</span>
                    <span className="num">{money(x.amount)}</span>
                  </div>
                ))
              )}
            </div>
          )}

          <p className="text-muted text-xs">
            Cargado por {userName(doc.audit.createdBy)} el {formatDate(localDate(doc.audit.createdAt))}
            {doc.audit.voided && (
              <>
                {' '}
                · Anulado por {userName(doc.audit.voided.by)}: {doc.audit.voided.reason}
              </>
            )}
          </p>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button icon={<Download size={15} />} onClick={() => toast('En la versión real se descarga el PDF original de ARCA', 'info')}>
              Descargar PDF
            </Button>
            {!doc.audit.voided && (
              <Button variant="ghost" icon={<Ban size={15} />} onClick={() => actions.voidRecord('document', doc.id)}>
                Anular
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}

function Item({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div>
      <dt className="text-muted text-xs">{k}</dt>
      <dd className="num">{v}</dd>
    </div>
  )
}
