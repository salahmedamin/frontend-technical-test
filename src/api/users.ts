import { keepPreviousData, queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import type { PublicUser } from '../types/user'
import { request } from './client'
import { listOf, parseUser } from './parsers'

const parseUsers = listOf(parseUser)

/** Server side only: this response contains every user's token. */
export const fetchUsersFromApi = () => request('/users', { parse: parseUsers })

/** Asked to our own server too, rather than loading everyone to find one name. */
export const fetchCurrentUser = () => request('/api/me', { parse: parseUser, baseUrl: '' })

export const useCurrentUser = () =>
  useQuery({ queryKey: ['me'], queryFn: fetchCurrentUser, staleTime: Infinity })

export const usersQuery = () =>
  queryOptions({
    queryKey: ['users'],
    // Goes through our own server, which removes the tokens
    queryFn: ({ signal }) => request('/api/users', { parse: parseUsers, signal, baseUrl: '' }),
  })

export const useUsers = () => useQuery(usersQuery())

export interface UserSearchResult {
  users: PublicUser[]
  hasMore: boolean
}

function parseSearchResult(data: unknown): UserSearchResult {
  const { users, hasMore } = data as Record<keyof UserSearchResult, unknown>
  return { users: parseUsers(users), hasMore: hasMore === true }
}

/** Also finds people by the nickname given to them. Idle while `search` is empty. */
export const useUserSearch = (search: string) =>
  useQuery({
    queryKey: ['users', 'search', search],
    queryFn:
      search === ''
        ? skipToken
        : ({ signal }) =>
            request(`/api/users/search?q=${encodeURIComponent(search)}`, {
              parse: parseSearchResult,
              signal,
              baseUrl: '',
            }),
    // The previous results stay while typing, instead of flashing
    placeholderData: keepPreviousData,
  })
