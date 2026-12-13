import type { Conversation } from '../types/conversation'

/** The logged user can be either the sender or the recipient of a conversation. */
export function getOtherParticipant(conversation: Conversation, userId: number) {
  return conversation.senderId === userId
    ? { id: conversation.recipientId, nickname: conversation.recipientNickname }
    : { id: conversation.senderId, nickname: conversation.senderNickname }
}

/** Reads an id from the URL, which can contain anything. */
export function parseId(value: string | string[] | undefined): number | undefined {
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : undefined
}

/** Both groups keep their order. */
export const pinnedFirst = (conversations: Conversation[], pinnedIds: Set<number>) => [
  ...conversations.filter(({ id }) => pinnedIds.has(id)),
  ...conversations.filter(({ id }) => !pinnedIds.has(id)),
]

/** The date of the last message, or of the creation when nothing was said. */
export const getLastActivity = ({ lastMessage, lastMessageTimestamp }: Conversation) =>
  lastMessage?.timestamp ?? lastMessageTimestamp
