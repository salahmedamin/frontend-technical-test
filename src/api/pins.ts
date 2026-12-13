import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { request } from './client'
import { useInitialData } from './initialData'
import { listOf, parsePin } from './parsers'

const parsePins = (data: unknown) => listOf(parsePin)(data).map(pin => pin.conversationId)

export const fetchPins = (userId: number, signal?: AbortSignal) =>
  request(`/pins/${userId}`, { parse: parsePins, signal })

const pinsQuery = (userId: number) =>
  queryOptions({
    queryKey: ['pins', userId],
    queryFn: ({ signal }) => fetchPins(userId, signal),
  })

/** Loaded once, then changed at once on screen and saved by the server. */
export function usePins(userId: number) {
  const queryClient = useQueryClient()
  const initial = useInitialData()
  const { data } = useQuery(pinsQuery(userId))
  const ids = data ?? initial.pinnedIds
  const pinnedIds = useMemo(() => new Set(ids), [ids])
  const { queryKey } = pinsQuery(userId)

  const { mutate } = useMutation({
    // One at a time, so the last click wins
    scope: { id: `pins-${userId}` },
    mutationFn: ({ id, isPinned }: { id: number; isPinned: boolean }) =>
      request(`/pins/${userId}/${id}`, {
        method: isPinned ? 'PUT' : 'DELETE',
        parse: () => undefined,
      }),
    onMutate: async ({ id, isPinned }) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, (current = ids) => {
        const others = current.filter(other => other !== id)
        return isPinned ? [...others, id] : others
      })
    },
    // Also puts the list back in order if it could not be saved
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })

  return { pinnedIds, togglePin: (id: number) => mutate({ id, isPinned: !pinnedIds.has(id) }) }
}
