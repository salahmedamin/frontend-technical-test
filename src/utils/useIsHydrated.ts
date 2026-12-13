import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}

/**
 * False on the server and while React takes over its HTML, then true. For what only
 * the browser knows, such as the user's time zone.
 */
export const useIsHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
