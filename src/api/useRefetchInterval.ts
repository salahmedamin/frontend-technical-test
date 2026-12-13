import { createContext, useContext } from 'react'
import { pollingInterval } from './queryClient'

/** Safety net: a live connection can break without the browser noticing. */
const POLLING_WHEN_LIVE_MS = 60_000

/** Whether messages arrive by themselves. Provided by LiveProvider. */
export const ConnectionContext = createContext(false)

/** Without a live connection, the app asks for news at regular intervals instead. */
export function useRefetchInterval() {
  return useContext(ConnectionContext) ? POLLING_WHEN_LIVE_MS : pollingInterval
}
