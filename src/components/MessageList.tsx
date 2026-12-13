import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'
import { useVirtualizer, type Virtualizer } from '@tanstack/react-virtual'
import type { OutgoingMessage } from '../api/messages'
import { useI18n } from '../i18n'
import type { Message } from '../types/message'
import { formatDay, formatTime, toIsoString } from '../utils/formatDate'
import { getScrollBehavior } from '../utils/getScrollBehavior'
import { DeleteMessageDialog } from './DeleteMessageDialog'
import { EditMessageDialog } from './EditMessageDialog'
import { Icon } from './Icon'
import { MessageActionsDialog } from './MessageActionsDialog'
import { MessageHistoryDialog } from './MessageHistoryDialog'
import styles from './MessageList.module.css'

const ESTIMATED_MESSAGE_HEIGHT = 64
const HIGHLIGHT_MS = 2500
const MAX_SCROLL_MS = 1000
/** The button to go to the end appears once this many messages are out of sight. */
const HIDDEN_BEFORE_BUTTON = 2

export interface MessageListHandle {
  /** Scrolls to a message, waits until it is on screen, then highlights it. */
  showMessage: (id: number) => Promise<void>
}

interface MessageListProps {
  ref?: Ref<MessageListHandle>
  messages: Message[]
  outgoing: OutgoingMessage[]
  userId: number
  otherNickname: string
  onRetry: (message: OutgoingMessage) => void
  onDiscard: (message: OutgoingMessage) => void
}

