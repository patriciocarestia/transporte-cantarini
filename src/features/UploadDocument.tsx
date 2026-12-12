import { AlertTriangle, CheckCircle2, FileText, FileUp, Keyboard, Loader2, ScanLine, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useCurrentUser } from '../app/context'
import { BusinessError, repo, useData } from '../data/repository'
import { addDays, localDate, localToday } from '../domain/dates'
import { formatCuit, formatDate, money } from '../domain/format'
import {
  allocatedByDocument,
  customerSummary,
  DOC_TYPE_NAME,
  documentLabel,
  findCustomerByCuit,
  findDuplicate,
  isCredit,
  isDebit,
} from '../domain/ledger'
import type { DocType, Id } from '../domain/types'
import { Button, Field, Input, Modal, MoneyInput, Select, useToast, cx } from '../ui/ui'
import { DocumentPreview } from './DocumentPreview'
import { readDocument, scenarioFromFileName, type Extraction, type Scenario } from './pdfReader'

interface QueuedFile {
  name: string
  url?: string
  scenario: Scenario
}

interface Form {
  customerId: Id
  type: DocType
  pointOfSale: number
  number: number
  date: string
  dueDate: string
  net: number
  vat: number
  otherTaxes: number
  total: number
  cae: string
  originalInvoiceId: Id
  applyAmount: number
}

const emptyForm = (): Form => ({
  customerId: '',
  type: 'FA',
  pointOfSale: 3,
  number: 0,
  date: localToday(),
  dueDate: '',
  net: 0,
  vat: 0,
  otherTaxes: 0,
  total: 0,
  cae: '',
  originalInvoiceId: '',
  applyAmount: 0,
})

const toQueue = (files: File[]): QueuedFile[] =>
  files.map((f) => ({ name: f.name, url: URL.createObjectURL(f), scenario: scenarioFromFileName(f.name) }))
const isPdf = (f: File) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')

