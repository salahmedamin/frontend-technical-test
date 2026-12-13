// Completes a database created before some features, or by hand:
//   npm run backfill-db [database]
// Runs by itself before the mock API starts. It only writes when something is missing,
// so it is safe to repeat. A mock API already running must be restarted to see the result.
const fs = require('fs')
const path = require('path')

const COLLECTIONS = ['conversations', 'messages', 'users', 'nicknames', 'pins']

/** Changes `data`, and returns how many times each thing was corrected. */
function backfill(data) {
  const fixes = {}
  const set = (item, key, value) => {
    if (JSON.stringify(item[key]) === JSON.stringify(value)) return
    item[key] = value
    fixes[key] = (fixes[key] ?? 0) + 1
  }

  COLLECTIONS.forEach(name => set(data, name, data[name] ?? []))
  const nicknames = new Map(data.users.map(({ id, nickname }) => [id, nickname]))

  // In one pass, as a database can have thousands of messages
  const lastMessages = new Map()
  data.messages.forEach(message => {
    const last = lastMessages.get(message.conversationId)
    // Within the same second, the one saved last wins
    if (!last || message.timestamp >= last.timestamp) {
      lastMessages.set(message.conversationId, message)
    }
  })

  data.conversations.forEach(conversation => {
    const { id, senderId, recipientId, deletedFor = [], drafts = [], reads } = conversation
    const lastMessage = lastMessages.get(id) ?? null
    const participants = [senderId, recipientId]

    set(conversation, 'senderNickname', conversation.senderNickname ?? nicknames.get(senderId))
    set(conversation, 'recipientNickname', conversation.recipientNickname ?? nicknames.get(recipientId))
    set(conversation, 'lastMessage', lastMessage)
    set(
      conversation,
      'lastMessageTimestamp',
      // Without any message, nothing says when it was created
      lastMessage?.timestamp ?? conversation.lastMessageTimestamp ?? Math.floor(Date.now() / 1000)
    )
    // The two participants at most, once each
    set(conversation, 'deletedFor', participants.filter(userId => deletedFor.includes(userId)))
    set(conversation, 'drafts', drafts.filter(({ userId }) => participants.includes(userId)))
    // Nobody wants to find years of old messages marked as unread
    const allRead = lastMessage
      ? participants.map(userId => ({ userId, messageId: lastMessage.id }))
      : []
    set(conversation, 'reads', (reads ?? allRead).filter(({ userId }) => participants.includes(userId)))
  })

  return fixes
}

if (require.main === module) {
  const file = path.resolve(process.argv[2] ?? path.join(__dirname, '../src/server/db.json'))
  const name = path.relative(process.cwd(), file)
  if (!fs.existsSync(file)) {
    console.error(`${name} doesn't exist. For the large one: npm run generate-large-db`)
    process.exit(1)
  }

  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  const fixes = Object.entries(backfill(data))
  if (fixes.length === 0) {
    console.log(`${name} is complete`)
  } else {
    // Replaced at once, so stopping in the middle can't damage it
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2))
    fs.renameSync(`${file}.tmp`, file)
    console.log(`${name} completed: ${fixes.map(([key, count]) => `${key} (${count})`).join(', ')}`)
  }
}

module.exports = backfill
