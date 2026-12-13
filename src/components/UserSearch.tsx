import { useUserSearch } from '../api/users'
import { useI18n } from '../i18n'
import { ListSkeleton } from './ListSkeleton'
import { QueryStatus } from './QueryStatus'
import { RecipientList } from './RecipientList'
import { StatusMessage } from './StatusMessage'
import styles from './UserSearch.module.css'

interface UserSearchProps {
  search: string
  userId: number
  onOpen?: () => void
}

export function UserSearch({ search, userId, onOpen }: UserSearchProps) {
  const { t } = useI18n()

  return (
    <QueryStatus
      query={useUserSearch(search)}
      loading={<ListSkeleton label={t.usersLoading} />}
      errorTitle={t.usersError}
      offlineHint={t.usersOfflineHint}
      staleMessage={t.usersStale}
    >
      {({ users, hasMore }) => (
        <>
          <p className={styles.count} role="status">
            {hasMore ? t.firstResults(users.length) : t.results(users.length)}
          </p>
          {users.length === 0 ? (
            <StatusMessage title={t.noUserFound}>{t.noUserFoundHint}</StatusMessage>
          ) : (
            <RecipientList users={users} userId={userId} onOpen={onOpen} />
          )}
        </>
      )}
    </QueryStatus>
  )
}
