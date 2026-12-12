import { useState } from 'react'
import { navigate, useCurrentUser } from '../app/context'
import { BusinessError, repo, useData, type NewSupplier } from '../data/repository'
import { localToday } from '../domain/dates'
import { formatCuit, isValidCuit } from '../domain/format'
import { SUPPLIER_CATEGORIES } from '../data/sampleSuppliers'
import type { Id, TaxCondition } from '../domain/types'
import { Button, Field, Input, Modal, Select, useToast } from '../ui/ui'

const PROVINCES = [
  'Buenos Aires',
  'CABA',
  'Catamarca',
  'Chaco',
  'Chubut',
  'Córdoba',
  'Corrientes',
  'Entre Ríos',
  'Formosa',
  'Jujuy',
  'La Pampa',
  'La Rioja',
  'Mendoza',
  'Misiones',
  'Neuquén',
  'Río Negro',
  'Salta',
  'San Juan',
  'San Luis',
  'Santa Cruz',
  'Santa Fe',
  'Santiago del Estero',
  'Tierra del Fuego',
  'Tucumán',
]

const TAX_CONDITIONS: TaxCondition[] = ['Responsable Inscripto', 'Monotributo', 'Exento', 'Consumidor Final']

export function CustomerForm({ id, supplier, onClose }: { id?: Id; supplier?: boolean; onClose: () => void }) {
  const d = useData()
  const me = useCurrentUser()
  const toast = useToast()
  const accounts = supplier ? d.suppliers : d.customers
  const existing = accounts.find((c) => c.id === id)
  const noun = supplier ? 'proveedor' : 'cliente'
  const [f, setF] = useState<NewSupplier>({
    category: SUPPLIER_CATEGORIES[0],
    ...(existing ?? {
      legalName: '',
      cuit: '',
      address: '',
      city: '',
      province: 'Santa Fe',
      phone: '',
      email: '',
      taxCondition: 'Responsable Inscripto',
      paymentTermDays: 30,
      createdOn: localToday(),
      active: true,
    }),
  })
  const [error, setError] = useState('')
  const set = <K extends keyof NewSupplier>(k: K, v: NewSupplier[K]) => setF((x) => ({ ...x, [k]: v }))
  const clean = f.cuit.replace(/\D/g, '')
  const other = clean.length === 11 ? accounts.find((c) => c.cuit === clean) : undefined
  const cuitError =
    clean.length === 11 && !isValidCuit(clean)
      ? 'El CUIT no es válido (revisá el último dígito)'
      : other && other.id !== id
        ? `Ya existe: ${other.legalName}`
        : undefined

  function save() {
    setError('')
    if (!f.legalName.trim()) return setError('Falta la razón social')
    if (clean.length !== 11 || cuitError) return setError(cuitError ?? 'El CUIT tiene que tener 11 dígitos')
    try {
      const { category, ...customer } = { ...f, cuit: clean }
      if (existing) {
        if (supplier) repo.updateSupplier(existing.id, { ...customer, category })
        else repo.updateCustomer(existing.id, customer)
        toast(`Datos del ${noun} actualizados`)
      } else {
        const created = supplier ? repo.createSupplier({ ...customer, category }) : repo.createCustomer(customer, me.id)
        toast(`${supplier ? 'Proveedor' : 'Cliente'} creado: ${created.legalName}`)
        navigate(`${supplier ? 'proveedores' : 'clientes'}/${created.id}`)
      }
      onClose()
    } catch (e) {
      setError(e instanceof BusinessError ? e.message : 'No se pudo guardar')
    }
  }

  return (
    <Modal
      onClose={onClose}
      title={`${existing ? 'Editar' : 'Nuevo'} ${noun}`}
      width="max-w-2xl"
      footer={
        <>
          {error && <span className="text-bad mr-auto text-sm">{error}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Razón social" className="sm:col-span-2">
          <Input id="customer-name" value={f.legalName} onChange={(e) => set('legalName', e.target.value)} />
        </Field>
        <Field label="CUIT" error={cuitError} hint={clean.length === 11 && !cuitError ? `✓ ${formatCuit(clean)}` : 'Con o sin guiones'}>
          <Input id="customer-cuit" inputMode="numeric" value={f.cuit} onChange={(e) => set('cuit', e.target.value)} className="num" />
        </Field>
        <Field label="Condición fiscal">
          <Select id="customer-tax" value={f.taxCondition} onChange={(e) => set('taxCondition', e.target.value as TaxCondition)}>
            {TAX_CONDITIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        {supplier && (
          <Field label="Rubro" className="sm:col-span-2">
            <Select id="supplier-category" value={f.category} onChange={(e) => set('category', e.target.value)}>
              {SUPPLIER_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Domicilio" className="sm:col-span-2">
          <Input id="customer-address" value={f.address} onChange={(e) => set('address', e.target.value)} />
        </Field>
        <Field label="Localidad">
          <Input id="customer-city" value={f.city} onChange={(e) => set('city', e.target.value)} />
        </Field>
        <Field label="Provincia">
          <Select id="customer-province" value={f.province} onChange={(e) => set('province', e.target.value)}>
            {PROVINCES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Teléfono">
          <Input id="customer-phone" type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
        </Field>
        <Field label="Mail">
          <Input id="customer-email" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
        <Field label="Plazo de pago habitual" hint="Se usa para calcular el vencimiento si la factura no lo trae">
          <Select id="customer-term" value={f.paymentTermDays} onChange={(e) => set('paymentTermDays', Number(e.target.value))}>
            {[0, 7, 15, 30, 45, 60, 90].map((n) => (
              <option key={n} value={n}>
                {n === 0 ? 'Contado' : `${n} días`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Estado">
          <Select id="customer-active" value={f.active ? '1' : '0'} onChange={(e) => set('active', e.target.value === '1')}>
            <option value="1">Activo</option>
            <option value="0">Inactivo</option>
          </Select>
        </Field>
      </div>
    </Modal>
  )
}
