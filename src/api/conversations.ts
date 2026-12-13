import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import type { Conversation } from '../types/conversation'
import type { Message } from '../types/message'
import type { PublicUser } from '../types/user'
import { getLastActivity } from '../utils/conversation'
import { nowInSeconds } from '../utils/time'
import { ApiError, request } from './client'
import { messagesQuery, sendMessageKey } from './messages'
import { listOf, parseConversation, parseCreated } from './parsers'
import { useRefetchInterval } from './useRefetchInterval'
import { fetchCurrentUser } from './users'

const parseConversations = listOf(parseConversation)

export const newestFirst = (conversations: Conversation[]) =>
  [...conversations].sort((a, b) => getLastActivity(b) - getLastActivity(a))

export async function fetchConversations(
  userId: number,
  signal: AbortSignal
): Promise<Conversation[]> {
  try {
    return await request(`/conversations/${userId}`, { parse: parseConversations, signal })
  } catch (error) {
    // The API documents 404 as "No conversations found"
    if (error instanceof ApiError && error.status === 404) return []
    throw error
  }
}

export const conversationsQuery = (userId: number) =>
  queryOptions({
    queryKey: ['conversations', userId],
    queryFn: async ({ signal, client, queryKey }) => {
      const conversations = await fetchConversations(userId, signal)
      refreshChanged(client, client.getQueryData<Conversation[]>(queryKey), conversations)
      return conversations
    },
    select: newestFirst,
  })

/** Changes when the message is edited or deleted. */
const getVersion = ({ id, history = [], isDeleted }: Message) =>
  `${id}-${isDeleted ? 'deleted' : history.length}`

/**
 * Where something was said since the last time, the messages we have are out of date.
 * Only matters without a live connection, which brings them one by one.
 */
function refreshChanged(client: QueryClient, before: Conversation[] = [], now: Conversation[]) {
  const previous = new Map(
    before.map(({ id, lastMessage }) => [id, lastMessage && getVersion(lastMessage)])
  )
  now.forEach(({ id, lastMessage }) => {
    if (!lastMessage || getVersion(lastMessage) === previous.get(id)) return
    const { queryKey } = messagesQuery(id)
    const isKnown = client
      .getQueryData(queryKey)
      ?.some(message => getVersion(message) === getVersion(lastMessage))
    // Only the open conversation loads again now, the others when they are opened
    if (!isKnown) void client.invalidateQueries({ queryKey })
  })
}

export const useConversations = (userId: number) => {
  const refetchInterval = useRefetchInterval()
  return useQuery({ ...conversationsQuery(userId), refetchInterval })
}

export function useCreateConversation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (recipient: PublicUser): Promise<Conversation> => {
      // The API stores both nicknames in the conversation
      const sender = await fetchCurrentUser()
      const conversation = {
        senderId: sender.id,
        senderNickname: sender.nickname,
        recipientId: recipient.id,
        recipientNickname: recipient.nickname,
        lastMessageTimestamp: nowInSeconds(),
      }
      const { id } = await request(`/conversations/${sender.id}`, {
        method: 'POST',
        body: conversation,
        parse: parseCreated,
      })
      return { ...conversation, id, lastMessage: null, draft: '', unreadCount: 0 }
    },
    onSuccess: async conversation => {
      const { queryKey } = conversationsQuery(conversation.senderId)
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, (conversations = []) =>
        conversations.some(({ id }) => id === conversation.id)
          ? conversations
          : [...conversations, conversation]
      )
      void queryClient.invalidateQueries({ queryKey })
    },
  })
}

/** Only for the logged user: the other person keeps the conversation. */
export function useDeleteConversation(userId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: number) => {
      try {
        await request(`/conversation/${id}?userId=${userId}`, {
          method: 'DELETE',
          parse: () => undefined,
        })
      } catch (error) {
        // Already deleted, in another tab for example: that is what we wanted
        if (!(error instanceof ApiError && error.status === 404)) throw error
      }
    },
    onSuccess: async (_data, id) => {
      const { queryKey } = conversationsQuery(userId)
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, conversations =>
        conversations?.filter(conversation => conversation.id !== id)
      )
      queryClient.removeQueries({ queryKey: messagesQuery(id).queryKey })
      // It comes back if the other person writes: nothing unsent must be left
      const mutations = queryClient.getMutationCache()
      mutations.findAll({ mutationKey: sendMessageKey(id) }).forEach(item => mutations.remove(item))
      void queryClient.invalidateQueries({ queryKey })
    },
  })
}
