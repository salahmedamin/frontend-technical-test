/** @jest-environment node */
import fs from 'fs'
import http from 'http'
import type { AddressInfo } from 'net'
import os from 'os'
import path from 'path'

// None of them has types
const createServer = jest.requireActual('..')
const saveLater = jest.requireActual('../saveLater')
const { WebSocket } = jest.requireActual('ws')

let server: http.Server
let sockets: InstanceType<typeof WebSocket>[]

// The data stays in memory
beforeEach(async () => {
  sockets = []
  server = createServer(
    {
      conversations: [
        { id: 1, senderId: 1, recipientId: 2, lastMessageTimestamp: 100 },
        { id: 2, senderId: 2, recipientId: 3, lastMessageTimestamp: 200 },
        { id: 3, senderId: 4, recipientId: 1, lastMessageTimestamp: 300 },
      ],
      messages: [
        { id: 1, conversationId: 1, authorId: 1, timestamp: 100, body: 'a' },
        { id: 2, conversationId: 3, authorId: 1, timestamp: 300, body: 'b' },
      ],
      users: [],
    },
    { logger: false }
  )
  await new Promise<void>(resolve => server.listen(0, resolve))
})
afterEach(() => {
  sockets.forEach(socket => socket.terminate())
  return new Promise(resolve => server.close(resolve))
})

const getPort = () => (server.address() as AddressInfo).port

const call = (method: string, path: string, body?: unknown) =>
  new Promise<{ status?: number; data: any }>((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json', Connection: 'close' }
    http
      .request({ port: getPort(), method, path, headers }, response => {
        let text = ''
        response.on('data', chunk => (text += chunk))
        response.on('end', () => resolve({ status: response.statusCode, data: JSON.parse(text) }))
      })
      .on('error', reject)
      .end(body && JSON.stringify(body))
  })
const getIds = async (path: string) => (await call('GET', path)).data.map(({ id }: { id: number }) => id)
const getConversation = async (userId: number) => (await call('GET', `/conversations/${userId}`)).data[0]
const say = (conversationId: number, authorId: number, body: string, timestamp = 900) =>
  call('POST', `/messages/${conversationId}`, { conversationId, authorId, timestamp, body })

/** Returns what the user receives, as it arrives. */
async function listen(userId: number) {
  const socket = new WebSocket(`ws://localhost:${getPort()}/live?userId=${userId}`)
  sockets.push(socket)
  const events: unknown[] = []
  socket.on('message', (data: Buffer) => events.push(JSON.parse(String(data))))
  await new Promise(resolve => socket.on('open', resolve))
  return { events, send: (event: unknown) => socket.send(JSON.stringify(event)), socket }
}
/** Long enough for an event to arrive, and to notice one that should not. */
const settle = () => new Promise(resolve => setTimeout(resolve, 60))

describe('Conversations', () => {
  it('lists those of a user, whether sender or recipient', async () => {
    expect(await getIds('/conversations/1')).toEqual([1, 3])
  })

  it('lists a new one', async () => {
    const { status, data } = await call('POST', '/conversations/1', { senderId: 1, recipientId: 5 })
    expect(status).toBe(201)
    expect(await getIds('/conversations/1')).toEqual([1, 3, data.id])
    expect(await getIds('/conversations/5')).toEqual([data.id])
  })

  it('never creates a second one for the same two people', async () => {
    const { data } = await call('POST', '/conversations/2', { senderId: 2, recipientId: 1 })
    expect(data.id).toBe(1)
    expect(await getIds('/conversations/2')).toEqual([1, 2])
  })

  it('come with their last message and its date', async () => {
    expect((await getConversation(1)).lastMessage).toBeNull()
    const { data: message } = await say(1, 2, 'c')
    expect(await getConversation(1)).toMatchObject({ lastMessage: message, lastMessageTimestamp: 900 })
    expect(message).toMatchObject({ body: 'c', authorId: 2 })
  })
})

describe('Deletion', () => {
  it('only hides the conversation from the person who asks', async () => {
    expect((await call('DELETE', '/conversation/1?userId=1')).status).toBe(200)
    expect(await getIds('/conversations/1')).toEqual([3])
    expect(await getIds('/conversations/2')).toEqual([1, 2])
    expect(await getIds('/messages/1')).toEqual([1])
    // The other person can't know it
    expect(await getConversation(2)).not.toHaveProperty('deletedFor')
  })

  it('is refused without a user, for a stranger, or twice', async () => {
    expect((await call('DELETE', '/conversation/1')).status).toBe(400)
    expect((await call('DELETE', '/conversation/1?userId=3')).status).toBe(404)
    await call('DELETE', '/conversation/1?userId=1')
    expect((await call('DELETE', '/conversation/1?userId=1')).status).toBe(404)
  })

  it('ends with a new message, or by writing to the person again', async () => {
    await call('DELETE', '/conversation/1?userId=1')
    await say(1, 2, 'Encore là ?')
    expect(await getIds('/conversations/1')).toEqual([1, 3])

    await call('DELETE', '/conversation/1?userId=1')
    await call('DELETE', '/conversation/1?userId=2')
    await call('POST', '/conversations/1', { senderId: 1, recipientId: 2 })
    expect(await getIds('/conversations/1')).toEqual([1, 3])
    expect(await getIds('/conversations/2')).toEqual([2])
  })
})

