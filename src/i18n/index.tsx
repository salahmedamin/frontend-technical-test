import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Translations } from './fr'
import { DEFAULT_LOCALE, saveLocale, translations, type Locale } from './locale'

export { LANGUAGES, type Locale } from './locale'
export type { Translations }

interface I18n {
  locale: Locale
  t: Translations
  setLocale: (locale: Locale) => void
}

const I18nContext = createContext<I18n>({
  locale: DEFAULT_LOCALE,
  t: translations[DEFAULT_LOCALE],
  setLocale: () => {},
})

export const useI18n = () => useContext(I18nContext)

interface I18nProviderProps {
  /** Chosen by the server for the first page. */
  initialLocale?: Locale
  children: ReactNode
}

export function I18nProvider({ initialLocale = DEFAULT_LOCALE, children }: I18nProviderProps) {
  const [locale, setLocale] = useState(initialLocale)

  // Screen readers use it to choose the right voice
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const value = useMemo(
    () => ({
      locale,
      t: translations[locale],
      setLocale: (next: Locale) => {
        saveLocale(next)
        setLocale(next)
      },
    }),
    [locale]
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
