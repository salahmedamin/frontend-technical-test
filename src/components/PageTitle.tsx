import Head from 'next/head'
import { useConversations } from '../api/conversations'
import { useInitialData } from '../api/initialData'
import { useLoggedUserId } from '../utils/useLoggedUserId'

/** Starts with the number of unread messages, to see it from another tab. */
export function PageTitle({ title }: { title: string }) {
  const { data } = useConversations(useLoggedUserId())
  const initial = useInitialData()
  const unread = (data ?? initial.conversations ?? []).reduce(
    (total, { unreadCount }) => total + unreadCount,
    0
  )

  return (
    <Head>
      <title>{`${unread > 0 ? `(${unread}) ` : ''}${title} - leboncoin`}</title>
    </Head>
  )
}