/** Only the messages on screen are in the page, so long conversations stay fast. */
export function MessageList({
  ref,
  messages,
  outgoing,
  userId,
  otherNickname,
  onRetry,
  onDiscard,
}: MessageListProps) {
  const { t, locale } = useI18n()
  const scrollRef = useRef<HTMLDivElement>(null)
  const count = messages.length + outgoing.length

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ESTIMATED_MESSAGE_HEIGHT,
    getItemKey: index =>
      messages[index]?.id ?? `outgoing-${outgoing[index - messages.length].id}`,
    gap: 8,
    paddingStart: 16,
    paddingEnd: 16,
    overscan: 8,
    // Follows new messages at the bottom, stays in place when reading older ones
    anchorTo: 'end',
    // Not 'smooth': it could stop before the end. The new message has its own animation
    followOnAppend: true,
  })

  // Opens on the latest message
  useLayoutEffect(() => virtualizer.scrollToEnd(), [virtualizer])

  // When the height changes (search field, keyboard on mobile), the browser keeps the
  // top in place. Keeping the bottom instead means that no message moves on screen
  useEffect(() => {
    const element = scrollRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    let height = element.clientHeight
    const observer = new ResizeObserver(() => {
      const lost = height - element.clientHeight
      height = element.clientHeight
      const isAtEnd = element.scrollHeight - height - element.scrollTop < 1
      // Already at the end of a taller list: the browser has done it
      if (lost < 0 && isAtEnd) return
      // Runs before the page is painted, so nothing flickers
      element.scrollTop += lost
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Goes back to the bottom when the user sends a message
  const lastOutgoingId = outgoing[outgoing.length - 1]?.id
  useEffect(() => {
    if (lastOutgoingId !== undefined) virtualizer.scrollToEnd()
  }, [virtualizer, lastOutgoingId])

  const lastVisible = virtualizer.range?.endIndex ?? count - 1
  const isFarFromEnd = lastVisible < count - HIDDEN_BEFORE_BUTTON

  const latest = messages[messages.length - 1]
  // What was already there when the conversation opened is not news
  const [initialId] = useState(latest?.id)
  const incoming =
    latest && latest.id !== initialId && latest.authorId !== userId && !latest.isDeleted
      ? latest
      : undefined

  const [highlighted, setHighlighted] = useState<{ id: number }>()
  useEffect(() => {
    if (!highlighted) return
    const timer = setTimeout(() => setHighlighted(undefined), HIGHLIGHT_MS)
    return () => clearTimeout(timer)
  }, [highlighted])

  useImperativeHandle(ref, () => ({
    showMessage: async id => {
      const index = messages.findIndex(message => message.id === id)
      if (index === -1) return
      scrollRef.current?.focus({ preventScroll: true })
      // `scrollIntoView` can't be used: the message may not be in the page yet
      await new Promise<void>(resolve => {
        virtualizer.scrollToIndex(index, { align: 'center', onSettled: () => resolve() })
        // Without this, a tab in the background would wait until it is visible
        setTimeout(resolve, MAX_SCROLL_MS)
      })
      setHighlighted({ id })
    },
  }))

  // Kept here: a row leaves the page when it is scrolled away
  const [dialog, setDialog] = useState<{ type: 'actions' | 'edit' | 'delete' | 'history'; id: number }>()
  const dialogMessage = dialog && messages.find(({ id }) => id === dialog.id)
  const closeDialog = () => setDialog(undefined)

  const renderRow = (index: number) => {
    if (index >= messages.length) {
      const message = outgoing[index - messages.length]
      return (
        <Bubble isMine isArriving author={t.you} body={message.body}>
          {message.isFailed ? (
            <span className={styles.failed}>
              {t.notSent}
              <button type="button" onClick={() => onRetry(message)}>
                {t.retry}
              </button>
              <button type="button" onClick={() => onDiscard(message)}>
                {t.delete}
              </button>
            </span>
          ) : (
            t.sending
          )}
        </Bubble>
      )
    }

    const { id, authorId, body, timestamp, history, isDeleted } = messages[index]
    const isMine = authorId === userId
    const day = formatDay(timestamp, locale)
    const isNewDay = index === 0 || day !== formatDay(messages[index - 1].timestamp, locale)
    return (
      <>
        {isNewDay && <p className={styles.day}>{day}</p>}
        <Bubble
          isMine={isMine}
          author={isMine ? t.you : otherNickname}
          body={isDeleted ? t.messageDeleted : body}
          isDeleted={isDeleted}
          onOpenOptions={isMine && !isDeleted ? () => setDialog({ type: 'actions', id }) : undefined}
          isHighlighted={id === highlighted?.id}
          isArriving={id === incoming?.id}
        >
          {history && (
            <button
              type="button"
              className={styles.edited}
              aria-haspopup="dialog"
              onClick={() => setDialog({ type: 'history', id })}
            >
              {t.edited}
            </button>
          )}
          <time dateTime={toIsoString(timestamp)}>{formatTime(timestamp, locale)}</time>
        </Bubble>
      </>
    )
  }

  return (
    <div className={styles.container}>
      <div
        ref={scrollRef}
        className={styles.scroll}
        role="log"
        // Scrolling adds old messages to the page: Announcer reads the new ones instead
        aria-live="off"
        aria-label={t.messages}
        // Allows scrolling with the keyboard
        tabIndex={0}
      >
        <ol className={styles.list} style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map(({ key, index, start }) => (
            <li
              key={key}
              ref={virtualizer.measureElement}
              data-index={index}
              className={styles.row}
              style={{ transform: `translateY(${start}px)` }}
              aria-setsize={count}
              aria-posinset={index + 1}
            >
              {renderRow(index)}
            </li>
          ))}
        </ol>
      </div>
      <button
        type="button"
        className={styles.latest}
        data-visible={isFarFromEnd}
        aria-label={t.goToLatest}
        onClick={() => {
          goToEnd(virtualizer)
          // The button is about to disappear
          scrollRef.current?.focus({ preventScroll: true })
        }}
      >
        <Icon name="arrowDown" />
      </button>
      <Announcer
        incoming={incoming}
        shown={highlighted && messages.find(({ id }) => id === highlighted.id)}
        userId={userId}
        otherNickname={otherNickname}
        hasFailed={outgoing.some(({ isFailed }) => isFailed)}
      />
      {dialogMessage && dialog.type === 'actions' && (
        <MessageActionsDialog
          onEdit={() => setDialog({ ...dialog, type: 'edit' })}
          onDelete={() => setDialog({ ...dialog, type: 'delete' })}
          onClose={closeDialog}
        />
      )}
      {dialogMessage && dialog.type === 'edit' && (
        <EditMessageDialog message={dialogMessage} userId={userId} onClose={closeDialog} />
      )}
      {dialogMessage && dialog.type === 'delete' && (
        <DeleteMessageDialog
          messageId={dialogMessage.id}
          userId={userId}
          // The button that had the focus is gone
          onDeleted={() => scrollRef.current?.focus({ preventScroll: true })}
          onClose={closeDialog}
        />
      )}
      {dialogMessage && dialog.type === 'history' && (
        <MessageHistoryDialog message={dialogMessage} onClose={closeDialog} />
      )}
    </div>
  )
}

/** Scrolls smoothly, after a jump when the end is far: nobody wants to watch 50,000 messages. */
function goToEnd(virtualizer: Virtualizer<HTMLDivElement, Element>) {
  const { scrollElement } = virtualizer
  const behavior = getScrollBehavior()
  if (scrollElement && behavior === 'smooth') {
    const { scrollHeight, clientHeight, scrollTop } = scrollElement
    scrollElement.scrollTop = Math.max(scrollTop, scrollHeight - clientHeight * 2)
  }
  virtualizer.scrollToEnd({ behavior })
}

interface AnnouncerProps {
  incoming: Message | undefined
  /** The message that the user has just gone to. */
  shown: Message | undefined
  userId: number
  otherNickname: string
  hasFailed: boolean
}

/** Tells screen readers about incoming messages, search results and failures. */
function Announcer({ incoming, shown, userId, otherNickname, hasFailed }: AnnouncerProps) {
  const { t } = useI18n()

  return (
    <div className="visually-hidden" role="status">
      {incoming && <p>{`${otherNickname}: ${incoming.body}`}</p>}
      {shown && <p>{`${shown.authorId === userId ? t.you : otherNickname}: ${shown.body}`}</p>}
      {hasFailed && <p>{t.notSent}</p>}
    </div>
  )
}

interface BubbleProps {
  isMine: boolean
  author: string
  body: string
  isDeleted?: boolean
  isHighlighted?: boolean
  isArriving?: boolean
  /** Shows the three dots. */
  onOpenOptions?: () => void
  children: ReactNode
}

function Bubble({
  isMine,
  author,
  body,
  isDeleted,
  isHighlighted,
  isArriving,
  onOpenOptions,
  children,
}: BubbleProps) {
  const { t } = useI18n()

  return (
    <div className={`${isMine ? styles.mine : styles.theirs} ${isArriving ? styles.arriving : ''}`}>
      {/* The side and colour already show who wrote it, except to screen readers */}
      <span className="visually-hidden">{author}</span>
      <div className={styles.bubble}>
        <p className={styles.body} data-highlighted={isHighlighted} data-deleted={isDeleted}>
          {body}
        </p>
        {onOpenOptions && (
          <button
            type="button"
            className={styles.options}
            aria-label={t.messageOptions}
            aria-haspopup="dialog"
            onClick={onOpenOptions}
          >
            <Icon name="more" size={20} />
          </button>
        )}
      </div>
      <div className={styles.meta}>{children}</div>
    </div>
  )
}
