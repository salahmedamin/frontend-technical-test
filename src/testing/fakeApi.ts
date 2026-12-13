import type { Conversation } from '../types/conversation'
import type { Message } from '../types/message'
import { FakeSocket } from './fakeSocket'

const toResponse = (data: unknown, status = 200) => ({
  ok: status < 400,
  status,
  text: async () => JSON.stringify(data),
})

/** An in-memory version of the API, which can be broken on demand. */
export function installFakeApi() {
  const conversations: Omit<Conversation, 'lastMessage' | 'draft' | 'unreadCount'>[] = [
    { id: 1, senderId: 1, senderNickname: 'Thibaut', recipientId: 2, recipientNickname: 'Jeremie', lastMessageTimestamp: 100 },
    { id: 3, senderId: 4, senderNickname: 'Elodie', recipientId: 1, recipientNickname: 'Thibaut', lastMessageTimestamp: 200 },
  ]
  const messages: Message[] = [
    { id: 1, conversationId: 1, authorId: 2, timestamp: 90, body: 'Toujours disponible ?' },
    { id: 2, conversationId: 1, authorId: 1, timestamp: 100, body: 'Oui !' },
  ]
  const users = [
    { id: 1, nickname: 'Thibaut' },
    { id: 2, nickname: 'Jeremie' },
    { id: 4, nickname: 'Elodie' },
    { id: 5, nickname: 'Camille' },
  ]
  const nicknames: { contactId: number; nickname: string }[] = []
  const pins: number[] = []
  const drafts: Record<number, string> = {}
  const lastReadIds: Record<number, number> = {}
  const deletions: string[] = []
  const searches: string[] = []
  const posts: { path: string; body: Record<string, unknown> }[] = []

  const api = {
    conversations,
    messages,
    posts,
    nicknames,
    pins,
    /** By conversation id. */
    drafts,
    /** By conversation id. Everything is read in the others. */
    lastReadIds,
    deletions,
    searches,
    /** Return a status to make a request fail. */
    failWith: (_method: string, _path: string): number | undefined => undefined,
    /** Resolve it to let the requests that change something through. */
    writeGate: Promise.resolve() as Promise<void>,
  }

  FakeSocket.all = []
  global.WebSocket = FakeSocket as unknown as typeof WebSocket

  const getLastMessage = (id: number) =>
    messages
      .filter(message => message.conversationId === id)
      .reduce<Message | null>((last, item) => (last && last.timestamp > item.timestamp ? last : item), null)

  const getUnreadCount = (id: number) =>
    messages.filter(
      message =>
        message.conversationId === id &&
        message.authorId !== 1 &&
        message.id > (lastReadIds[id] ?? Infinity)
    ).length

  const respond = (path: string) => {
    if (path === '/api/users') return toResponse(users)
    if (path === '/api/me') return toResponse(users[0])
    if (path.startsWith('/api/users/search')) {
      const search = new URLSearchParams(path.split('?')[1]).get('q')!
      searches.push(search)
      const getNames = (id: number, name: string) =>
        [name, ...nicknames.filter(({ contactId }) => contactId === id).map(item => item.nickname)]
      const found = users.filter(
        ({ id, nickname }) =>
          id !== 1 &&
          getNames(id, nickname).some(name => name.toLowerCase().includes(search.toLowerCase()))
      )
      return toResponse({ users: found, hasMore: false })
    }
    if (path === '/nicknames/1') return toResponse(nicknames)
    if (path === '/pins/1') return toResponse(pins.map(conversationId => ({ conversationId })))
    if (path === '/conversations/1') {
      return toResponse(
        conversations.map(item => ({
          ...item,
          lastMessage: getLastMessage(item.id),
          draft: drafts[item.id] ?? '',
          unreadCount: getUnreadCount(item.id),
        }))
      )
    }
    const conversationId = Number(path.match(/^\/messages\/(\d+)$/)?.[1])
    return toResponse(messages.filter(message => message.conversationId === conversationId))
  }

  global.fetch = jest.fn(async (url: string, init: { method: string; body?: string }) => {
    const path = url.replace(/^http:\/\/localhost:3005/, '')
    const isPost = init.method === 'POST'
    const body = isPost ? JSON.parse(init.body!) : undefined
    if (isPost) posts.push({ path, body })
    if (init.method !== 'GET') await api.writeGate

    const status = api.failWith(init.method, path)
    if (status) return toResponse({}, status)
    const [, pinnedId] = path.match(/^\/pins\/1\/(\d+)$/) ?? []
    if (pinnedId) {
      const index = pins.indexOf(Number(pinnedId))
      if (index !== -1) pins.splice(index, 1)
      if (init.method === 'PUT') pins.push(Number(pinnedId))
      return toResponse({})
    }
    const [, draftId] = path.match(/^\/drafts\/(\d+)\/1$/) ?? []
    if (draftId) {
      drafts[Number(draftId)] = JSON.parse(init.body!).body
      return toResponse({})
    }
    const readId = Number(path.match(/^\/reads\/(\d+)\/1$/)?.[1])
    if (readId) {
      lastReadIds[readId] = JSON.parse(init.body!).messageId
      return toResponse({ unreadCount: getUnreadCount(readId) })
    }
    const [, editedId] = path.match(/^\/message\/(\d+)\?userId=1$/) ?? []
    if (editedId) {
      const message = messages.find(({ id }) => id === Number(editedId))!
      if (init.method === 'DELETE') {
        delete message.history
        Object.assign(message, { body: '', isDeleted: true })
        return toResponse(message)
      }
      const oldVersion = { body: message.body, replacedAt: message.timestamp + 60 }
      message.history = [...(message.history ?? []), oldVersion]
      message.body = JSON.parse(init.body!).body
      return toResponse(message)
    }
    if (init.method === 'PUT') {
      const contactId = Number(path.match(/^\/nicknames\/1\/(\d+)$/)?.[1])
      const { nickname } = JSON.parse(init.body!)
      const index = nicknames.findIndex(item => item.contactId === contactId)
      if (index !== -1) nicknames.splice(index, 1)
      if (nickname !== '') nicknames.push({ contactId, nickname })
      return toResponse({})
    }
    if (init.method === 'DELETE') {
      deletions.push(path)
      const id = Number(path.match(/^\/conversation\/(\d+)\?userId=1$/)?.[1])
      const index = conversations.findIndex(conversation => conversation.id === id)
      if (index === -1) return toResponse({}, 404)
      conversations.splice(index, 1)
      return toResponse({})
    }
    if (!isPost) return respond(path)

    const id = 100 + posts.length
    if (path.startsWith('/messages')) messages.push({ ...body, id })
    else conversations.push({ ...body, id })
    return toResponse({ id }, 201)
  }) as unknown as typeof fetch

  return api
}
