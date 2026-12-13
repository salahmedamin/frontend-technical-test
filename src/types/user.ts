export interface User {
  id: number
  nickname: string
  token: string
}

/** What the browser is allowed to know about a user. */
export type PublicUser = Omit<User, 'token'>
