// json-server only knows how to read and write lists. What is specific to the
// messaging is here: each person has their own view of a conversation they share.
const MAX_NICKNAME_LENGTH = 40
const MAX_DRAFT_LENGTH = 5000
const MAX_MESSAGE_LENGTH = 1000

const getParticipants = ({ senderId, recipientId }) => [senderId, recipientId]
const isDeletedFor = ({ deletedFor = [] }, userId) => deletedFor.includes(userId)

const getLastReadId = ({ reads = [] }, userId) =>
  reads.find(read => read.userId === userId)?.messageId ?? 0

// What one person can see: never the draft of the other, what they read, nor whether they deleted it
const toOwnView = (
  { deletedFor, drafts = [], reads, lastMessage = null, ...conversation },
  userId,
  unreadCount
) => ({
  ...conversation,
  lastMessage,
  unreadCount,
  draft: drafts.find(draft => draft.userId === userId)?.body ?? '',
})

const middleware = (req, res, next) => {
  // Live data: requiring db.json would keep the content it had at startup,
  // so new conversations would only be listed after a restart
  const { db } = req.app
  const [, resource] = req.path.split('/')
  const userId = Number(req.query?.userId)
  const conversationId = Number(req.query?.conversationId)

  const findOwnConversation = id => {
    const conversation = db.get('conversations').find({ id }).value()
    if (!conversation || !getParticipants(conversation).includes(userId)) return undefined
    return isDeletedFor(conversation, userId) ? undefined : conversation
  }
  // Databases created before these features don't have the collection
  const getCollection = name => {
    if (!db.has(name).value()) db.set(name, []).value()
    return db.get(name)
  }
  const reply = (status, data = {}) => res.status(status).json(data)
  const save = () => {
    db.write()
    reply(200)
  }
  const saveDraft = (conversation, body) => {
    const others = (conversation.drafts ?? []).filter(draft => draft.userId !== userId)
    conversation.drafts = body === '' ? others : [...others, { userId, body }]
  }

  const saveRead = (conversation, messageId) => {
    const others = (conversation.reads ?? []).filter(read => read.userId !== userId)
    conversation.reads = [...others, { userId, messageId }]
  }
  // In one pass over the messages, as there can be thousands of both
  const toOwnViews = (conversations, reader) => {
    const lastReadIds = new Map(conversations.map(item => [item.id, getLastReadId(item, reader)]))
    const unreadCounts = new Map()
    db.get('messages')
      .value()
      .forEach(({ id, conversationId, authorId }) => {
        if (authorId === reader || !(id > lastReadIds.get(conversationId))) return
        unreadCounts.set(conversationId, (unreadCounts.get(conversationId) ?? 0) + 1)
      })
    return conversations.map(item => toOwnView(item, reader, unreadCounts.get(item.id) ?? 0))
  }

  // `change` returns false when there was nothing to do
  const changeOwnMessage = change => {
    const message = db.get('messages').find({ id: Number(req.query?.id) }).value()
    const conversation = message && findOwnConversation(message.conversationId)
    if (!conversation || message.isDeleted) return reply(404)
    if (message.authorId !== userId) return reply(403)
    if (change(message) === false) return reply(200, message)

    if (conversation.lastMessage?.id === message.id) conversation.lastMessage = message
    db.write()
    const readers = getParticipants(conversation).filter(id => !isDeletedFor(conversation, id))
    req.app.live?.send(readers, { type: 'changed', message })
    return reply(200, message)
  }

  switch (`${req.method} ${resource}`) {
    case 'GET conversations': {
      const reader = Number(req.query?.senderId)
      const conversations = db
        .get('conversations')
        .value()
        .filter(item => getParticipants(item).includes(reader) && !isDeletedFor(item, reader))
      return reply(200, toOwnViews(conversations, reader))
    }

    case 'POST conversations': {
      const { senderId, recipientId } = req.body
      const existing = db
        .get('conversations')
        .find(item => [senderId, recipientId].every(id => getParticipants(item).includes(id)))
        .value()
      if (!existing) {
        req.body = { ...req.body, lastMessage: null, deletedFor: [], drafts: [], reads: [] }
        return next()
      }
      // Two people only have one conversation: it comes back for the one who had deleted it
      existing.deletedFor = (existing.deletedFor ?? []).filter(id => id !== senderId)
      db.write()
      return reply(201, toOwnViews([existing], senderId)[0])
    }

    // Only for the person who asks: the other one keeps the conversation
    case 'DELETE conversations': {
      if (!userId) return reply(400)
      const conversation = findOwnConversation(Number(req.query?.id))
      if (!conversation) return reply(404)
      conversation.deletedFor = [...(conversation.deletedFor ?? []), userId]
      saveDraft(conversation, '')
      saveRead(conversation, conversation.lastMessage?.id ?? 0)
      getCollection('pins').remove({ userId, conversationId: conversation.id }).value()
      return save()
    }

    // Only by its author. What it said before is kept, and both people can see it
    case 'PUT messages': {
      const body = typeof req.body.body === 'string' ? req.body.body.trim() : ''
      if (body === '' || body.length > MAX_MESSAGE_LENGTH) return reply(400)
      return changeOwnMessage(message => {
        // Nothing to remember when nothing changes
        if (body === message.body) return false
        const oldVersion = { body: message.body, replacedAt: Math.floor(Date.now() / 1000) }
        message.history = [...(message.history ?? []), oldVersion]
        message.body = body
      })
    }

    // For both people. The text is really gone, but they can see that there was one
    case 'DELETE messages':
      return changeOwnMessage(message => {
        message.body = ''
        message.isDeleted = true
        delete message.history
      })

    case 'PUT drafts': {
      const { body } = req.body
      if (typeof body !== 'string' || body.length > MAX_DRAFT_LENGTH) return reply(400)
      const conversation = findOwnConversation(conversationId)
      if (!conversation) return reply(404)
      saveDraft(conversation, body)
      return save()
    }

    case 'PUT reads': {
      const { messageId } = req.body
      if (!Number.isInteger(messageId)) return reply(400)
      const conversation = findOwnConversation(conversationId)
      if (!conversation) return reply(404)
      // Never goes back, when two tabs answer in the wrong order, nor beyond what was said
      const lastId = conversation.lastMessage?.id ?? 0
      saveRead(conversation, Math.max(getLastReadId(conversation, userId), Math.min(messageId, lastId)))
      db.write()
      const [{ unreadCount }] = toOwnViews([conversation], userId)
      // For the other tabs and devices of the same person
      req.app.live?.send([userId], { type: 'read', conversationId, unreadCount })
      return reply(200, { unreadCount })
    }

    case 'GET pins':
      return reply(200, getCollection('pins').filter({ userId }).value())

    // Both are safe to repeat
    case 'PUT pins':
    case 'DELETE pins': {
      const pins = getCollection('pins')
      if (req.method === 'PUT' && !findOwnConversation(conversationId)) return reply(404)
      pins.remove({ userId, conversationId }).value()
      if (req.method === 'PUT') pins.push({ userId, conversationId }).value()
      return save()
    }

    case 'GET nicknames':
      return reply(200, getCollection('nicknames').filter({ userId }).value())

    // Sets the nickname, or removes it when it is empty
    case 'PUT nicknames': {
      const contactId = Number(req.query?.contactId)
      const { nickname } = req.body
      if (!contactId || typeof nickname !== 'string' || nickname.length > MAX_NICKNAME_LENGTH) {
        return reply(400)
      }
      const nicknames = getCollection('nicknames')
      nicknames.remove({ userId, contactId }).value()
      if (nickname !== '') nicknames.push({ userId, contactId, nickname }).value()
      return save()
    }

    default:
      return next()
  }
}

/** Called by json-server once it has done its work, with what it is about to answer. */
const render = (req, res) => {
  const message = res.locals.data
  if (req.method === 'POST' && req.path === '/messages' && res.statusCode === 201) {
    const { db, live } = req.app
    const conversation = db.get('conversations').find({ id: message.conversationId }).value()
    if (conversation) {
      conversation.lastMessage = message
      conversation.lastMessageTimestamp = message.timestamp
      // Something new was said: it comes back for the one who had deleted it
      conversation.deletedFor = []
      db.write()
      live?.send(getParticipants(conversation), { type: 'message', message })
    }
  }
  res.jsonp(message)
}

module.exports = { middleware, render, getParticipants, isDeletedFor }
