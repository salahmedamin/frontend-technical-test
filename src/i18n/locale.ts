import { readCookie, writeCookie } from '../utils/cookies'
import { en } from './en'
import { fr } from './fr'

/** To add a language: add it here and to `LANGUAGES`. */
export const translations = { fr, en }
export type Locale = keyof typeof translations

/** Each one is written in its own language, for people who can't read the current one. */
export const LANGUAGES: Record<Locale, { name: string; hint: string }> = {
  fr: { name: 'Français', hint: 'Afficher l’application en français' },
  en: { name: 'English', hint: 'Show the app in English' },
}

export const DEFAULT_LOCALE: Locale = 'fr'

const isLocale = (value: string | undefined): value is Locale =>
  value !== undefined && Object.prototype.hasOwnProperty.call(translations, value)

/** The saved choice, or the browser's preferred language on a first visit. */
export function getRequestLocale(headers: {
  cookie?: string
  'accept-language'?: string
}): Locale {
  const saved = readCookie(headers.cookie, 'locale')
  if (isLocale(saved)) return saved

  // "en-GB,en;q=0.9,fr;q=0.8" lists languages with how much each one is preferred
  const preferred = (headers['accept-language'] ?? '')
    .split(',')
    .map(entry => {
      const [tag, quality] = entry.trim().split(';q=')
      return { language: tag.split('-')[0].toLowerCase(), quality: Number(quality ?? 1) }
    })
    .sort((a, b) => b.quality - a.quality)
    .map(({ language }) => language)
  return preferred.find(isLocale) ?? DEFAULT_LOCALE
}

/** A cookie, not localStorage: the server needs it to send the page in the right language. */
export const saveLocale = (locale: Locale) => writeCookie('locale', locale)
