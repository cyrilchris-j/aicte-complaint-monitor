import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

interface PwaContextValue {
  isOnline: boolean
  isInstalled: boolean
  canInstall: boolean
  isIosInstallable: boolean
  updateReady: boolean
  bannerDismissed: boolean
  swRegistered: boolean
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'ios' | 'unavailable'>
  applyUpdate: () => void
  dismissBanner: () => void
}

const PwaContext = createContext<PwaContextValue | null>(null)
const DISMISS_KEY = 'aicte-pwa-banner-dismissed-v1'

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

function detectIos(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [isInstalled, setIsInstalled] = useState(detectStandalone)
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null)
  const [swRegistered, setSwRegistered] = useState(false)
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })

  const isIosInstallable = useMemo(() => detectIos() && !isInstalled, [isInstalled])

  // Track online/offline & install events
  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    const onAppInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
    }

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onAppInstalled)

    const mql = window.matchMedia('(display-mode: standalone)')
    const onDisplayChange = (ev: MediaQueryListEvent) => setIsInstalled(ev.matches)
    mql.addEventListener('change', onDisplayChange)

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onAppInstalled)
      mql.removeEventListener('change', onDisplayChange)
    }
  }, [])

  // Register Service Worker & watch for updates
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return

    let refreshing = false
    const onControllerChange = () => {
      if (refreshing) return
      refreshing = true
      window.location.reload()
    }
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        setSwRegistered(true)
        if (reg.waiting) {
          setWaitingWorker(reg.waiting)
        }
        reg.addEventListener('updatefound', () => {
          const next = reg.installing
          if (!next) return
          next.addEventListener('statechange', () => {
            if (next.state === 'installed' && navigator.serviceWorker.controller) {
              setWaitingWorker(next)
            }
          })
        })
      })
      .catch(() => {
        // Ignore SW errors in restricted environments
      })

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
    }
  }, [])

  const promptInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null)
        setIsInstalled(true)
      }
      return choice.outcome
    }
    if (isIosInstallable) {
      return 'ios' as const
    }
    return 'unavailable' as const
  }, [deferredPrompt, isIosInstallable])

  const applyUpdate = useCallback(() => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' })
    } else {
      window.location.reload()
    }
  }, [waitingWorker])

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true)
    try {
      sessionStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo<PwaContextValue>(
    () => ({
      isOnline,
      isInstalled,
      canInstall: Boolean(deferredPrompt),
      isIosInstallable,
      updateReady: Boolean(waitingWorker),
      bannerDismissed,
      swRegistered,
      promptInstall,
      applyUpdate,
      dismissBanner,
    }),
    [
      isOnline,
      isInstalled,
      deferredPrompt,
      isIosInstallable,
      waitingWorker,
      bannerDismissed,
      swRegistered,
      promptInstall,
      applyUpdate,
      dismissBanner,
    ],
  )

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>
}

// oxlint-disable-next-line only-export-components
export function usePwa() {
  const ctx = useContext(PwaContext)
  if (!ctx) throw new Error('usePwa must be used within PwaProvider')
  return ctx
}
