import {
  queryOptions,
  skipToken,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import type { Conversation } from '../types/conversation'
import type { Message } from '../types/message'
import { nowInSeconds } from '../utils/time'
import { ApiError, request } from './client'
import { listOf, parseCreated, parseMessage } from './parsers'
import { updateCache } from './updateCache'
import { useRefetchInterval } from './useRefetchInterval'

export const MAX_MESSAGE_LENGTH = 1000

const parseMessages = listOf(parseMessage)

const oldestFirst = (messages: Message[]) =>
  [...messages].sort((a, b) => a.timestamp - b.timestamp)

async function fetchMessages(conversationId: number, signal: AbortSignal): Promise<Message[]> {
  try {
    return await request(`/messages/${conversationId}`, { parse: parseMessages, signal })
  } catch (error) {
    // The API documents 404 as "No messages found"
    if (error instanceof ApiError && error.status === 404) return []
    throw error
  }
}

/** Stays idle while `conversationId` is undefined, e.g. before the router is ready. */
export const messagesQuery = (conversationId: number | undefined) =>
  queryOptions({
    queryKey: ['messages', conversationId],
    queryFn:
      conversationId === undefined
        ? skipToken
        : ({ signal }) => fetchMessages(conversationId, signal),
    select: oldestFirst,
  })

export const useMessages = (conversationId: number | undefined) => {
  const refetchInterval = useRefetchInterval()
  return useQuery({ ...messagesQuery(conversationId), refetchInterval })
}

/** A message that has just been sent or received, also shown in the list. */
export function addMessage(queryClient: QueryClient, userId: number, message: Message) {
  const { id, conversationId, authorId, timestamp } = message
  updateCache<Message[]>(queryClient, ['messages', conversationId], messages =>
    messages.some(item => item.id === id) ? messages : [...messages, message]
  )

  const listKey = ['conversations', userId]
  const conversations = queryClient.getQueryData<Conversation[]>(listKey)
  if (conversations?.some(item => item.id === conversationId)) {
    updateCache<Conversation[]>(queryClient, listKey, list =>
      list.map(item =>
        item.id === conversationId
          ? {
              ...item,
              lastMessage: message,
              lastMessageTimestamp: timestamp,
              // Unless the list already came with it
              unreadCount:
                authorId !== userId && id !== item.lastMessage?.id
                  ? item.unreadCount + 1
                  : item.unreadCount,
            }
          : item
      )
    )
  } else {
    // A new conversation, or one that comes back after a deletion
    void queryClient.invalidateQueries({ queryKey: listKey })
  }
}

/** A message that its author has changed, also in the list if it was the last one. */
export function replaceMessage(queryClient: QueryClient, userId: number, message: Message) {
  const { id, conversationId } = message
  updateCache<Message[]>(queryClient, ['messages', conversationId], messages =>
    messages.map(item => (item.id === id ? message : item))
  )
  updateCache<Conversation[]>(queryClient, ['conversations', userId], conversations =>
    conversations.map(item =>
      item.lastMessage?.id === id ? { ...item, lastMessage: message } : item
    )
  )
}

/** The server only accepts it from the author. */
export function useEditMessage(userId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: Pick<Message, 'id' | 'body'>) =>
      request(`/message/${id}?userId=${userId}`, {
        method: 'PUT',
        body: { body },
        parse: parseMessage,
      }),
    onSuccess: message => replaceMessage(queryClient, userId, message),
  })
}

/** For both people. They still see that there was a message. */
export function useDeleteMessage(userId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) =>
      request(`/message/${id}?userId=${userId}`, { method: 'DELETE', parse: parseMessage }),
    onSuccess: message => replaceMessage(queryClient, userId, message),
  })
}

export const sendMessageKey = (conversationId: number) => ['sendMessage', conversationId]

/** A message that the server hasn't confirmed. */
export interface OutgoingMessage {
  id: number
  body: string
  isFailed: boolean
}

/**
 * Outgoing messages are kept apart from the fetched ones, so polling can't
 * erase them and a failed one stays available until it is retried or deleted.
 */
export function useSendMessage(conversationId: number, authorId: number) {
  const queryClient = useQueryClient()
  const mutationKey = sendMessageKey(conversationId)

  const { mutate: send } = useMutation({
    mutationKey,
    // One at a time, so messages arrive in the order they were written
    scope: { id: mutationKey.join('-') },
    // Failed messages must not be garbage collected
    gcTime: Infinity,

    mutationFn: async (body: string): Promise<Message> => {
      // Unlike what the Swagger says, the mock API needs conversationId and
      // authorId in the body: without them the message is saved but never listed.
      const message = { conversationId, authorId, body, timestamp: nowInSeconds() }
      const { id } = await request(`/messages/${conversationId}`, {
        method: 'POST',
        body: message,
        parse: parseCreated,
      })
      return { ...message, id }
    },

    onSuccess: message => addMessage(queryClient, authorId, message),

    onError: () => {
      // The message may have been saved before the connection dropped
      void queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
      void queryClient.invalidateQueries({ queryKey: ['conversations', authorId] })
    },
  })

  const outgoing = useMutationState({
    filters: {
      mutationKey,
      predicate: ({ state }) => state.status === 'pending' || state.status === 'error',
    },
    select: ({ mutationId, state }): OutgoingMessage => ({
      id: mutationId,
      body: state.variables as string,
      isFailed: state.status === 'error',
    }),
  })

  const discard = (id: number) => {
    const cache = queryClient.getMutationCache()
    const mutation = cache.getAll().find(({ mutationId }) => mutationId === id)
    if (mutation) cache.remove(mutation)
  }

  const retry = ({ id, body }: OutgoingMessage) => {
    discard(id)
    send(body)
  }

  return { send, retry, discard, outgoing }
}
