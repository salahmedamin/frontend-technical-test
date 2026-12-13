const ONE_YEAR = 60 * 60 * 24 * 365

/** `cookies` is `document.cookie`, or the header of a request. */
export const readCookie = (cookies: string | undefined, name: string): string | undefined =>
  (cookies ?? '')
    .split('; ')
    .find(cookie => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1)

export const writeCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=${ONE_YEAR}; samesite=lax`
}
