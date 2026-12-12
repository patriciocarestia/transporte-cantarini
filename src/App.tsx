import {
  BarChart3,
  Building2,
  ChevronDown,
  Download,
  FileText,
  Fuel,
  Home,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  RotateCcw,
  Route,
  Search,
  Store,
  Truck,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ActionsContext,
  navigate,
  readSession,
  saveSession,
  useActions,
  useCurrentUser,
  useRoute,
  UserContext,
  type Actions,
} from './app/context'
import { useInstall } from './app/install'
import { repo, useData, type VoidableKind } from './data/repository'
import { formatCuit } from './domain/format'
import type { Id } from './domain/types'
import { CustomerForm } from './features/CustomerForm'
import { DocumentViewer } from './features/DocumentViewer'
import { RecordPayment } from './features/RecordPayment'
import { RecordBill } from './features/RecordBill'
import { PaySupplier } from './features/PaySupplier'
import { UploadDocument } from './features/UploadDocument'
import { VoidRecord } from './features/VoidRecord'
import { Aging } from './pages/Aging'
import { Collections } from './pages/Collections'
import { ComingSoon } from './pages/ComingSoon'
import { CustomerDetail } from './pages/CustomerDetail'
import { Customers } from './pages/Customers'
import { Dashboard } from './pages/Dashboard'
import { Documents } from './pages/Documents'
import { Payables } from './pages/Payables'
import { SupplierDetail } from './pages/SupplierDetail'
import { Suppliers } from './pages/Suppliers'
import { Logo } from './ui/Logo'
import { Button, cx, ToastProvider, useToast } from './ui/ui'

const NAV: { group: string; items: { route: string; label: string; icon: ReactNode; soon?: boolean }[] }[] = [
  { group: '', items: [{ route: 'inicio', label: 'Inicio', icon: <Home size={18} /> }] },
  {
    group: 'Nos deben',
    items: [
      { route: 'clientes', label: 'Clientes', icon: <Building2 size={18} /> },
      { route: 'comprobantes', label: 'Facturas y notas', icon: <FileText size={18} /> },
      { route: 'cobranzas', label: 'Cobranzas', icon: <Wallet size={18} /> },
      { route: 'antiguedad', label: 'Antigüedad de deuda', icon: <BarChart3 size={18} /> },
    ],
  },
  {
    group: 'Debemos',
    items: [
      { route: 'proveedores', label: 'Proveedores', icon: <Store size={18} /> },
      { route: 'pagos', label: 'Facturas a pagar', icon: <ReceiptText size={18} /> },
    ],
  },
  {
    group: 'Próximamente',
    items: [
      { route: 'viajes', label: 'Viajes', icon: <Route size={18} />, soon: true },
      { route: 'flota', label: 'Flota', icon: <Truck size={18} />, soon: true },
      { route: 'choferes', label: 'Choferes', icon: <UserRound size={18} />, soon: true },
      { route: 'gastos', label: 'Gastos', icon: <Fuel size={18} />, soon: true },
    ],
  },
]

export default function App() {
  const data = useData()
  const [userId, setUserId] = useState(readSession)
  const user = data.users.find((u) => u.id === userId)
  const signIn = (id: Id | null) => {
    saveSession(id)
    setUserId(id)
  }
  if (!user) return <Login onSignIn={signIn} />
  return (
    <UserContext.Provider value={user}>
      <ToastProvider>
        <ActionsProvider>
          <Shell onSignOut={() => signIn(null)} />
        </ActionsProvider>
      </ToastProvider>
    </UserContext.Provider>
  )
}

