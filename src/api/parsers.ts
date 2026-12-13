import type { Conversation } from '../types/conversation'
import type { Message, OldVersion } from '../types/message'
import type { PublicUser } from '../types/user'

type Shape<T> = { [K in keyof T]: T[K] extends number ? 'number' : 'string' }

function parserFor<T extends object>(shape: Shape<T>) {
  const keys = Object.keys(shape) as (keyof T)[]

  return (data: unknown): T => {
    if (typeof data !== 'object' || data === null) throw new TypeError('Expected an object')
    const record = data as T
    const parsed = {} as T

    for (const key of keys) {
      if (typeof record[key] !== shape[key]) throw new TypeError(`Invalid "${String(key)}"`)
      // Only known fields are copied, extra ones are dropped
      parsed[key] = record[key]
    }
    return parsed
  }
}

/** Leaves out invalid items: one bad record must not hide all the others. */
export function listOf<T>(parseItem: (data: unknown) => T) {
  return (data: unknown): T[] => {
    if (!Array.isArray(data)) throw new TypeError('Expected an array')
    const items: T[] = []
    let lastError: unknown
    data.forEach(item => {
      try {
        items.push(parseItem(item))
      } catch (error) {
        lastError = error
      }
    })
    if (items.length === data.length) return items
    // Nothing is usable: this is an error, not an empty list
    if (items.length === 0) throw lastError
    console.warn(`${data.length - items.length} invalid items left out. The last one:`, lastError)
    return items
  }
}

const parseConversationFields = parserFor<Omit<Conversation, 'lastMessage' | 'draft' | 'unreadCount'>>({
  id: 'number',
  recipientId: 'number',
  recipientNickname: 'string',
  senderId: 'number',
  senderNickname: 'string',
  lastMessageTimestamp: 'number',
})

const parseMessageFields = parserFor<Omit<Message, 'history'>>({
  id: 'number',
  conversationId: 'number',
  authorId: 'number',
  timestamp: 'number',
  body: 'string',
})

const parseHistory = listOf(parserFor<OldVersion>({ body: 'string', replacedAt: 'number' }))

export function parseMessage(data: unknown): Message {
  const message = parseMessageFields(data)
  const { history, isDeleted } = data as Partial<Message>
  if (isDeleted) return { ...message, isDeleted: true }
  return history ? { ...message, history: parseHistory(history) } : message
}

export function parseConversation(data: unknown): Conversation {
  const conversation = parseConversationFields(data)
  const { lastMessage, draft, unreadCount } = data as Partial<Conversation>
  return {
    ...conversation,
    lastMessage: lastMessage ? parseMessage(lastMessage) : null,
    draft: typeof draft === 'string' ? draft : '',
    unreadCount: typeof unreadCount === 'number' ? unreadCount : 0,
  }
}

export const parseUnread = parserFor<{ unreadCount: number }>({ unreadCount: 'number' })

export const parsePin = parserFor<{ conversationId: number }>({ conversationId: 'number' })

export const parseNickname = parserFor<{ contactId: number; nickname: string }>({
  contactId: 'number',
  nickname: 'string',
})

/** Users come with their token: leaving it out here is what keeps it private. */
export const parseUser = parserFor<PublicUser>({ id: 'number', nickname: 'string' })

export const parseCreated = parserFor<{ id: number }>({ id: 'number' })
