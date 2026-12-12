import { useSyncExternalStore } from 'react'

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

let pending: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

function setPending(event: InstallPromptEvent | null) {
  pending = event
  listeners.forEach((fn) => fn())
}

export function setUpInstall() {
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    setPending(event as InstallPromptEvent)
  })
  addEventListener('appinstalled', () => setPending(null))
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
}

const isInstalled = () => matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true)
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function useInstall(): { kind: 'prompt'; install: () => void } | { kind: 'ios' } | null {
  const event = useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => pending,
  )
  if (isInstalled()) return null
  if (event)
    return {
      kind: 'prompt',
      install: () => {
        event.prompt()
        setPending(null)
      },
    }
  return isIos() ? { kind: 'ios' } : null
}
