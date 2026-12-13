import { useRouter } from 'next/router'
import { useConversations } from '../../api/conversations'
import { useInitialData } from '../../api/initialData'
import { useNicknames } from '../../api/nicknames'
import { ConversationThread } from '../../components/ConversationThread'
import { withMessagingLayout } from '../../components/MessagingLayout'
import { PageTitle } from '../../components/PageTitle'
import { PaneHeader } from '../../components/PaneHeader'
import { StatusMessage } from '../../components/StatusMessage'
import { useI18n } from '../../i18n'
import type { PageWithLayout } from '../../types/page'
import { getOtherParticipant, parseId } from '../../utils/conversation'
import { useLoggedUserId } from '../../utils/useLoggedUserId'

const ConversationPage: PageWithLayout = () => {
  const { query, isReady } = useRouter()
  const { t } = useI18n()
  const userId = useLoggedUserId()
  const conversationId = parseId(query.id)
  // The API can't return a single conversation, so it comes from the list
  const { data: conversations } = useConversations(userId)
  const initial = useInitialData()
  const conversation = (conversations ?? initial.conversations)?.find(
    ({ id }) => id === conversationId
  )
  const other = conversation && getOtherParticipant(conversation, userId)
  const { getName } = useNicknames(userId)
  const title = other ? getName(other) : t.conversation
  const isNotFound =
    isReady && (conversationId === undefined || (conversations !== undefined && !conversation))

  return (
    <>
      <PageTitle title={title} />
      {conversationId === undefined || isNotFound ? (
        <>
          <PaneHeader title={title} />
          {isNotFound && (
            <StatusMessage title={t.conversationNotFound}>
              {t.conversationNotFoundHint}
            </StatusMessage>
          )}
        </>
      ) : (
        // The key gives each conversation its own draft, search and scroll position
        <ConversationThread
          key={conversationId}
          conversationId={conversationId}
          userId={userId}
          other={other}
          otherNickname={title}
          draft={conversation?.draft}
          unreadCount={conversation?.unreadCount ?? 0}
        />
      )}
    </>
  )
}

ConversationPage.getLayout = withMessagingLayout

export default ConversationPage
