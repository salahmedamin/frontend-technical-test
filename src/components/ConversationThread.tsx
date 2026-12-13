import { useRef, useState, type KeyboardEvent } from 'react'
import { useSaveDraft } from '../api/drafts'
import { useSendTyping } from '../api/live'
import { useMessages, useSendMessage } from '../api/messages'
import { useMarkAsRead } from '../api/reads'
import { useI18n } from '../i18n'
import type { PublicUser } from '../types/user'
import { isFindShortcut } from '../utils/isFindShortcut'
import { Icon } from './Icon'
import { ListSkeleton } from './ListSkeleton'
import { MessageComposer } from './MessageComposer'
import { MessageList, type MessageListHandle } from './MessageList'
import { MessageSearch } from './MessageSearch'
import { PaneHeader } from './PaneHeader'
import { QueryStatus } from './QueryStatus'
import { StatusMessage } from './StatusMessage'
import { TypingIndicator } from './TypingIndicator'
import styles from './ConversationThread.module.css'

interface ConversationThreadProps {
  conversationId: number
  userId: number
  /** Unknown while the conversations are loading. */
  other: PublicUser | undefined
  otherNickname: string
  /** Undefined while the conversations are loading. */
  draft: string | undefined
  unreadCount: number
}

export function ConversationThread({
  conversationId,
  userId,
  other,
  otherNickname,
  draft,
  unreadCount,
}: ConversationThreadProps) {
  const { t } = useI18n()
  const messagesResult = useMessages(conversationId)
  useMarkAsRead(conversationId, userId, unreadCount, messagesResult)
  const { send, retry, discard, outgoing } = useSendMessage(conversationId, userId)
  const saveDraft = useSaveDraft(conversationId, userId)
  const sendTyping = useSendTyping()
  const [isSearching, setIsSearching] = useState(false)
  const [areResultsShown, setAreResultsShown] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<MessageListHandle>(null)

  const closeSearch = () => {
    setIsSearching(false)
    inputRef.current?.focus()
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (isFindShortcut(event)) {
      if (document.activeElement === searchInputRef.current) {
        // Pressed twice: leaves the browser's own search, and not the one for users
        event.stopPropagation()
        return
      }
      event.preventDefault()
      setIsSearching(true)
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    } else if (event.key === 'Escape' && isSearching && !event.defaultPrevented) {
      closeSearch()
    }
  }

  return (
    <div className={styles.thread} onKeyDown={handleKeyDown}>
      <PaneHeader title={otherNickname} user={other}>
        <button
          type="button"
          className={styles.searchButton}
          aria-label={t.searchMessages}
          aria-expanded={isSearching}
          onClick={() => (isSearching ? closeSearch() : setIsSearching(true))}
        >
          <Icon name="search" />
        </button>
      </PaneHeader>
      {isSearching && (
        <MessageSearch
          messages={messagesResult.data}
          userId={userId}
          otherNickname={otherNickname}
          inputRef={searchInputRef}
          areResultsShown={areResultsShown}
          onFocus={() => setAreResultsShown(true)}
          onSelect={({ id }) => void listRef.current?.showMessage(id)}
          onClose={closeSearch}
        />
      )}
      {/* Going back to the conversation uncovers it, and keeps the search for later */}
      <div className={styles.conversation} onFocus={() => setAreResultsShown(false)}>
        <div className={styles.messages}>
          <QueryStatus
            query={messagesResult}
            loading={<ListSkeleton label={t.messagesLoading} />}
            errorTitle={t.messagesError}
            offlineHint={t.messagesOfflineHint}
            staleMessage={t.messagesStale}
          >
            {messages =>
              messages.length + outgoing.length === 0 ? (
                <StatusMessage title={t.messagesEmpty}>{t.messagesEmptyHint}</StatusMessage>
              ) : (
                <MessageList
                  ref={listRef}
                  messages={messages}
                  outgoing={outgoing}
                  userId={userId}
                  otherNickname={otherNickname}
                  // The clicked button disappears: focus moves to the closest useful place
                  onRetry={message => {
                    retry(message)
                    inputRef.current?.focus()
                  }}
                  onDiscard={({ id }) => {
                    discard(id)
                    inputRef.current?.focus()
                  }}
                />
              )
            }
          </QueryStatus>
        </div>
        <TypingIndicator conversationId={conversationId} name={otherNickname} />
        <MessageComposer
          inputRef={inputRef}
          draft={draft}
          onChange={text => {
            saveDraft(text)
            if (text !== '') sendTyping(conversationId)
          }}
          onSend={send}
          // Sent messages appear in the list, so it has to be there first
          isSendingDisabled={messagesResult.data === undefined}
        />
      </div>
    </div>
  )
}
