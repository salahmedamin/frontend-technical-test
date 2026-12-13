import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PublicUser } from '../types/user'
import { request } from './client'
import { useInitialData } from './initialData'
import { listOf, parseNickname } from './parsers'

export const MAX_NICKNAME_LENGTH = 40

/** Nicknames by user id. */
export type Nicknames = Record<number, string>

const parseNicknames = (data: unknown): Nicknames =>
  Object.fromEntries(
    listOf(parseNickname)(data).map(({ contactId, nickname }) => [contactId, nickname])
  )

export const fetchNicknames = (userId: number, signal?: AbortSignal) =>
  request(`/nicknames/${userId}`, { parse: parseNicknames, signal })

const nicknamesQuery = (userId: number) =>
  queryOptions({
    queryKey: ['nicknames', userId],
    queryFn: ({ signal }) => fetchNicknames(userId, signal),
  })

/**
 * Names that the logged user gives to others, and is the only one to see. If they
 * can't be loaded, the real names show: that is not worth an error message.
 */
export function useNicknames(userId: number) {
  const initial = useInitialData()
  const { data } = useQuery(nicknamesQuery(userId))
  const nicknames = data ?? initial.nicknames ?? {}

  return {
    getNickname: (id: number): string | undefined => nicknames[id],
    getName: (user: PublicUser) => nicknames[user.id] ?? user.nickname,
  }
}

/** An empty nickname brings the real name back. */
export function useSetNickname(userId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ contactId, nickname }: { contactId: number; nickname: string }) =>
      request(`/nicknames/${userId}/${contactId}`, {
        method: 'PUT',
        body: { nickname },
        parse: () => undefined,
      }),
    onSuccess: async (_data, { contactId, nickname }) => {
      const { queryKey } = nicknamesQuery(userId)
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, (current = {}) => {
        const { [contactId]: _previous, ...others } = current
        return nickname === '' ? others : { ...others, [contactId]: nickname }
      })
      void queryClient.invalidateQueries({ queryKey })
      // The server also searches in the nicknames
      void queryClient.invalidateQueries({ queryKey: ['users', 'search'] })
    },
  })
}
