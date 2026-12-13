export interface Message {
  id: number
  conversationId: number
  authorId: number
  timestamp: number
  body: string
  /** What it said before, oldest first. Only there once the message was edited. */
  history?: OldVersion[]
  /** Its text and history are gone: only the fact that something was said remains. */
  isDeleted?: boolean
}

export interface OldVersion {
  body: string
  /** When the next version replaced it. */
  replacedAt: number
}