describe('Editing a message', () => {
  const edit = (id: number, userId: number, body: unknown) =>
    call('PUT', `/message/${id}?userId=${userId}`, { body })

  it('keeps every version, for both people', async () => {
    const other = await listen(2)
    const { data: message } = await say(1, 1, 'Un')
    await edit(message.id, 1, 'Deux')
    const { status, data } = await edit(message.id, 1, ' Trois ')
    expect(status).toBe(200)
    expect(data).toEqual({
      ...message,
      body: 'Trois',
      history: [
        { body: 'Un', replacedAt: expect.any(Number) },
        { body: 'Deux', replacedAt: expect.any(Number) },
      ],
    })
    expect((await call('GET', '/messages/1')).data).toContainEqual(data)
    expect((await getConversation(2)).lastMessage).toEqual(data)
    await settle()
    expect(other.events[other.events.length - 1]).toEqual({ type: 'changed', message: data })
  })

  it('leaves the last message alone when an older one changes', async () => {
    const { data: last } = await say(1, 2, 'Dernier')
    await edit(1, 1, 'Ancien')
    expect((await getConversation(1)).lastMessage).toEqual(last)
  })

  it('is only for the author, and needs a text', async () => {
    expect((await edit(1, 2, 'Pirate')).status).toBe(403)
    expect((await edit(1, 3, 'Pirate')).status).toBe(404)
    expect((await edit(99, 1, 'a')).status).toBe(404)
    expect((await edit(1, 1, '  ')).status).toBe(400)
    expect((await edit(1, 1, 'a'.repeat(1001))).status).toBe(400)
    expect((await edit(1, 1, undefined)).status).toBe(400)
    // The same text is not a new version
    expect((await edit(1, 1, 'a')).data).not.toHaveProperty('history')
    expect((await call('GET', '/messages/1')).data[0].body).toBe('a')
  })
})

describe('Deleting a message', () => {
  const remove = (id: number, userId: number) => call('DELETE', `/message/${id}?userId=${userId}`)

  it('really removes the text and its history, for both people', async () => {
    const other = await listen(2)
    const { data: message } = await say(1, 1, 'Secret')
    await call('PUT', `/message/${message.id}?userId=1`, { body: 'Moins secret' })
    const { status, data } = await remove(message.id, 1)
    expect(status).toBe(200)
    expect(data).toEqual({ ...message, body: '', isDeleted: true })
    expect((await call('GET', '/messages/1')).data).toContainEqual(data)
    expect((await getConversation(2)).lastMessage).toEqual(data)
    await settle()
    expect(other.events[other.events.length - 1]).toEqual({ type: 'changed', message: data })
  })

  it('is only for the author, and final', async () => {
    expect((await remove(1, 2)).status).toBe(403)
    expect((await remove(1, 1)).status).toBe(200)
    expect((await remove(1, 1)).status).toBe(404)
    expect((await call('PUT', '/message/1?userId=1', { body: 'Retour' })).status).toBe(404)
  })
})

describe('Drafts', () => {
  it('are private, and an empty one is removed', async () => {
    await call('PUT', '/drafts/1/1', { body: 'Mon brouillon' })
    await call('PUT', '/drafts/1/2', { body: 'Le sien' })
    expect((await getConversation(1)).draft).toBe('Mon brouillon')
    expect((await getConversation(2)).draft).toBe('Le sien')
    expect(await getConversation(2)).not.toHaveProperty('drafts')

    await call('PUT', '/drafts/1/1', { body: '' })
    expect((await getConversation(1)).draft).toBe('')
    expect((await getConversation(2)).draft).toBe('Le sien')
  })

  it('are refused when invalid, or for a stranger', async () => {
    expect((await call('PUT', '/drafts/1/1', {})).status).toBe(400)
    expect((await call('PUT', '/drafts/1/1', { body: 'a'.repeat(5001) })).status).toBe(400)
    expect((await call('PUT', '/drafts/1/3', { body: 'a' })).status).toBe(404)
  })
})

