import { createContext, useContext, useEffect, useState } from 'react'
import type { VoidableKind } from '../data/repository'
import type { Id, User } from '../domain/types'

export function useRoute(): string[] {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'inicio').split('/')
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onChange = () => {
      setRoute(read())
      document.getElementById('scroll-area')?.scrollTo(0, 0)
    }
    addEventListener('hashchange', onChange)
    return () => removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export const navigate = (route: string) => (location.hash = `#/${route}`)

const SESSION_KEY = 'tc-session'

export function readSession(): Id | null {
  try {
    return localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

export function saveSession(id: Id | null) {
  try {
    if (id) localStorage.setItem(SESSION_KEY, id)
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    return
  }
}

export const UserContext = createContext<User>({ id: '', name: '', email: '' })
export const useCurrentUser = () => useContext(UserContext)

export interface Actions {
  uploadDocument(opts?: { customerId?: Id }): void
  recordPayment(opts?: { customerId?: Id; documentId?: Id }): void
  voidRecord(kind: VoidableKind, id: Id): void
  viewDocument(id: Id): void
  newCustomer(): void
  editCustomer(id: Id): void
  recordBill(opts?: { supplierId?: Id }): void
  paySupplier(opts?: { supplierId?: Id; billId?: Id }): void
  newSupplier(): void
  editSupplier(id: Id): void
}

export const ActionsContext = createContext<Actions>(null as unknown as Actions)
export const useActions = () => useContext(ActionsContext)
