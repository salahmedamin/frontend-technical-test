/** @jest-environment node */
import backfill from '../backfill-db'

const message = (id: number, conversationId: number, timestamp: number) =>
  ({ id, conversationId, authorId: 1, timestamp, body: `n° ${id}` })

/** What leboncoin's original database looks like. */
const createOldData = (): any => ({
  conversations: [
    { id: 1, senderId: 1, senderNickname: 'Thibaut', recipientId: 2, recipientNickname: 'Jeremie', lastMessageTimestamp: 5 },
    { id: 2, senderId: 3, recipientId: 1, lastMessageTimestamp: 7 },
  ],
  messages: [message(1, 1, 20), message(2, 1, 30), message(3, 1, 30), message(4, 1, 10)],
  users: [{ id: 1, nickname: 'Thibaut' }, { id: 3, nickname: 'Patrick' }],
})

it('completes a database created before the features', () => {
  const data = createOldData()
  backfill(data)
  expect(data.conversations[0]).toMatchObject({
    lastMessage: message(3, 1, 30),
    lastMessageTimestamp: 30,
    deletedFor: [],
    drafts: [],
    // Nothing old is marked as unread
    reads: [{ userId: 1, messageId: 3 }, { userId: 2, messageId: 3 }],
  })
  expect(data.conversations[1]).toMatchObject({
    senderNickname: 'Patrick',
    recipientNickname: 'Thibaut',
    lastMessage: null,
    lastMessageTimestamp: 7,
    reads: [],
  })
  expect(data).toMatchObject({ nicknames: [], pins: [] })
})

it('changes nothing the second time', () => {
  const data = createOldData()
  expect(backfill(data)).toMatchObject({ lastMessage: 2, deletedFor: 2, drafts: 2, pins: 1 })
  const before = structuredClone(data)
  expect(backfill(data)).toEqual({})
  expect(data).toEqual(before)
})

it('keeps what users did, and leaves out strangers', () => {
  const data = createOldData()
  Object.assign(data.conversations[0], {
    deletedFor: [2, 2, 9],
    drafts: [{ userId: 1, body: 'Je passe' }, { userId: 9, body: '?' }],
    reads: [{ userId: 2, messageId: 1 }, { userId: 9, messageId: 3 }],
  })
  data.pins = [{ userId: 1, conversationId: 1 }]
  backfill(data)
  expect(data.conversations[0]).toMatchObject({
    deletedFor: [2],
    drafts: [{ userId: 1, body: 'Je passe' }],
    reads: [{ userId: 2, messageId: 1 }],
  })
  expect(data.pins).toHaveLength(1)
})
