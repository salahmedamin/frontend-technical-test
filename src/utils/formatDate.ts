import { translations, type Locale } from '../i18n/locale'

const toDate = (timestampInSeconds: number) => new Date(timestampInSeconds * 1000)

const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

/** "14:45", in every language. */
export const formatTime = (timestamp: number, locale: string) =>
  toDate(timestamp).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })

/** Calendar days, not periods of 24 hours: 23:59 last night is already yesterday. */
function getDaysAgo(date: Date, now: Date): 0 | 1 | undefined {
  if (isSameDay(date, now)) return 0
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  return isSameDay(date, yesterday) ? 1 : undefined
}

function formatDate(date: Date, locale: string, now: Date, month: 'long' | 'short'): string {
  return date.toLocaleDateString(locale, {
    day: 'numeric',
    month,
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}

/** "Aujourd’hui", "Hier", "24 avril" this year, and "24 avril 2021" before. */
export function formatDay(timestamp: number, locale: string, now = new Date()): string {
  const date = toDate(timestamp)
  const daysAgo = getDaysAgo(date, now)
  if (daysAgo === undefined) return formatDate(date, locale, now, 'long')

  const label = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-daysAgo, 'day')
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1)
}

/** "14:45" today, "Hier, 14:45", then "24 avr." this year, and "24 avr. 2021" before. */
export function formatShortDate(timestamp: number, locale: string, now = new Date()): string {
  const date = toDate(timestamp)
  const daysAgo = getDaysAgo(date, now)

  if (daysAgo === undefined) return formatDate(date, locale, now, 'short')
  const time = formatTime(timestamp, locale)
  return daysAgo === 0 ? time : `${formatDay(timestamp, locale, now)}, ${time}`
}

const ONE_HOUR_MS = 60 * 60 * 1000

/**
 * As short as possible, for the conversation list: "14:45" within the last hour,
 * "il y a 3h" earlier today, "Hier", then "24 avr.", and "24 avr. 2021" over a year ago.
 */
export function formatListDate(timestamp: number, locale: Locale, now: Date): string {
  const date = toDate(timestamp)
  const daysAgo = getDaysAgo(date, now)
  if (daysAgo === 1) return formatDay(timestamp, locale, now)
  if (daysAgo === 0) {
    const hours = Math.floor((now.getTime() - date.getTime()) / ONE_HOUR_MS)
    return hours >= 1 ? translations[locale].hoursAgo(hours) : formatTime(timestamp, locale)
  }

  const oneYearAgo = new Date(now)
  oneYearAgo.setFullYear(now.getFullYear() - 1)
  return date.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: date < oneYearAgo ? 'numeric' : undefined,
  })
}

export const toIsoString = (timestamp: number) => toDate(timestamp).toISOString()
