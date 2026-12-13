import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from '@tanstack/react-query'
import { useEffect } from 'react'
import type { Conversation } from '../types/conversation'
import type { Message } from '../types/message'
import { useIsPageVisible } from '../utils/useIsPageVisible'
import { request } from './client'
import { parseUnread } from './parsers'
import { updateCache } from './updateCache'

export function setUnreadCount(
  queryClient: QueryClient,
  userId: number,
  conversationId: number,
  unreadCount: number
) {
  updateCache<Conversation[]>(queryClient, ['conversations', userId], conversations =>
    conversations.map(item => (item.id === conversationId ? { ...item, unreadCount } : item))
  )
}

/**
 * Marks the open conversation as read, once its messages are there and the tab is visible.
 * If it fails, it is tried again when the messages are next refreshed.
 */
export function useMarkAsRead(
  conversationId: number,
  userId: number,
  unreadCount: number,
  { data: messages, dataUpdatedAt }: Pick<UseQueryResult<Message[]>, 'data' | 'dataUpdatedAt'>
) {
  const queryClient = useQueryClient()
  const isPageVisible = useIsPageVisible()

  const { mutate } = useMutation({
    // The last message received, rather than "all": another one may be on its way
    mutationFn: (messageId: number) =>
      request(`/reads/${conversationId}/${userId}`, {
        method: 'PUT',
        body: { messageId },
        parse: parseUnread,
      }),
    onSuccess: data => setUnreadCount(queryClient, userId, conversationId, data.unreadCount),
  })

  useEffect(() => {
    if (!isPageVisible || unreadCount === 0 || !messages?.length) return
    // Not always the last one on screen: these are sorted by date
    mutate(messages.reduce((last, { id }) => Math.max(last, id), 0))
  }, [mutate, isPageVisible, unreadCount, messages, dataUpdatedAt])
}
