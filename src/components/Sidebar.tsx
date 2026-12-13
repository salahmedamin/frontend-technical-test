import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import Logo from '../assets/lbc-logo.webp'
import { useI18n } from '../i18n'
import { isFindShortcut } from '../utils/isFindShortcut'
import { useDebounced } from '../utils/useDebounced'
import { ConversationList } from './ConversationList'
import { Highlight } from './Highlight'
import { Icon } from './Icon'
import { Preferences } from './Preferences'
import { SearchField } from './SearchField'
import { UserSearch } from './UserSearch'
import styles from './Sidebar.module.css'

interface SidebarProps {
  userId: number
  selectedId: number | undefined
  titleAs: 'h1' | 'h2'
}

export function Sidebar({ userId, selectedId, titleAs: Title }: SidebarProps) {
  const { t } = useI18n()
  // Undefined until the first search, so that nothing moves when the page opens
  const [isSearching, setIsSearching] = useState<boolean>()
  const [search, setSearch] = useState('')
  const navRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  const trimmed = search.trim()
  // One request when the user pauses, not one per letter
  const debounced = useDebounced(trimmed, 250)

  const closeSearch = () => {
    setIsSearching(current => current && false)
    setSearch('')
  }

  // The conversation handles the shortcut first when it has the focus
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isFindShortcut(event)) return
      // Pressed again in our search, or on mobile where the list can be hidden:
      // leaves the browser's own search
      const isHidden = navRef.current?.getClientRects().length === 0
      const isModalOpen = document.querySelector('dialog[open]') !== null
      if (document.activeElement === inputRef.current || isHidden || isModalOpen) return
      event.preventDefault()
      setIsSearching(true)
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <nav
      ref={navRef}
      // Receives the focus when a conversation is deleted
      id="conversations"
      tabIndex={-1}
      className={styles.sidebar}
      aria-labelledby="conversations-title"
    >
      <div className={styles.header}>
        <div className={styles.toolbar}>
          {/* Also leaves the search, as the user may already be on this page */}
          <Link href="/" className={styles.logo} onClick={closeSearch}>
            <Image
              src={Logo}
              alt={`leboncoin - ${t.backToHome}`}
              width={103}
              height={32}
              priority
            />
          </Link>
          <Preferences />
        </div>
        <div className={styles.toolbar}>
          <Title id="conversations-title" className={styles.title}>
            {t.messages}
          </Title>
          <div className={styles.actions}>
            <Highlight items="button, a" />
            <button
              ref={searchButtonRef}
              type="button"
              className={styles.action}
              aria-label={t.searchUsers}
              aria-expanded={isSearching === true}
              onClick={() => (isSearching ? closeSearch() : setIsSearching(true))}
            >
              <Icon name="search" />
            </button>
            <Link href="/conversations/new" className={styles.action} aria-label={t.newConversation}>
              <Icon name="plus" />
            </Link>
          </div>
        </div>
        {isSearching && (
          <div className={styles.search}>
            <SearchField
              inputRef={inputRef}
              label={t.searchUsers}
              value={search}
              onChange={setSearch}
              onClose={() => {
                closeSearch()
                searchButtonRef.current?.focus()
              }}
            />
          </div>
        )}
      </div>
      <div
        className={styles.conversations}
        data-move={isSearching === undefined ? undefined : isSearching ? 'down' : 'up'}
      >
        {trimmed === '' ? (
          <ConversationList userId={userId} selectedId={selectedId} />
        ) : (
          <UserSearch search={debounced} userId={userId} onOpen={closeSearch} />
        )}
      </div>
    </nav>
  )
}
