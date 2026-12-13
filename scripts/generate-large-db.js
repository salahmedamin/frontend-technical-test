// Creates src/server/db.large.json, to try the app with a lot of data:
//   npm run generate-large-db
//   npm run start-server:large
const fs = require('fs')
const path = require('path')

const USERS = 10_000
const CONVERSATIONS = 8_000
const LONG_CONVERSATION = 50_000
const MESSAGES_PER_CONVERSATION = 12
const ME = { id: 1, nickname: 'Thibaut' }

const FIRST_NAMES = 'Camille Nadia Louis Emma Hugo Chloé Lucas Inès Adam Léa Jules Sarah Karim Zoé Paul Alice Yanis Manon Théo Fatou Marc Julie Omar Claire'.split(' ')
const LAST_NAMES = 'Martin Bernard Dubois Petit Durand Leroy Moreau Simon Laurent Garcia Roux Fournier Girard Diallo Nguyen Benali Mercier Blanc Faure Rousseau'.split(' ')
const SENTENCES = [
  'Bonjour, est-ce toujours disponible ?',
  'Oui, toujours !',
  'Quel est votre dernier prix ?',
  'Je peux passer demain vers 18h si cela vous convient.',
  'Parfait, à demain alors.',
  'Pouvez-vous m’envoyer une photo de l’arrière ? Je voudrais vérifier l’état de la peinture avant de me déplacer.',
  'Il y a une petite rayure sur le côté, mais tout fonctionne très bien. Je l’ai acheté il y a deux ans et il a très peu servi.',
  'Acceptez-vous le paiement sécurisé ?',
  'Merci beaucoup 🙂',
  'Désolé, il vient d’être vendu.',
]

// The same "random" values every time, so a bug can be reproduced
let seed = 42
const random = max => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
  return Math.floor((seed / 2_147_483_648) * max)
}
const pick = list => list[random(list.length)]

const now = Math.floor(Date.now() / 1000)
const users = [{ ...ME, token: 'xxxx' }]
for (let id = 2; id <= USERS; id++) {
  users.push({ id, nickname: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`, token: 'xxxx' })
}

const conversations = []
const messages = []
for (let id = 1; id <= CONVERSATIONS; id++) {
  const other = users[id]
  const [sender, recipient] = id % 2 ? [ME, other] : [other, ME]
  // Every tenth conversation is empty, and the first one is huge
  const count = id === 1 ? LONG_CONVERSATION : id % 10 === 0 ? 0 : 1 + random(MESSAGES_PER_CONVERSATION)
  const lastMessageTimestamp = now - (id - 1) * 1_800

  for (let index = 0; index < count; index++) {
    messages.push({
      id: messages.length + 1,
      conversationId: id,
      timestamp: lastMessageTimestamp - (count - 1 - index) * 240,
      authorId: random(2) ? ME.id : other.id,
      body: Array.from({ length: 1 + random(3) }, () => pick(SENTENCES)).join(' '),
    })
  }
  conversations.push({
    id,
    recipientId: recipient.id,
    recipientNickname: recipient.nickname,
    senderId: sender.id,
    senderNickname: sender.nickname,
    lastMessageTimestamp,
    lastMessage: count > 0 ? messages[messages.length - 1] : null,
    deletedFor: [],
    drafts: [],
    // A quarter of the conversations have something new
    reads: [
      { userId: ME.id, messageId: Math.max(0, messages.length - (id % 4 === 1 ? 4 : 0)) },
      { userId: other.id, messageId: messages.length },
    ],
  })
}

const file = path.join(__dirname, '../src/server/db.large.json')
fs.writeFileSync(file, JSON.stringify({ conversations, messages, users, nicknames: [], pins: [] }))
console.log(
  `${users.length} users, ${conversations.length} conversations, ${messages.length} messages ` +
    `(${Math.round(fs.statSync(file).size / 1e6)} MB) in ${path.relative(process.cwd(), file)}`
)
