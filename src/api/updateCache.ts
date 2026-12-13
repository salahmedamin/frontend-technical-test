import type { QueryClient, QueryKey } from '@tanstack/react-query'

/**
 * Changes what is in the cache, if there is something. A request on its way would
 * bring back the old data: it starts again.
 */
export function updateCache<T>(queryClient: QueryClient, queryKey: QueryKey, change: (data: T) => T) {
  queryClient.setQueryData<T>(queryKey, data => data && change(data))
  if (queryClient.isFetching({ queryKey, exact: true }) > 0) {
    void queryClient.invalidateQueries({ queryKey, exact: true })
  }
}