function Login({ onSignIn }: { onSignIn: (id: Id) => void }) {
  const { users } = useData()
  const [email, setEmail] = useState(users[0].email)
  const [password, setPassword] = useState('demo1234')
  const [error, setError] = useState('')
  const inputClass = 'min-h-11 rounded-lg border border-line px-3 focus:border-brand-700 focus:outline-none'
  return (
    <div className="relative grid min-h-full place-items-center overflow-hidden p-4 sm:p-6">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" fill="none" aria-hidden>
        <path d="M-120 860 C 260 840 300 520 640 470 S 1180 380 1560 60" className="stroke-brand-100/70" strokeWidth="190" />
        <path d="M-120 860 C 260 840 300 520 640 470 S 1180 380 1560 60" stroke="white" strokeWidth="7" strokeDasharray="52 40" />
      </svg>
      <div className="shadow-card relative w-full max-w-md rounded-3xl bg-white p-7 sm:p-10">
        <form
          className="w-full"
          onSubmit={(e) => {
            e.preventDefault()
            const u = users.find((x) => x.email === email.trim().toLowerCase())
            if (!u || password.length < 4) return setError('Mail o contraseña incorrectos')
            onSignIn(u.id)
          }}
        >
          <Logo className="mb-9 h-auto w-48" />
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Ingresar</h1>
          <p className="text-muted mt-1 text-sm">Cada persona entra con su propio usuario.</p>
          <div className="mt-8 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-muted text-[13px] font-medium">Mail</span>
              <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-muted text-[13px] font-medium">Contraseña</span>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            </label>
            {error && <p className="text-bad text-sm">{error}</p>}
            <Button variant="primary" type="submit" className="min-h-11">
              Entrar
            </Button>
          </div>
          <div className="bg-wash text-muted mt-8 rounded-lg p-3 text-xs">
            <b className="text-ink">Prototipo.</b> Probá con cualquiera de los tres usuarios de ejemplo:
            <div className="mt-2 flex flex-wrap gap-1.5">
              {users.map((u) => (
                <button
                  type="button"
                  key={u.id}
                  onClick={() => setEmail(u.email)}
                  className="border-rule hover:border-brand-700 rounded-md border bg-white px-2 py-1"
                >
                  {u.name}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

function Shell({ onSignOut }: { onSignOut: () => void }) {
  const route = useRoute()
  const [menuOpen, setMenuOpen] = useState(false)
  const routeKey = route.join('/')
  useEffect(() => setMenuOpen(false), [routeKey])

  const page = (() => {
    switch (route[0]) {
      case 'clientes':
        return route[1] ? <CustomerDetail id={route[1]} /> : <Customers />
      case 'comprobantes':
        return <Documents />
      case 'cobranzas':
        return <Collections />
      case 'antiguedad':
        return <Aging />
      case 'proveedores':
        return route[1] ? <SupplierDetail id={route[1]} /> : <Suppliers />
      case 'pagos':
        return <Payables />
      case 'viajes':
      case 'flota':
      case 'choferes':
      case 'gastos':
        return <ComingSoon module={route[0]} />
      default:
        return <Dashboard />
    }
  })()

  return (
    <div className="flex h-full">
      <aside
        className={cx(
          'no-print bg-canvas fixed inset-y-0 left-0 z-40 flex w-64 flex-col transition-transform lg:static lg:translate-x-0',
          menuOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full',
        )}
      >
        <div className="mb-5 flex h-20 shrink-0 items-center justify-between px-6">
          <Logo className="h-auto w-36" />
          <button className="text-muted -mr-2 rounded-lg p-2 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Cerrar menú">
            <X size={20} />
          </button>
        </div>
        <nav className="flex-1 [scrollbar-width:none] overflow-y-auto px-3">
          {NAV.map((g) => (
            <div key={g.group} className="mb-6">
              {g.group && <div className="text-muted mb-1.5 px-3 text-xs font-medium">{g.group}</div>}
              {g.items.map((it) => {
                const active = route[0] === it.route
                return (
                  <a
                    key={it.route}
                    href={`#/${it.route}`}
                    className={cx(
                      'flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm',
                      active
                        ? 'shadow-card text-brand-800 bg-white font-semibold'
                        : it.soon
                          ? 'text-muted/80 hover:text-ink hover:bg-white/60'
                          : 'text-ink/80 hover:text-ink font-medium hover:bg-white/60',
                    )}
                  >
                    {it.icon}
                    <span className="flex-1">{it.label}</span>
                  </a>
                )
              })}
            </div>
          ))}
        </nav>
        <UserMenu onSignOut={onSignOut} />
      </aside>
      {menuOpen && <div className="bg-ink/40 fixed inset-0 z-30 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <div id="scroll-area" className="print-full min-w-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto">
        <header className="no-print bg-canvas sticky top-0 z-20 px-4 lg:px-8">
          <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-3 lg:h-20">
            <button className="text-muted -ml-2 rounded-lg p-2 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Abrir menú">
              <Menu size={20} />
            </button>
            <CustomerSearch />
            {route[0] === 'proveedores' || route[0] === 'pagos' ? (
              <PayableActions supplierId={route[0] === 'proveedores' ? route[1] : undefined} />
            ) : (
              <QuickActions customerId={route[0] === 'clientes' ? route[1] : undefined} />
            )}
          </div>
        </header>
        <main id="main" className="print-full px-4 pt-2 pb-10 lg:px-8">
          <div className="mx-auto max-w-[1240px]">{page}</div>
        </main>
      </div>
    </div>
  )
}

function QuickActions({ customerId }: { customerId?: Id }) {
  const actions = useActions()
  return (
    <div className="flex shrink-0 gap-2">
      <Button icon={<FileText size={16} />} onClick={() => actions.uploadDocument({ customerId })} aria-label="Cargar factura emitida">
        <span className="hidden sm:inline">Cargar factura emitida</span>
      </Button>
      <Button variant="primary" icon={<Plus size={16} />} onClick={() => actions.recordPayment({ customerId })}>
        <span className="hidden sm:inline">Registrar cobro</span>
        <span className="sm:hidden">Cobro</span>
      </Button>
    </div>
  )
}

function PayableActions({ supplierId }: { supplierId?: Id }) {
  const actions = useActions()
  return (
    <div className="flex shrink-0 gap-2">
      <Button icon={<ReceiptText size={16} />} onClick={() => actions.recordBill({ supplierId })} aria-label="Cargar factura recibida">
        <span className="hidden sm:inline">Cargar factura recibida</span>
      </Button>
      <Button variant="primary" icon={<Plus size={16} />} onClick={() => actions.paySupplier({ supplierId })}>
        <span className="hidden sm:inline">Registrar pago</span>
        <span className="sm:hidden">Pago</span>
      </Button>
    </div>
  )
}

function UserMenu({ onSignOut }: { onSignOut: () => void }) {
  const [open, setOpen] = useState(false)
  const me = useCurrentUser()
  const toast = useToast()
  const install = useInstall()
  return (
    <div className="relative p-3">
      {open && (
        <div className="text-ink absolute right-3 bottom-full left-3 mb-2 overflow-hidden rounded-xl bg-white shadow-xl">
          {install && (
            <button
              className="border-rule hover:bg-wash flex w-full items-center gap-2 border-b px-4 py-3 text-left text-sm"
              onClick={() => {
                setOpen(false)
                if (install.kind === 'prompt') install.install()
                else toast('En Safari, tocá Compartir y después "Agregar a inicio".', 'info')
              }}
            >
              <Download size={16} /> Instalar app
            </button>
          )}
          <button
            className="hover:bg-wash flex w-full items-center gap-2 px-4 py-3 text-left text-sm"
            onClick={() => {
              repo.reset()
              setOpen(false)
              toast('Se restablecieron los datos de ejemplo')
            }}
          >
            <RotateCcw size={16} /> Restablecer datos de ejemplo
          </button>
          <button
            className="border-rule hover:bg-wash flex w-full items-center gap-2 border-t px-4 py-3 text-left text-sm"
            onClick={onSignOut}
          >
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      )}
      <button className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-white/60" onClick={() => setOpen(!open)}>
        <div className="bg-brand-800 grid size-9 place-items-center rounded-full text-sm font-semibold text-white">{me.name[0]}</div>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-sm font-medium">{me.name}</div>
          <div className="text-muted truncate text-xs">{me.email}</div>
        </div>
        <ChevronDown size={16} className={cx('text-muted transition-transform', open && 'rotate-180')} />
      </button>
    </div>
  )
}

function CustomerSearch() {
  const { customers, suppliers } = useData()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const digits = q.replace(/\D/g, '')
    return [
      ...customers.map((account) => ({ account, kind: 'Cliente', route: `clientes/${account.id}` })),
      ...suppliers.map((account) => ({ account, kind: 'Proveedor', route: `proveedores/${account.id}` })),
    ]
      .filter(({ account: a }) => a.legalName.toLowerCase().includes(q) || (digits.length >= 3 && a.cuit.includes(digits)))
      .slice(0, 7)
  }, [query, customers, suppliers])
  useEffect(() => {
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])
  const choose = (route: string) => {
    navigate(route)
    setQuery('')
    setOpen(false)
  }
  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      <Search size={17} className="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
      <input
        id="global-search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === 'Enter' && results[0] && choose(results[0].route)}
        placeholder="Buscar cliente o proveedor"
        className="shadow-card focus:border-brand-700 min-h-10 w-full max-w-md rounded-lg border border-transparent bg-white pr-3 pl-9 text-[15px] focus:outline-none"
      />
      {open && query && (
        <div className="border-rule absolute top-full left-0 z-30 mt-1 w-full max-w-md overflow-hidden rounded-xl border bg-white shadow-xl">
          {results.length === 0 && <div className="text-muted px-4 py-3 text-sm">Sin resultados</div>}
          {results.map(({ account, kind, route }) => (
            <button key={route} onClick={() => choose(route)} className="hover:bg-wash flex w-full flex-col px-4 py-2.5 text-left">
              <span className="text-sm font-medium">{account.legalName}</span>
              <span className="text-muted text-xs">
                {kind} · CUIT {formatCuit(account.cuit)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

type Dialog =
  | { kind: 'upload'; customerId?: Id }
  | { kind: 'payment'; customerId?: Id; documentId?: Id }
  | { kind: 'void'; target: VoidableKind; id: Id }
  | { kind: 'view'; id: Id }
  | { kind: 'customer'; id?: Id }
  | { kind: 'bill'; supplierId?: Id }
  | { kind: 'pay'; supplierId?: Id; billId?: Id }
  | { kind: 'supplier'; id?: Id }

function ActionsProvider({ children }: { children: ReactNode }) {
  const [dialogs, setDialogs] = useState<Dialog[]>([])
  const open = useCallback((d: Dialog) => setDialogs((s) => [...s, d]), [])
  const close = useCallback(() => setDialogs((s) => s.slice(0, -1)), [])
  const actions: Actions = useMemo(
    () => ({
      uploadDocument: (o) => open({ kind: 'upload', customerId: o?.customerId }),
      recordPayment: (o) => open({ kind: 'payment', ...o }),
      voidRecord: (target, id) => open({ kind: 'void', target, id }),
      viewDocument: (id) => open({ kind: 'view', id }),
      newCustomer: () => open({ kind: 'customer' }),
      editCustomer: (id) => open({ kind: 'customer', id }),
      recordBill: (o) => open({ kind: 'bill', ...o }),
      paySupplier: (o) => open({ kind: 'pay', ...o }),
      newSupplier: () => open({ kind: 'supplier' }),
      editSupplier: (id) => open({ kind: 'supplier', id }),
    }),
    [open],
  )
  const top = dialogs.at(-1)
  return (
    <ActionsContext.Provider value={actions}>
      {children}
      {top?.kind === 'upload' && <UploadDocument key={dialogs.length} customerId={top.customerId} onClose={close} />}
      {top?.kind === 'payment' && (
        <RecordPayment key={dialogs.length} customerId={top.customerId} documentId={top.documentId} onClose={close} />
      )}
      {top?.kind === 'void' && <VoidRecord key={dialogs.length} kind={top.target} id={top.id} onClose={close} />}
      {top?.kind === 'view' && <DocumentViewer key={dialogs.length} id={top.id} onClose={close} />}
      {top?.kind === 'customer' && <CustomerForm key={dialogs.length} id={top.id} onClose={close} />}
      {top?.kind === 'supplier' && <CustomerForm key={dialogs.length} id={top.id} supplier onClose={close} />}
      {top?.kind === 'bill' && <RecordBill key={dialogs.length} supplierId={top.supplierId} onClose={close} />}
      {top?.kind === 'pay' && <PaySupplier key={dialogs.length} supplierId={top.supplierId} billId={top.billId} onClose={close} />}
    </ActionsContext.Provider>
  )
}
