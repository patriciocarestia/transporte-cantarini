// Amounts are in cents; dates are local YYYY-MM-DD strings.
export type Id = string

export interface Audit {
  createdBy: Id
  createdAt: string
  voided?: { by: Id; at: string; reason: string }
}

export type TaxCondition = 'Responsable Inscripto' | 'Monotributo' | 'Exento' | 'Consumidor Final'

export interface Customer {
  id: Id
  code: string
  legalName: string
  cuit: string
  address: string
  city: string
  province: string
  phone: string
  email: string
  taxCondition: TaxCondition
  paymentTermDays: number
  createdOn: string
  active: boolean
}

export type DocType = 'FA' | 'FB' | 'NDA' | 'NDB' | 'NCA' | 'NCB' | 'FC' | 'NCC' | 'OB'

export interface Allocation {
  documentId: Id
  amount: number
}

export interface Document {
  id: Id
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
  cae?: string
  pdf?: string
  allocations?: Allocation[]
  audit: Audit
}

export type PaymentMethod = 'transfer' | 'check' | 'cash' | 'other'
export type WithholdingType = 'income' | 'vat' | 'grossIncome' | 'social' | 'other'

export type ReceiptLine =
  | {
      id: Id
      kind: 'payment'
      method: PaymentMethod
      amount: number
      account?: string
      reference?: string
    }
  | {
      id: Id
      kind: 'withholding'
      withholding: WithholdingType
      amount: number
      certificate?: string
      regime?: string
      jurisdiction?: string
    }
export interface Receipt {
  id: Id
  customerId: Id
  number: number
  date: string
  lines: ReceiptLine[]
  allocations: Allocation[]
  notes?: string
  attachment?: string
  audit: Audit
}

export interface User {
  id: Id
  name: string
  email: string
}

export interface Supplier extends Customer {
  category: string
}

export type Bill = Omit<Document, 'customerId' | 'cae'> & { supplierId: Id }
export type SupplierPayment = Omit<Receipt, 'customerId'> & { supplierId: Id }

export interface Book {
  customers: Customer[]
  documents: Document[]
  receipts: Receipt[]
}

export interface Data extends Book {
  suppliers: Supplier[]
  bills: Bill[]
  supplierPayments: SupplierPayment[]
  users: User[]
}
