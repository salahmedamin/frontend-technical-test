import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useConversations } from '../api/conversations'
import { useInitialData } from '../api/initialData'
import { useIsTyping } from '../api/live'
import { useNicknames } from '../api/nicknames'
import { usePins } from '../api/pins'
import { useI18n } from '../i18n'
import type { Conversation } from '../types/conversation'
import { getLastActivity, getOtherParticipant, pinnedFirst } from '../utils/conversation'
import { formatListDate, toIsoString } from '../utils/formatDate'
import { useIsHydrated } from '../utils/useIsHydrated'
import { useNow } from '../utils/useNow'
import { ActionMenu } from './ActionMenu'
import { Avatar } from './Avatar'
import { DeleteConversationDialog } from './DeleteConversationDialog'
import { Icon } from './Icon'
import { ListSkeleton } from './ListSkeleton'
import { NicknameDialog } from './NicknameDialog'
import { QueryStatus } from './QueryStatus'
import { StatusMessage } from './StatusMessage'
import { VirtualList } from './VirtualList'
import styles from './ConversationList.module.css'

interface ConversationListProps {
  userId: number
  selectedId?: number
}

export function ConversationList({ userId, selectedId }: ConversationListProps) {
  const { t } = useI18n()
  const { data, error, isFetching, isPaused, refetch } = useConversations(userId)
  // The first rows come with the page, and stay even if the browser can't load the rest
  const initial = useInitialData()

  return (
    <QueryStatus
      query={{ data: data ?? initial.conversations, error, isFetching, isPaused, refetch }}
      loading={<ListSkeleton label={t.conversationsLoading} />}
      errorTitle={t.conversationsError}
      offlineHint={t.conversationsOfflineHint}
      staleMessage={t.conversationsStale}
    >
      {conversations =>
        conversations.length === 0 ? (
          <StatusMessage title={t.conversationsEmpty}>{t.conversationsEmptyHint}</StatusMessage>
        ) : (
          <ConversationRows conversations={conversations} userId={userId} selectedId={selectedId} />
        )
      }
    </QueryStatus>
  )
}

interface ConversationRowsProps extends ConversationListProps {
  conversations: Conversation[]
}

type OpenDialog = { type: 'nickname' | 'delete'; conversation: Conversation }

function ConversationRows({ conversations, userId, selectedId }: ConversationRowsProps) {
  const router = useRouter()
  const { pinnedIds, togglePin } = usePins(userId)
  const { getName, getNickname } = useNicknames(userId)
  // Here rather than in the rows: these leave the page when scrolled away
  const [dialog, setDialog] = useState<OpenDialog>()
  const now = useNow()
  const closeDialog = () => setDialog(undefined)

  const sorted = useMemo(() => pinnedFirst(conversations, pinnedIds), [conversations, pinnedIds])

  const dialogUser = dialog && getOtherParticipant(dialog.conversation, userId)

  return (
    <>
      <VirtualList items={sorted} getKey={({ id }) => id}>
        {conversation => (
          <ConversationItem
            conversation={conversation}
            userId={userId}
            now={now}
            name={getName(getOtherParticipant(conversation, userId))}
            isSelected={conversation.id === selectedId}
            isPinned={pinnedIds.has(conversation.id)}
            onTogglePin={() => togglePin(conversation.id)}
            onGiveNickname={() => setDialog({ type: 'nickname', conversation })}
            onDelete={() => setDialog({ type: 'delete', conversation })}
          />
        )}
      </VirtualList>

      {dialog?.type === 'nickname' && dialogUser && (
        <NicknameDialog
          userId={userId}
          user={dialogUser}
          nickname={getNickname(dialogUser.id)}
          onClose={closeDialog}
        />
      )}
      {dialog?.type === 'delete' && dialogUser && (
        <DeleteConversationDialog
          conversationId={dialog.conversation.id}
          userId={userId}
          name={getName(dialogUser)}
          onDeleted={() => {
            if (dialog.conversation.id === selectedId) void router.push('/')
          }}
          onClose={closeDialog}
        />
      )}
    </>
  )
}

interface ConversationItemProps {
  conversation: Conversation
  userId: number
  now: Date
  name: string
  isSelected: boolean
  isPinned: boolean
  onTogglePin: () => void
  onGiveNickname: () => void
  onDelete: () => void
}

function ConversationItem({
  conversation,
  userId,
  now,
  name,
  isSelected,
  isPinned,
  onTogglePin,
  onGiveNickname,
  onDelete,
}: ConversationItemProps) {
  const { t, locale } = useI18n()
  const other = getOtherParticipant(conversation, userId)
  const { lastMessage, draft } = conversation
  // What arrives in the open conversation is read at once
  const unreadCount = isSelected ? 0 : conversation.unreadCount
  const isTyping = useIsTyping(conversation.id)
  const isHydrated = useIsHydrated()
  const timestamp = getLastActivity(conversation)
  // In the open conversation, the draft is already in the message field
  const isDraftShown = draft !== '' && !isSelected

  return (
    <div className={styles.row}>
      <Link
        href={`/conversations/${conversation.id}`}
        className={styles.item}
        aria-current={isSelected ? 'page' : undefined}
      >
        <span className={styles.avatar}>
          <Avatar userId={other.id} nickname={name} />
          {unreadCount > 0 && (
            <span className={styles.unread}>
              <span aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>
              <span className="visually-hidden">{t.unreadMessages(unreadCount)}</span>
            </span>
          )}
        </span>
        <span className={styles.details}>
          <span className={styles.heading}>
            <span className={styles.nickname}>{name}</span>
            {isPinned && (
              <span className={styles.pinned}>
                <Icon name="pin" size={14} isFilled />
                <span className="visually-hidden">{t.pinned}</span>
              </span>
            )}
            {isHydrated ? (
              <time className={styles.date} dateTime={toIsoString(timestamp)}>
                {formatListDate(timestamp, locale, now)}
              </time>
            ) : (
              // The server doesn't know the user's time zone
              <span className={styles.date} aria-hidden="true" data-testid="date-skeleton">
                <span className={styles.dateSkeleton} />
              </span>
            )}
          </span>
          <span className={styles.secondary} data-unread={unreadCount > 0}>
            {isTyping ? (
              <em className={styles.notice}>{t.typing}</em>
            ) : isDraftShown ? (
              <>
                <span className={styles.notice}>{t.draftPrefix}</span>
                {draft}
              </>
            ) : lastMessage?.isDeleted ? (
              <em>{t.messageDeleted}</em>
            ) : lastMessage ? (
              <>
                {lastMessage.authorId === userId && t.youPrefix}
                {lastMessage.body}
              </>
            ) : (
              <em>{t.messagesEmpty}</em>
            )}
          </span>
        </span>
      </Link>
      {/* Next to the link, not inside: a button in a link isn't valid */}
      <div className={styles.menu}>
        <ActionMenu
          label={t.conversationOptions(name)}
          actions={[
            { label: isPinned ? t.unpin : t.pin, icon: 'pin', onSelect: onTogglePin },
            { label: t.giveNickname, icon: 'pencil', onSelect: onGiveNickname },
            { label: t.deleteConversation, icon: 'trash', onSelect: onDelete, isDangerous: true },
          ]}
        />
      </div>
    </div>
  )
}
