import { createContext, useContext } from 'react'
import type { Conversation } from '../types/conversation'
import type { Nicknames } from './nicknames'

/**
 * What the server loads to send a page that already shows the list. It isn't put in
 * TanStack Query's cache: the conversations are incomplete, and other components
 * need all of them, for example to know that a conversation doesn't exist.
 */
export interface InitialData {
  /** Only the first rows of the list. Undefined if the API was too slow, or down. */
  conversations?: Conversation[]
  nicknames?: Nicknames
  pinnedIds: number[]
}

export const InitialDataContext = createContext<InitialData>({ pinnedIds: [] })

export const useInitialData = () => useContext(InitialDataContext)
