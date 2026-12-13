import { readCookie, writeCookie } from './cookies'

/** `system` follows the settings of the device, and is the default. */
export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

/** `cookies` is `document.cookie`, or the header of a request. */
export function readTheme(cookies: string | undefined): Theme {
  const saved = readCookie(cookies, 'theme')
  return THEMES.find(theme => theme === saved) ?? 'system'
}

/** In a cookie, so that the server sends the page with the right colours. */
export function saveTheme(theme: Theme) {
  writeCookie('theme', theme)
  document.documentElement.dataset.theme = theme
}

/** From what is on screen now, which can come from the system. */
export function switchTheme() {
  const theme = readTheme(document.cookie)
  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  saveTheme(isDark ? 'light' : 'dark')
}