export function UploadDocument({ customerId: presetCustomerId, onClose }: { customerId?: Id; onClose: () => void }) {
  const d = useData()
  const me = useCurrentUser()
  const toast = useToast()
  const [queue, setQueue] = useState<QueuedFile[]>([])
  const [index, setIndex] = useState(0)
  const [step, setStep] = useState<'pick' | 'reading' | 'review'>('pick')
  const [extraction, setExtraction] = useState<Extraction | null>(null)
  const [f, setF] = useState<Form>(emptyForm)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const current = queue[index]

  useEffect(() => () => queue.forEach((q) => q.url && URL.revokeObjectURL(q.url)), [queue])

  async function read(file: QueuedFile) {
    setStep('reading')
    setError('')
    const x = await readDocument(repo.getData(), file.scenario, presetCustomerId)
    const customer = findCustomerByCuit(repo.getData(), x.recipientCuit)
    setExtraction(x)
    setF({
      customerId: customer?.id ?? '',
      type: x.type,
      pointOfSale: x.pointOfSale,
      number: x.number,
      date: x.date,
      dueDate: x.dueDate ?? addDays(x.date, customer?.paymentTermDays ?? 30),
      net: x.net,
      vat: x.vat,
      otherTaxes: x.otherTaxes,
      total: x.total,
      cae: x.cae,
      originalInvoiceId: x.originalInvoiceId ?? '',
      applyAmount: x.total,
    })
    setStep('review')
  }

  function start(files: QueuedFile[]) {
    setQueue(files)
    setIndex(0)
    read(files[0])
  }

  function manualEntry() {
    setQueue([])
    setExtraction(null)
    setF({
      ...emptyForm(),
      customerId: presetCustomerId ?? '',
      number: Math.max(0, ...d.documents.filter((c) => c.type === 'FA').map((c) => c.number)) + 1,
    })
    setStep('review')
  }

  const customer = d.customers.find((c) => c.id === f.customerId)
  const credit = isCredit(f.type)
  const duplicate = step === 'review' ? findDuplicate(d, f) : undefined
  const sumMatches = f.net + f.vat + f.otherTaxes === f.total
  const customerInvoices = useMemo(() => {
    if (!f.customerId) return []
    const applied = allocatedByDocument(d)
    return d.documents
      .filter((c) => c.customerId === f.customerId && isDebit(c.type) && !c.audit.voided)
      .map((c) => ({ c, open: c.total - (applied.get(c.id) ?? 0) }))
      .filter((x) => x.open > 0)
      .sort((a, b) => b.c.date.localeCompare(a.c.date))
  }, [d, f.customerId])
  const originalOpen = customerInvoices.find((x) => x.c.id === f.originalInvoiceId)?.open ?? 0
  const wasRead = (k: keyof Extraction, v: unknown) => !!extraction && extraction[k] === v
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }))
  const sortedCustomers = [...d.customers].sort((a, b) => a.legalName.localeCompare(b.legalName))

  function createCustomerFromPdf() {
    if (!extraction) return
    const c = repo.createCustomer(
      {
        legalName: extraction.recipientName,
        cuit: extraction.recipientCuit,
        address: '',
        city: '',
        province: '',
        phone: '',
        email: '',
        taxCondition: 'Responsable Inscripto',
        paymentTermDays: 30,
        createdOn: localToday(),
        active: true,
      },
      me.id,
    )
    setF((x) => ({ ...x, customerId: c.id }))
    toast(`Cliente creado: ${c.legalName} (podés completar sus datos desde su ficha)`, 'info')
  }

  function confirm() {
    setError('')
    if (!customer) return setError('Elegí el cliente')
    if (!f.number) return setError('Falta el número de comprobante')
    if (!f.dueDate && !credit) return setError('Falta la fecha de vencimiento')
    try {
      const before = customerSummary(repo.getData(), customer.id, localToday()).balance
      const doc = repo.createDocument(
        {
          customerId: customer.id,
          type: f.type,
          pointOfSale: f.pointOfSale,
          number: f.number,
          date: f.date,
          dueDate: credit ? f.date : f.dueDate,
          net: f.net,
          vat: f.vat,
          otherTaxes: f.otherTaxes,
          total: f.total,
          cae: f.cae || undefined,
          pdf: current?.name ?? `${f.type}_${String(f.pointOfSale).padStart(4, '0')}-${String(f.number).padStart(8, '0')}.pdf`,
          allocations:
            credit && f.originalInvoiceId && f.applyAmount > 0
              ? [{ documentId: f.originalInvoiceId, amount: Math.min(f.applyAmount, f.total, originalOpen) }]
              : undefined,
        },
        me.id,
      )
      const after = customerSummary(repo.getData(), customer.id, localToday()).balance
      toast(
        <>
          <b>{documentLabel(doc)}</b> cargada. Saldo de {customer.legalName}: {money(before)} → <b>{money(after)}</b>
        </>,
      )
      if (index + 1 < queue.length) {
        setIndex(index + 1)
        read(queue[index + 1])
      } else onClose()
    } catch (e) {
      setError(e instanceof BusinessError ? e.message : 'No se pudo guardar')
    }
  }

  const title = step === 'pick' ? 'Cargar factura o nota de crédito emitida' : extraction ? 'Revisá los datos leídos' : 'Carga manual'
  const subtitle =
    step === 'pick'
      ? 'Arrastrá el PDF que descargaste de ARCA. Los datos se completan solos.'
      : queue.length > 1
        ? `Archivo ${index + 1} de ${queue.length}: ${current?.name}`
        : current?.name

  return (
    <Modal
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      width={step === 'review' ? 'max-w-5xl' : 'max-w-2xl'}
      footer={
        step === 'review' ? (
          <>
            {error && <span className="text-bad mr-auto text-sm">{error}</span>}
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={confirm} disabled={!!duplicate} icon={<CheckCircle2 size={16} />}>
              {index + 1 < queue.length ? 'Confirmar y seguir' : 'Confirmar y cargar'}
            </Button>
          </>
        ) : undefined
      }
    >
      {step === 'pick' && (
        <div className="flex flex-col gap-5">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              const files = [...e.dataTransfer.files].filter(isPdf)
              if (files.length) start(toQueue(files))
            }}
            onClick={() => fileInput.current?.click()}
            className={cx(
              'flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors',
              dragging ? 'border-brand-700 bg-brand-50' : 'border-rule hover:bg-wash hover:border-brand-700',
            )}
          >
            <div className="bg-brand-50 text-brand-800 grid size-14 place-items-center rounded-2xl">
              <FileUp size={26} />
            </div>
            <div>
              <p className="font-medium">Soltá acá uno o varios PDF</p>
              <p className="text-muted text-sm">o hacé clic para elegirlos</p>
            </div>
            <input
              ref={fileInput}
              id="upload-pdf"
              type="file"
              accept="application/pdf,.pdf"
              multiple
              hidden
              onChange={(e) => {
                const files = [...(e.target.files ?? [])].filter(isPdf)
                if (files.length) start(toQueue(files))
              }}
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">¿No tenés un PDF a mano? Probá con un ejemplo:</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Sample
                icon={<FileText size={18} />}
                title="Factura nueva"
                text="Se reconoce al cliente por su CUIT"
                onClick={() => start([{ name: 'Factura_A_ejemplo.pdf', scenario: 'invoice' }])}
              />
              <Sample
                icon={<FileText size={18} />}
                title="Nota de crédito"
                text="Se aplica a la factura original"
                onClick={() => start([{ name: 'Nota_de_credito_ejemplo.pdf', scenario: 'creditNote' }])}
              />
              <Sample
                icon={<AlertTriangle size={18} />}
                title="Factura ya cargada"
                text="El sistema frena el duplicado"
                onClick={() => start([{ name: 'Factura_repetida.pdf', scenario: 'duplicate' }])}
              />
              <Sample
                icon={<UserPlus size={18} />}
                title="Cliente que no existe"
                text="Se crea con los datos del PDF"
                onClick={() => start([{ name: 'Factura_cliente_nuevo.pdf', scenario: 'unknownCustomer' }])}
              />
            </div>
          </div>
          <button onClick={manualEntry} className="text-muted hover:text-ink flex w-fit items-center gap-2 text-sm">
            <Keyboard size={16} /> Cargar los datos a mano
          </button>
        </div>
      )}

      {step === 'reading' && (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <div className="relative">
            <ScanLine size={44} className="text-brand-800" />
            <Loader2 size={18} className="text-brand-700 absolute -right-2 -bottom-1 animate-spin" />
          </div>
          <div>
            <p className="font-medium">Leyendo {current?.name}</p>
            <p className="text-muted text-sm">Código QR de ARCA, importes y vencimiento…</p>
          </div>
        </div>
      )}

      {step === 'review' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="hidden lg:block">
            {current?.url ? (
              <iframe title="PDF" src={current.url} className="border-rule aspect-[1/1.35] w-full rounded-lg border" />
            ) : (
              <DocumentPreview
                doc={f}
                customer={customer}
                recipient={extraction ? { legalName: extraction.recipientName, cuit: extraction.recipientCuit } : undefined}
              />
            )}
          </div>

          <div className="flex flex-col gap-4">
            {extraction && (
              <div className="bg-brand-50 text-brand-900 rounded-lg px-3 py-2.5 text-sm">
                Se completaron los datos desde el PDF. Revisalos y confirmá.
                <span className="text-brand-900/70 block text-xs">Prototipo: en esta demo los datos son simulados.</span>
              </div>
            )}

            {duplicate && (
              <div className="text-bad flex gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <div>
                  <b>Este comprobante ya está cargado.</b> {documentLabel(duplicate)} de{' '}
                  {d.customers.find((c) => c.id === duplicate.customerId)?.legalName}, cargado por{' '}
                  {d.users.find((u) => u.id === duplicate.audit.createdBy)?.name} el {formatDate(localDate(duplicate.audit.createdAt))}. No
                  se puede cargar dos veces.
                </div>
              </div>
            )}

            {extraction && !customer ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                <p className="font-medium text-amber-900">El CUIT {formatCuit(extraction.recipientCuit)} no es de ningún cliente</p>
                <p className="mt-0.5 text-amber-900/80">
                  En el PDF figura como <b>{extraction.recipientName}</b>.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button icon={<UserPlus size={15} />} onClick={createCustomerFromPdf}>
                    Crear cliente
                  </Button>
                  <Select id="upload-other-customer" value="" onChange={(e) => set('customerId', e.target.value)} className="w-auto!">
                    <option value="">o elegir uno existente…</option>
                    {sortedCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.legalName}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            ) : extraction && customer ? (
              <div className="border-rule flex items-center gap-3 rounded-lg border p-3">
                <CheckCircle2 size={20} className="text-good shrink-0" />
                <div className="min-w-0 text-sm">
                  <div className="truncate font-medium">{customer.legalName}</div>
                  <div className="text-muted text-xs">
                    Reconocido por CUIT {formatCuit(customer.cuit)} · Saldo actual{' '}
                    {money(customerSummary(d, customer.id, localToday()).balance)}
                  </div>
                </div>
              </div>
            ) : (
              <Field label="Cliente">
                <Select id="upload-customer" value={f.customerId} onChange={(e) => set('customerId', e.target.value)}>
                  <option value="">Elegí el cliente…</option>
                  {sortedCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.legalName} · {formatCuit(c.cuit)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <ReadField label="Tipo" read={wasRead('type', f.type)} className="col-span-2">
                <Select id="doc-type" value={f.type} onChange={(e) => set('type', e.target.value as DocType)}>
                  {(['FA', 'FB', 'NCA', 'NCB', 'NDA', 'NDB'] as DocType[]).map((t) => (
                    <option key={t} value={t}>
                      {DOC_TYPE_NAME[t]}
                    </option>
                  ))}
                </Select>
              </ReadField>
              <ReadField label="Punto de venta" read={wasRead('pointOfSale', f.pointOfSale)}>
                <Input
                  id="doc-pos"
                  inputMode="numeric"
                  value={f.pointOfSale || ''}
                  onChange={(e) => set('pointOfSale', Number(e.target.value.replace(/\D/g, '')))}
                  className="num"
                />
              </ReadField>
              <ReadField label="Número" read={wasRead('number', f.number)}>
                <Input
                  id="doc-number"
                  inputMode="numeric"
                  value={f.number || ''}
                  onChange={(e) => set('number', Number(e.target.value.replace(/\D/g, '')))}
                  className="num"
                />
              </ReadField>
              <ReadField label="Fecha de emisión" read={wasRead('date', f.date)} className="col-span-2">
                <Input id="doc-date" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
              </ReadField>
              {!credit && (
                <ReadField
                  label="Vencimiento"
                  read={wasRead('dueDate', f.dueDate)}
                  hint={
                    extraction && !extraction.dueDate && customer
                      ? `No figura en el PDF: se usó el plazo del cliente (${customer.paymentTermDays} días)`
                      : undefined
                  }
                  className="col-span-2"
                >
                  <Input id="doc-due" type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
                </ReadField>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <ReadField label="Neto gravado" read={wasRead('net', f.net)}>
                <MoneyInput id="doc-net" value={f.net} onValueChange={(v) => set('net', v)} />
              </ReadField>
              <ReadField label="IVA" read={wasRead('vat', f.vat)}>
                <MoneyInput id="doc-vat" value={f.vat} onValueChange={(v) => set('vat', v)} />
              </ReadField>
              <ReadField label="Otros tributos" read={wasRead('otherTaxes', f.otherTaxes)}>
                <MoneyInput id="doc-other" value={f.otherTaxes} onValueChange={(v) => set('otherTaxes', v)} />
              </ReadField>
              <ReadField
                label="Total"
                read={wasRead('total', f.total)}
                error={f.total > 0 && !sumMatches ? `Neto + IVA + otros da ${money(f.net + f.vat + f.otherTaxes)}` : undefined}
              >
                <MoneyInput id="doc-total" value={f.total} onValueChange={(v) => set('total', v)} className="font-semibold" />
              </ReadField>
            </div>

            {credit && customer && (
              <div className="border-rule rounded-lg border p-3">
                <p className="mb-2 text-sm font-medium">¿A qué factura corresponde?</p>
                {customerInvoices.length === 0 ? (
                  <p className="text-muted text-sm">El cliente no tiene facturas pendientes: el crédito queda a su favor.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                    <Select id="credit-invoice" value={f.originalInvoiceId} onChange={(e) => set('originalInvoiceId', e.target.value)}>
                      <option value="">Ninguna: dejar a favor del cliente</option>
                      {customerInvoices.map(({ c, open }) => (
                        <option key={c.id} value={c.id}>
                          {documentLabel(c)} · {formatDate(c.date)} · pendiente {money(open)}
                        </option>
                      ))}
                    </Select>
                    {f.originalInvoiceId && (
                      <MoneyInput
                        id="credit-apply"
                        value={Math.min(f.applyAmount, f.total, originalOpen)}
                        onValueChange={(v) => set('applyAmount', v)}
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {extraction && (
              <p className="text-muted text-xs">
                CAE {f.cae} · Emisor CUIT {formatCuit(extraction.issuerCuit)} · Moneda: pesos
              </p>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}

function Sample({ icon, title, text, onClick }: { icon: ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="border-rule hover:bg-wash hover:border-brand-700 flex items-start gap-3 rounded-xl border p-3 text-left"
    >
      <span className="text-brand-800 mt-0.5">{icon}</span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="text-muted block text-xs">{text}</span>
      </span>
    </button>
  )
}

function ReadField({
  label,
  read,
  hint,
  error,
  className,
  children,
}: {
  label: string
  read?: boolean
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <Field
      className={className}
      hint={hint}
      error={error}
      label={
        <span className="flex items-center justify-between gap-2">
          {label}
          {read && (
            <span className="text-brand-700 flex items-center gap-1 text-[11px] font-normal">
              <CheckCircle2 size={12} /> leído
            </span>
          )}
        </span>
      }
    >
      {children}
    </Field>
  )
}
