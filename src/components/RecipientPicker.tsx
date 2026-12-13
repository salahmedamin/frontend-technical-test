import { useRef, useState } from 'react'
import { useConversations } from '../api/conversations'
import { useInitialData } from '../api/initialData'
import { useI18n } from '../i18n'
import { getOtherParticipant } from '../utils/conversation'
import { useDebounced } from '../utils/useDebounced'
import { ListSkeleton } from './ListSkeleton'
import { QueryStatus } from './QueryStatus'
import { RecipientList } from './RecipientList'
import { SearchField } from './SearchField'
import { StatusMessage } from './StatusMessage'
import { UserSearch } from './UserSearch'
import styles from './RecipientPicker.module.css'

const MAX_RECENT = 20

export function RecipientPicker({ userId }: { userId: number }) {
  const { t } = useI18n()
  const [search, setSearch] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const trimmed = search.trim()
  const debounced = useDebounced(trimmed, 250)

  return (
    <div className={styles.picker}>
      <h2 className={styles.question}>{t.chooseRecipient}</h2>
      <div className={styles.search}>
        <SearchField
          isPermanent
          inputRef={inputRef}
          label={t.searchUsers}
          value={search}
          onChange={setSearch}
          onClose={() => {
            setSearch('')
            inputRef.current?.focus()
          }}
        />
      </div>
      {trimmed === '' ? (
        <RecentContacts userId={userId} />
      ) : (
        <UserSearch search={debounced} userId={userId} />
      )}
    </div>
  )
}

/** Everyone else is found with the search: nobody scrolls through all the users. */
function RecentContacts({ userId }: { userId: number }) {
  const { t } = useI18n()
  const { data, error, isFetching, isPaused, refetch } = useConversations(userId)
  const initial = useInitialData()

  return (
    <QueryStatus
      query={{ data: data ?? initial.conversations, error, isFetching, isPaused, refetch }}
      loading={<ListSkeleton label={t.conversationsLoading} />}
      errorTitle={t.usersError}
      offlineHint={t.usersOfflineHint}
      staleMessage={t.usersStale}
    >
      {conversations =>
        conversations.length === 0 ? (
          <StatusMessage title={t.noRecentContact}>{t.noRecentContactHint}</StatusMessage>
        ) : (
          <>
            <h3 className={styles.recent}>{t.recentContacts}</h3>
            <RecipientList
              // Already sorted, most recent first
              users={conversations
                .slice(0, MAX_RECENT)
                .map(conversation => getOtherParticipant(conversation, userId))}
              userId={userId}
            />
          </>
        )
      }
    </QueryStatus>
  )
}
