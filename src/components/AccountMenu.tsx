import { useState } from 'react'
import { useCurrentUser, useUsers } from '../api/users'
import { useI18n } from '../i18n'
import { switchAccount } from '../utils/getLoggedUserId'
import { useLoggedUserId } from '../utils/useLoggedUserId'
import { Avatar } from './Avatar'
import { ListSkeleton } from './ListSkeleton'
import { Modal } from './Modal'
import { OptionList } from './OptionDialog'
import { QueryStatus } from './QueryStatus'
import styles from './Preferences.module.css'

/** The large database has thousands of them: a few are enough to try the app. */
const MAX_ACCOUNTS = 10

/** There is no real login: this is to try the app as someone else. */
export function AccountMenu() {
  const { t } = useI18n()
  const userId = useLoggedUserId()
  const { data: user } = useCurrentUser()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        data-highlight
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
      >
        <Avatar userId={userId} nickname={user?.nickname ?? ''} isSmall />
        <span className="visually-hidden">{`${t.account} ${user?.nickname ?? ''}`}</span>
      </button>
      {isOpen && (
        <Modal title={t.account} onClose={() => setIsOpen(false)}>
          <AccountList userId={userId} onSelect={() => setIsOpen(false)} />
        </Modal>
      )}
    </>
  )
}

function AccountList({ userId, onSelect }: { userId: number; onSelect: () => void }) {
  const { t } = useI18n()

  return (
    <QueryStatus
      query={useUsers()}
      loading={<ListSkeleton label={t.usersLoading} />}
      errorTitle={t.usersError}
      offlineHint={t.usersOfflineHint}
      staleMessage={t.usersStale}
    >
      {users => (
        <OptionList
          options={users.slice(0, MAX_ACCOUNTS).map(({ id, nickname }) => ({
            value: String(id),
            name: nickname,
            hint: t.accountHint(id),
          }))}
          selected={String(userId)}
          onSelect={value => {
            onSelect()
            if (value !== String(userId)) switchAccount(Number(value))
          }}
        />
      )}
    </QueryStatus>
  )
}
