import { Paperclip } from 'lucide-react'
import { useState } from 'react'
import { useActions, useCurrentUser } from '../app/context'
import { BusinessError, repo, useData } from '../data/repository'
import { addDays, localToday } from '../domain/dates'
import { money } from '../domain/format'
import { DOC_TYPE_NAME, documentLabel, isCredit } from '../domain/ledger'
import { billsConflict } from '../domain/payables'
import type { DocType, Id } from '../domain/types'
import { Button, Field, Input, Modal, MoneyInput, Select, useToast } from '../ui/ui'

const BILL_TYPES: DocType[] = ['FA', 'FB', 'FC', 'NDA', 'NCA', 'NCB', 'NCC']
const onlyDigits = (s: string, max: number) => s.replace(/\D/g, '').slice(0, max)

export function RecordBill({ supplierId: preset, onClose }: { supplierId?: Id; onClose: () => void }) {
  const d = useData()
  const me = useCurrentUser()
  const toast = useToast()
  const actions = useActions()
  const today = localToday()
  const typeFor = (id: Id): DocType => (d.suppliers.find((s) => s.id === id)?.taxCondition === 'Monotributo' ? 'FC' : 'FA')
  const [supplierId, setSupplierId] = useState(preset ?? '')
  const [type, setType] = useState<DocType>(typeFor(preset ?? ''))
  const [pointOfSale, setPointOfSale] = useState('')
  const [number, setNumber] = useState('')
  const [date, setDate] = useState(today)
  const [customDueDate, setCustomDueDate] = useState('')
  const [total, setTotal] = useState(0)
  const [customVat, setCustomVat] = useState<number | null>(null)
  const [pdf, setPdf] = useState('')
  const [error, setError] = useState('')

  const supplier = d.suppliers.find((s) => s.id === supplierId)
  const credit = isCredit(type)
  const hasVat = type.endsWith('A')
  const vat = hasVat ? (customVat ?? total - Math.round(total / 1.21)) : 0
  const dueDate = credit ? date : customDueDate || addDays(date, supplier?.paymentTermDays ?? 30)
  const key = { supplierId, type, pointOfSale: Number(pointOfSale), number: Number(number) }
  const duplicate = !!supplier && !!key.number && billsConflict(d.bills, key)

  function save() {
    setError('')
    if (!supplier) return setError('Elegí el proveedor')
    if (!key.pointOfSale || !key.number) return setError('Falta el número de la factura')
    if (total <= 0) return setError('Falta el total')
    if (vat >= total) return setError('El IVA no puede ser mayor al total')
    if (dueDate < date) return setError('El vencimiento no puede ser anterior a la fecha')
    try {
      const bill = repo.createBill({ ...key, date, dueDate, net: total - vat, vat, otherTaxes: 0, total, pdf: pdf || undefined }, me.id)
      toast(`${documentLabel(bill)} de ${supplier.legalName} cargada: ${money(total)}`)
      onClose()
    } catch (e) {
      setError(e instanceof BusinessError ? e.message : 'No se pudo guardar')
    }
  }

  return (
    <Modal
      onClose={onClose}
      title="Cargar factura recibida"
      subtitle="Una factura o nota de crédito que nos hizo un proveedor."
      footer={
        <>
          {error && <span className="text-bad mr-auto text-sm">{error}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={duplicate}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Proveedor">
            <Select
              id="bill-supplier"
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value)
                setType(typeFor(e.target.value))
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
          {!supplier && (
            <button
              className="text-brand-800 mt-1.5 text-sm hover:underline"
              onClick={() => {
                onClose()
                actions.newSupplier()
              }}
            >
              No está en la lista: crear proveedor
            </button>
          )}
        </div>
        <Field label="Tipo">
          <Select id="bill-type" value={type} onChange={(e) => setType(e.target.value as DocType)}>
            {BILL_TYPES.map((t) => (
              <option key={t} value={t}>
                {DOC_TYPE_NAME[t]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
          <Field label="Pto. venta">
            <Input
              id="bill-pos"
              inputMode="numeric"
              placeholder="0001"
              className="num"
              value={pointOfSale}
              onChange={(e) => setPointOfSale(onlyDigits(e.target.value, 5))}
            />
          </Field>
          <Field label="Número" error={duplicate ? 'Ya está cargada' : undefined}>
            <Input
              id="bill-number"
              inputMode="numeric"
              placeholder="00001234"
              className="num"
              value={number}
              onChange={(e) => setNumber(onlyDigits(e.target.value, 8))}
            />
          </Field>
        </div>
        <Field label="Fecha de la factura">
          <Input id="bill-date" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </Field>
        {!credit && (
          <Field
            label="Vencimiento"
            hint={supplier && !customDueDate ? `Según el plazo habitual: ${supplier.paymentTermDays} días` : undefined}
          >
            <Input id="bill-due" type="date" value={dueDate} min={date} onChange={(e) => setCustomDueDate(e.target.value)} />
          </Field>
        )}
        <Field label="Total" className={credit ? 'sm:col-start-1' : undefined}>
          <MoneyInput id="bill-total" value={total} onValueChange={setTotal} />
        </Field>
        {hasVat && (
          <Field label="IVA incluido" hint={customVat === null ? 'Calculado al 21%. Corregilo si es otro.' : undefined}>
            <MoneyInput id="bill-vat" value={vat} onValueChange={(v) => v !== vat && setCustomVat(v)} />
          </Field>
        )}
        <label className="border-line text-muted hover:bg-wash flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm sm:col-span-2">
          <Paperclip size={15} /> <span className="truncate">{pdf || 'Adjuntar el PDF (opcional)'}</span>
          <input id="bill-pdf" type="file" accept="application/pdf" hidden onChange={(e) => setPdf(e.target.files?.[0]?.name ?? '')} />
        </label>
        {credit && (
          <p className="text-muted text-sm sm:col-span-2">Se descuenta sola de la factura más vieja que le debemos a este proveedor.</p>
        )}
      </div>
    </Modal>
  )
}
