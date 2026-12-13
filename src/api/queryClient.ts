import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './client'

const MAX_RETRIES = 2
const POLLING_MS = 10_000
const POLLING_AFTER_ERROR_MS = 30_000

/**
 * For when there is no live connection. Polling stops in background tabs, and slows down
 * during an outage to let the servers recover.
 */
export const pollingInterval = ({ state }: { state: { status: string } }) =>
  state.status === 'error' ? POLLING_AFTER_ERROR_MS : POLLING_MS

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) =>
          failureCount < MAX_RETRIES && error instanceof ApiError && error.isRetryable,
      },
      mutations: {
        // A failed POST may still have reached the server: retrying on our own
        // could send the same message twice, so the user decides.
        retry: false,
        // Offline, fails at once and lets the user try again. The default is to wait for
        // the connection, and would act long after the user has given up.
        networkMode: 'always',
      },
    },
  })
}
