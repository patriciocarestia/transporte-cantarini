import { Fuel, Route, Truck, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card } from '../ui/ui'

const MODULES: Record<string, { title: string; icon: ReactNode; text: string; points: string[] }> = {
  viajes: {
    title: 'Viajes',
    icon: <Route size={28} />,
    text: 'Cada viaje con su cliente, origen, destino, camión, chofer y tarifa. Al facturarlo, pasa solo a la cuenta corriente.',
    points: ['Viajes por facturar', 'Rentabilidad por viaje y por cliente', 'Remitos y cartas de porte adjuntos'],
  },
  flota: {
    title: 'Flota',
    icon: <Truck size={28} />,
    text: 'Cada camión y acoplado con sus vencimientos y su historial de mantenimiento.',
    points: ['Aviso antes de que venzan VTV, seguro, RUTA y patente', 'Services y reparaciones', 'Kilómetros y costo por camión'],
  },
  choferes: {
    title: 'Choferes',
    icon: <UserRound size={28} />,
    text: 'Datos, documentación y vencimientos de cada chofer.',
    points: ['Licencia y LINTI con aviso de vencimiento', 'Adelantos y viáticos', 'Viajes realizados'],
  },
  gastos: {
    title: 'Gastos',
    icon: <Fuel size={28} />,
    text: 'Combustible, peajes, reparaciones y proveedores, asignados a cada camión o viaje.',
    points: ['Gasto por camión y por mes', 'Cuenta corriente de proveedores', 'Cruce con los viajes para ver el margen'],
  },
}

export function ComingSoon({ module }: { module: string }) {
  const m = MODULES[module]
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em]">{m.title}</h1>
      <Card className="p-8">
        <div className="bg-brand-50 text-brand-800 grid size-14 place-items-center rounded-2xl">{m.icon}</div>
        <p className="mt-5 max-w-xl text-lg">{m.text}</p>
        <ul className="text-muted mt-4 flex flex-col gap-1.5">
          {m.points.map((p) => (
            <li key={p} className="flex gap-2">
              <span className="text-brand-700">·</span>
              {p}
            </li>
          ))}
        </ul>
        <p className="bg-wash text-muted mt-8 rounded-lg p-4 text-sm">
          Este módulo es una idea para más adelante. Usa los mismos clientes y usuarios que cuentas corrientes, así los datos se cruzan
          solos.
        </p>
      </Card>
    </div>
  )
}
