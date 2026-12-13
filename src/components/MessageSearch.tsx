import { useDeferredValue, useMemo, useState, type RefObject } from 'react'
import { useI18n } from '../i18n'
import type { Message } from '../types/message'
import { formatShortDate, toIsoString } from '../utils/formatDate'
import { fold } from '../utils/searchText'
import { Highlight } from './Highlight'
import { SearchField } from './SearchField'
import styles from './MessageSearch.module.css'

const MAX_RESULTS = 50
/** Characters kept before the match, so that it is visible in a long message. */
const CONTEXT_LENGTH = 25

interface MessageSearchProps {
  /** Oldest first. Undefined while loading. */
  messages: Message[] | undefined
  userId: number
  otherNickname: string
  inputRef: RefObject<HTMLInputElement | null>
  areResultsShown: boolean
  onFocus: () => void
  onSelect: (message: Message) => void
  onClose: () => void
}

export function MessageSearch({
  messages,
  userId,
  otherNickname,
  inputRef,
  areResultsShown,
  onFocus,
  onSelect,
  onClose,
}: MessageSearchProps) {
  const { t, locale } = useI18n()
  const [search, setSearch] = useState('')
  // Typing stays fluid in a long conversation: the results can be a bit late
  const deferredSearch = useDeferredValue(search)
  const found = useMemo(
    () => messages && findMessages(messages, deferredSearch),
    [messages, deferredSearch]
  )

  return (
    <div className={styles.search}>
      <SearchField
        inputRef={inputRef}
        label={t.searchMessages}
        value={search}
        onChange={setSearch}
        onFocus={onFocus}
        onClose={onClose}
        onEnter={() => {
          // Not `found`, which can be one letter late
          const first = messages && findMessages(messages, search)?.results[0]
          if (first) onSelect(first.message)
        }}
      />

      {areResultsShown && found && (
        <div className={styles.panel}>
          <p className={styles.count} role="status">
            {found.results.length === 0
              ? t.noMessageFound
              : (found.hasMore ? t.firstResults : t.results)(found.results.length)}
          </p>
          <Highlight items="li" />
          <ul className={styles.results}>
            {found.results.map(({ message, start, end }) => (
              <li key={message.id}>
                <button type="button" className={styles.result} onClick={() => onSelect(message)}>
                  <span className={styles.heading}>
                    <span className={styles.author}>
                      {message.authorId === userId ? t.you : otherNickname}
                    </span>
                    <time dateTime={toIsoString(message.timestamp)}>
                      {formatShortDate(message.timestamp, locale)}
                    </time>
                  </span>
                  <Snippet text={message.body} start={start} end={end} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** The part of the message around the match. CSS cuts what is too long after it. */
function Snippet({ text, start, end }: { text: string; start: number; end: number }) {
  let from = 0
  if (start > CONTEXT_LENGTH) {
    // Starts with a whole word when there is one
    const space = text.indexOf(' ', start - CONTEXT_LENGTH)
    from = space === -1 || space > start ? start : space + 1
  }

  return (
    <span className={styles.snippet}>
      {from > 0 && '…'}
      {text.slice(from, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end, end + 200)}
    </span>
  )
}

// Each message is only prepared once, even when polling adds new ones
const foldedBodies = new WeakMap<Message, string>()

function getFoldedBody(message: Message) {
  const body = foldedBodies.get(message) ?? fold(message.body)
  foldedBodies.set(message, body)
  return body
}

/** Newest first. Nothing for an empty search. */
function findMessages(messages: Message[], search: string) {
  const wanted = fold(search.trim())
  if (wanted === '') return undefined

  const results: { message: Message; start: number; end: number }[] = []
  for (let index = messages.length - 1; index >= 0; index--) {
    const start = getFoldedBody(messages[index]).indexOf(wanted)
    if (start === -1) continue
    if (results.length === MAX_RESULTS) return { results, hasMore: true }
    results.push({ message: messages[index], start, end: start + wanted.length })
  }
  return { results, hasMore: false }
}
