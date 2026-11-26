import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type TextScale = 'sm' | 'md' | 'lg'
export type AppLang = 'en' | 'hi'

interface PreferencesValue {
  textScale: TextScale
  lang: AppLang
  setTextScale: (scale: TextScale) => void
  toggleLang: () => void
  setLang: (lang: AppLang) => void
  t: (en: string, hi: string) => string
}

const PreferencesContext = createContext<PreferencesValue | null>(null)
const PREF_KEY = 'aicte-preferences-v1'

const SCALE_PX: Record<TextScale, string> = {
  sm: '14.5px',
  md: '16px',
  lg: '17.5px',
}

function loadPrefs(): { textScale: TextScale; lang: AppLang } {
  try {
    const raw = localStorage.getItem(PREF_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{ textScale: TextScale; lang: AppLang }>
      return {
        textScale: parsed.textScale === 'sm' || parsed.textScale === 'lg' ? parsed.textScale : 'md',
        lang: parsed.lang === 'hi' ? 'hi' : 'en',
      }
    }
  } catch {
    /* ignore */
  }
  return { textScale: 'md', lang: 'en' }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(loadPrefs)

  useEffect(() => {
    document.documentElement.style.fontSize = SCALE_PX[prefs.textScale]
    document.documentElement.lang = prefs.lang === 'hi' ? 'hi' : 'en'
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs))
    } catch {
      /* ignore */
    }
  }, [prefs])

  const setTextScale = useCallback((textScale: TextScale) => {
    setPrefs((prev) => ({ ...prev, textScale }))
  }, [])

  const setLang = useCallback((lang: AppLang) => {
    setPrefs((prev) => ({ ...prev, lang }))
  }, [])

  const toggleLang = useCallback(() => {
    setPrefs((prev) => ({ ...prev, lang: prev.lang === 'en' ? 'hi' : 'en' }))
  }, [])

  const t = useCallback(
    (en: string, hi: string) => (prefs.lang === 'hi' ? hi : en),
    [prefs.lang],
  )

  const value = useMemo<PreferencesValue>(
    () => ({
      textScale: prefs.textScale,
      lang: prefs.lang,
      setTextScale,
      setLang,
      toggleLang,
      t,
    }),
    [prefs.textScale, prefs.lang, setTextScale, setLang, toggleLang, t],
  )

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

// oxlint-disable-next-line only-export-components
export function usePreferences() {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider')
  return ctx
}
