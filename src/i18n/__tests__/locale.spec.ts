import { getRequestLocale } from '../locale'

describe('getRequestLocale', () => {
  it.each([
    ['the saved choice first', { cookie: 'a=1; locale=fr; b=2', 'accept-language': 'en' }, 'fr'],
    ['the browser language on a first visit', { 'accept-language': 'en-GB,en;q=0.9,fr;q=0.8' }, 'en'],
    ['the preferred one, in any order', { 'accept-language': 'en;q=0.5,fr-CA;q=0.9' }, 'fr'],
    ['the next one when the first is not supported', { 'accept-language': 'de,en;q=0.7' }, 'en'],
    ['French when nothing matches', { 'accept-language': 'de' }, 'fr'],
    ['French without any header', {}, 'fr'],
    ['never an unknown cookie value', { cookie: 'locale=constructor' }, 'fr'],
    ['never a cookie with a similar name', { cookie: 'mylocale=en' }, 'fr'],
  ])('uses %s', (_label, headers, expected) => {
    expect(getRequestLocale(headers)).toBe(expected)
  })
})
