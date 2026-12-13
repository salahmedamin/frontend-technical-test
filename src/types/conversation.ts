import type { Message } from './message'

export interface Conversation {
  id: number
  recipientId: number
  recipientNickname: string
  senderId: number
  senderNickname: string,
  lastMessageTimestamp: number,
  /** Null when nothing was said yet. */
  lastMessage: Message | null
  /** What the logged user started to write. Empty when there is nothing. */
  draft: string
  /** How many messages of the other person the logged user hasn't seen. */
  unreadCount: number
}
