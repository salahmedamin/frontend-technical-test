import type { ReactNode } from 'react'
import Link from 'next/link'
import { useI18n } from '../i18n'
import type { PublicUser } from '../types/user'
import { Avatar } from './Avatar'
import { Icon } from './Icon'
import styles from './PaneHeader.module.css'

interface PaneHeaderProps {
  title: string
  user?: PublicUser
  /** Buttons at the end of the header. */
  children?: ReactNode
}

export function PaneHeader({ title, user, children }: PaneHeaderProps) {
  const { t } = useI18n()

  return (
    <div className={styles.header}>
      <Link href="/" className={styles.back} aria-label={t.backToConversations}>
        <Icon name="back" size={24} />
      </Link>
      {user && <Avatar userId={user.id} nickname={title} />}
      <div className={styles.names}>
        <h1 className={styles.title}>{title}</h1>
        {/* The title can be a nickname given by the logged user */}
        {user && user.nickname !== title && <p className={styles.realName}>{user.nickname}</p>}
      </div>
      {children}
    </div>
  )
}