describe('Unread messages', () => {
  const read = (userId: number, messageId: unknown) => call('PUT', `/reads/1/${userId}`, { messageId })

  it('are those of the other person since the last one read', async () => {
    expect((await getConversation(2)).unreadCount).toBe(1)
    const { data: second } = await say(1, 1, 'Deux')
    const { data: third } = await say(1, 1, 'Trois')
    expect((await getConversation(2)).unreadCount).toBe(3)
    expect((await getConversation(1)).unreadCount).toBe(0)

    expect((await read(2, second.id)).data).toEqual({ unreadCount: 1 })
    expect((await read(2, third.id)).data).toEqual({ unreadCount: 0 })
    // An older answer arriving late changes nothing
    expect((await read(2, second.id)).data).toEqual({ unreadCount: 0 })
    expect((await getConversation(2)).unreadCount).toBe(0)
    // Nobody can know what the other person has read
    expect(await getConversation(1)).not.toHaveProperty('reads')
  })

  it('can not be read in advance, by a stranger, or without saying which', async () => {
    await say(1, 1, 'Deux')
    await read(2, 9999)
    await say(1, 1, 'Trois')
    expect((await getConversation(2)).unreadCount).toBe(1)
    expect((await read(3, 1)).status).toBe(404)
    expect((await read(2, 'tout')).status).toBe(400)
  })

  it('are forgotten when the conversation is deleted', async () => {
    await say(1, 1, 'Deux')
    await call('DELETE', '/conversation/1?userId=2')
    await say(1, 1, 'Trois')
    expect((await getConversation(2)).unreadCount).toBe(1)
  })

  it('are updated in the other tabs of the same person only', async () => {
    const { data: second } = await say(1, 1, 'Deux')
    const [me, other] = await Promise.all([listen(2), listen(1)])
    await read(2, second.id)
    await settle()
    expect(me.events).toEqual([{ type: 'read', conversationId: 1, unreadCount: 0 }])
    expect(other.events).toEqual([])
  })
})

describe('Pins', () => {
  const getPins = async (userId: number) =>
    (await call('GET', `/pins/${userId}`)).data.map((pin: { conversationId: number }) => pin.conversationId)

  it('belong to each user, and are safe to repeat', async () => {
    await call('PUT', '/pins/1/1')
    await call('PUT', '/pins/1/1')
    await call('PUT', '/pins/1/3')
    expect(await getPins(1)).toEqual([1, 3])
    expect(await getPins(2)).toEqual([])
    await call('DELETE', '/pins/1/1')
    expect(await getPins(1)).toEqual([3])
    expect((await call('PUT', '/pins/1/2')).status).toBe(404)
  })

  it('leave with the conversation', async () => {
    await call('PUT', '/pins/1/1')
    await call('PUT', '/pins/2/1')
    await call('DELETE', '/conversation/1?userId=1')
    expect(await getPins(1)).toEqual([])
    expect(await getPins(2)).toEqual([1])
  })
})

describe('Nicknames', () => {
  it('are saved, replaced and removed for each user', async () => {
    await call('PUT', '/nicknames/1/2', { nickname: 'Jéjé' })
    await call('PUT', '/nicknames/1/2', { nickname: 'Jé' })
    await call('PUT', '/nicknames/3/2', { nickname: 'Autre' })
    expect((await call('GET', '/nicknames/1')).data).toEqual([{ userId: 1, contactId: 2, nickname: 'Jé' }])
    await call('PUT', '/nicknames/1/2', { nickname: '' })
    expect((await call('GET', '/nicknames/1')).data).toEqual([])
  })

  it('are refused when invalid', async () => {
    expect((await call('PUT', '/nicknames/1/2', { nickname: 'a'.repeat(41) })).status).toBe(400)
    expect((await call('PUT', '/nicknames/1/2', {})).status).toBe(400)
  })
})

describe('Live events', () => {
  it('bring a message to both people, and to nobody else', async () => {
    const [author, other, stranger] = await Promise.all([listen(1), listen(2), listen(3)])
    const { data: message } = await say(1, 1, 'Bonjour')
    await settle()
    expect(other.events).toEqual([{ type: 'message', message }])
    expect(author.events).toEqual([{ type: 'message', message }])
    expect(stranger.events).toEqual([])
  })

  it('tell the other person who is writing, unless it is a stranger', async () => {
    const [me, other, stranger] = await Promise.all([listen(1), listen(2), listen(3)])
    me.send({ type: 'typing', conversationId: 1 })
    stranger.send({ type: 'typing', conversationId: 1 })
    await settle()
    expect(other.events).toEqual([{ type: 'typing', conversationId: 1 }])
    expect(me.events).toEqual([])
  })

  it('survive invalid data', async () => {
    const [me, other] = await Promise.all([listen(1), listen(2)])
    me.socket.send('{oops')
    me.send(null)
    me.send({ type: 'message', message: { conversationId: 1, body: 'faux' } })
    me.send({ type: 'typing', conversationId: 1 })
    await settle()
    expect(other.events).toEqual([{ type: 'typing', conversationId: 1 }])
  })
})

it('saves the changes together, without making anyone wait', () => {
  jest.useFakeTimers()
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-api-'))
  const file = path.join(folder, 'db.json')
  const state = { messages: ['a'] }
  const db = { getState: () => state, write: (value?: unknown) => value }
  const saveNow = saveLater(db, file)
  const read = () => JSON.parse(fs.readFileSync(file, 'utf8')).messages

  db.write()
  state.messages.push('b')
  expect(db.write('answer')).toBe('answer')
  expect(fs.existsSync(file)).toBe(false)
  jest.advanceTimersByTime(1000)
  expect(read()).toEqual(['a', 'b'])

  // Stopping the server loses nothing
  state.messages.push('c')
  db.write()
  saveNow()
  expect(read()).toEqual(['a', 'b', 'c'])
  expect(fs.readdirSync(folder)).toEqual(['db.json'])

  fs.rmSync(folder, { recursive: true })
  jest.useRealTimers()
})
