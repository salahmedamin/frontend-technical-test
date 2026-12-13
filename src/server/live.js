const { WebSocketServer } = require('ws')
const { getParticipants, isDeletedFor } = require('./middleware/conversations')

/**
 * ws://localhost:3005/live?userId=1 receives what happens in the conversations of a user:
 *   { type: 'message', message }        a message was sent, by either person
 *   { type: 'changed', message }        its author edited or deleted it
 *   { type: 'typing', conversationId }  the other person is writing
 *   { type: 'read', conversationId, unreadCount }  the user read it, maybe in another tab
 * The browser only sends 'typing'.
 */
module.exports = function createLive(server, db) {
  const sockets = new WebSocketServer({ server, path: '/live', maxPayload: 1024 })

  // The same person can have several tabs open
  const send = (userIds, event) => {
    sockets.clients.forEach(socket => {
      if (userIds.includes(socket.userId) && socket.readyState === socket.OPEN) {
        socket.send(JSON.stringify(event))
      }
    })
  }

  sockets.on('connection', (socket, req) => {
    socket.userId = Number(new URL(req.url, 'http://localhost').searchParams.get('userId'))
    // Without this, a connection that breaks would stop the server
    socket.on('error', () => socket.terminate())

    socket.on('message', data => {
      let event
      try {
        event = JSON.parse(data)
      } catch {
        return
      }
      if (event?.type !== 'typing') return

      const conversation = db.get('conversations').find({ id: event.conversationId }).value()
      if (!conversation || !getParticipants(conversation).includes(socket.userId)) return
      const others = getParticipants(conversation).filter(
        id => id !== socket.userId && !isDeletedFor(conversation, id)
      )
      send(others, { type: 'typing', conversationId: conversation.id })
    })
  })

  return { send }
}
