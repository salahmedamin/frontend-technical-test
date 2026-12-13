import type { User } from '../types/user'
import { parseId } from './conversation'
import { readCookie, writeCookie } from './cookies'

const COOKIE = 'user'

// Default way to use a logged user
// Feel free to update the user ID for your tests
// or enhance it with better data source, or better user management
const DEFAULT_USER_ID: User['id'] = 1

/**
 * There is no real login: a cookie says who to be, to try the app as someone else.
 * `cookies` is `document.cookie`, or the header of a request.
 */
export const getLoggedUserId = (cookies?: string): User['id'] =>
  parseId(readCookie(cookies, COOKIE)) ?? DEFAULT_USER_ID

/** Loads the page again, so that nothing is left of the previous account. */
export function switchAccount(id: User['id']) {
  writeCookie(COOKIE, String(id))
  window.location.assign('/')
}
