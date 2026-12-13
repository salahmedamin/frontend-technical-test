import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/router'
import { parseId } from '../utils/conversation'
import { useLoggedUserId } from '../utils/useLoggedUserId'
import { OfflineBanner } from './OfflineBanner'
import { Sidebar } from './Sidebar'
import styles from './MessagingLayout.module.css'

/** List and conversation side by side on desktop, one screen at a time on mobile. */
export function MessagingLayout({ children }: { children: ReactNode }) {
  const { pathname, query } = useRouter()
  const userId = useLoggedUserId()
  const isListPage = pathname === '/'
  // The first page shows at once, without waiting for an animation
  const [firstPathname] = useState(pathname)
  const [hasMoved, setHasMoved] = useState(false)
  if (!hasMoved && pathname !== firstPathname) setHasMoved(true)

  return (
    <div className={styles.screen}>
      <OfflineBanner />
      {/* On mobile only one pane is visible, and "main" has to include it. A role is
          used because switching between <main> and <div> would remount the list. */}
      <div
        className={styles.layout}
        data-page={isListPage ? 'list' : 'conversation'}
        data-animated={hasMoved}
        role={isListPage ? 'main' : undefined}
      >
        <div className={styles.list}>
          <Sidebar
            userId={userId}
            selectedId={parseId(query.id)}
            // The open conversation holds the page's main heading when there is one
            titleAs={isListPage ? 'h1' : 'h2'}
          />
        </div>
        <div className={styles.content} role={isListPage ? undefined : 'main'}>
          {children}
        </div>
      </div>
    </div>
  )
}

export const withMessagingLayout = (page: ReactNode) => <MessagingLayout>{page}</MessagingLayout>
