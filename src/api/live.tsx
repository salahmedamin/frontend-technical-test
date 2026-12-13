import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { API_URL } from './client'
import { addMessage, replaceMessage, sendMessageKey } from './messages'
import { parseMessage, parseUnread } from './parsers'
import { setUnreadCount } from './reads'
import { ConnectionContext } from './useRefetchInterval'

const LIVE_URL = API_URL.replace(/^http/, 'ws')
const FIRST_RETRY_MS = 1000
const MAX_RETRY_MS = 30_000
/** "Writing" is sent again at this pace while the user types, and lasts a bit longer. */
const TYPING_EVERY_MS = 2000
const TYPING_LASTS_MS = 4000

const TypingContext = createContext<ReadonlySet<number>>(new Set())
const SendTypingContext = createContext<(conversationId: number) => void>(() => {})

/** Whether the other person is writing in this conversation. */
export const useIsTyping = (conversationId: number) =>
  useContext(TypingContext).has(conversationId)

/** Call it each time the user types: most calls do nothing. */
export const useSendTyping = () => useContext(SendTypingContext)

interface LiveProviderProps {
  userId: number
  children: ReactNode
}

/** Receives messages as they are sent. Sending still goes through HTTP, which says if it worked. */
export function LiveProvider({ userId, children }: LiveProviderProps) {
  const queryClient = useQueryClient()
  const socketRef = useRef<WebSocket>(undefined)
  const [isConnected, setIsConnected] = useState(false)
  const [typing, setTyping] = useState<ReadonlySet<number>>(new Set())

  useEffect(() => {
    const typingTimers = new Map<number, ReturnType<typeof setTimeout>>()
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let retryDelay = FIRST_RETRY_MS
    let isReconnecting = false
    let isOver = false

    const setIsTyping = (id: number, isTyping: boolean) => {
      clearTimeout(typingTimers.get(id))
      if (isTyping) typingTimers.set(id, setTimeout(() => setIsTyping(id, false), TYPING_LASTS_MS))
      setTyping(current => {
        if (current.has(id) === isTyping) return current
        const next = new Set(current)
        if (isTyping) next.add(id)
        else next.delete(id)
        return next
      })
    }

    const handleEvent = ({ data }: MessageEvent) => {
      try {
        const event = JSON.parse(String(data))
        if (event.type === 'typing') setIsTyping(Number(event.conversationId), true)
        if (event.type === 'changed') {
          replaceMessage(queryClient, userId, parseMessage(event.message))
        }
        // In another tab, for example
        if (event.type === 'read') {
          const { unreadCount } = parseUnread(event)
          setUnreadCount(queryClient, userId, Number(event.conversationId), unreadCount)
        }
        if (event.type !== 'message') return

        const message = parseMessage(event.message)
        const { conversationId, authorId } = message
        if (authorId !== userId) setIsTyping(conversationId, false)
        // Sent from this tab: the answer to the request is about to add it
        else if (queryClient.isMutating({ mutationKey: sendMessageKey(conversationId) })) return
        addMessage(queryClient, userId, message)
      } catch (error) {
        console.warn('Invalid live event left out:', error)
      }
    }

    const connect = () => {
      clearTimeout(retryTimer)
      const socket = new WebSocket(`${LIVE_URL}/live?userId=${userId}`)
      socketRef.current = socket
      socket.onmessage = handleEvent
      socket.onopen = () => {
        retryDelay = FIRST_RETRY_MS
        setIsConnected(true)
        // Catches up with what was missed, without a second request if one is on its way
        void queryClient.invalidateQueries(
          { queryKey: ['conversations', userId] },
          { cancelRefetch: false }
        )
        // An older message may have changed meanwhile, which the list doesn't show
        if (isReconnecting) void queryClient.invalidateQueries({ queryKey: ['messages'] })
      }
      socket.onclose = () => {
        if (isOver) return
        setIsConnected(false)
        isReconnecting = true
        retryTimer = setTimeout(connect, retryDelay)
        retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS)
      }
    }

    // No need to wait for the next try
    const handleOnline = () => {
      if (socketRef.current?.readyState === WebSocket.CLOSED) connect()
    }

    connect()
    window.addEventListener('online', handleOnline)
    return () => {
      isOver = true
      clearTimeout(retryTimer)
      typingTimers.forEach(timer => clearTimeout(timer))
      window.removeEventListener('online', handleOnline)
      socketRef.current?.close()
    }
  }, [queryClient, userId])

  const lastTypingRef = useRef({ conversationId: 0, at: 0 })
  const sendTyping = useCallback((conversationId: number) => {
    const last = lastTypingRef.current
    const isRecent = Date.now() - last.at < TYPING_EVERY_MS
    if (last.conversationId === conversationId && isRecent) return
    if (socketRef.current?.readyState !== WebSocket.OPEN) return
    lastTypingRef.current = { conversationId, at: Date.now() }
    socketRef.current.send(JSON.stringify({ type: 'typing', conversationId }))
  }, [])

  // Three contexts, so that typing doesn't render what only needs the connection
  return (
    <ConnectionContext.Provider value={isConnected}>
      <SendTypingContext.Provider value={sendTyping}>
        <TypingContext.Provider value={typing}>{children}</TypingContext.Provider>
      </SendTypingContext.Provider>
    </ConnectionContext.Provider>
  )
}
