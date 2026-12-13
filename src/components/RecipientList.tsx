import { useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useConversations, useCreateConversation } from '../api/conversations'
import { useNicknames } from '../api/nicknames'
import { useI18n } from '../i18n'
import type { Conversation } from '../types/conversation'
import type { PublicUser } from '../types/user'
import { getOtherParticipant } from '../utils/conversation'
import { getErrorMessage } from '../utils/getErrorMessage'
import { Avatar } from './Avatar'
import { VirtualList } from './VirtualList'
import list from './ConversationList.module.css'
import styles from './RecipientList.module.css'

interface RecipientListProps {
  users: PublicUser[]
  userId: number
  /** Called when a conversation is being opened. */
  onOpen?: () => void
}

/** People to write to: opens the existing conversation, or creates one. */
export function RecipientList({ users, userId, onOpen }: RecipientListProps) {
  const { t } = useI18n()
  const router = useRouter()
  const { getName } = useNicknames(userId)
  const { data: conversations } = useConversations(userId)
  const create = useCreateConversation()

  // `isPending` only changes on the next render: too late for a fast double click
  const isCreatingRef = useRef(false)
  const createConversation = (user: PublicUser) => {
    if (isCreatingRef.current) return
    isCreatingRef.current = true
    create.mutate(user, {
      onSuccess: ({ id }) => {
        void router.push(`/conversations/${id}`)
        onOpen?.()
      },
      onSettled: () => {
        isCreatingRef.current = false
      },
    })
  }

  const findConversation = (otherId: number) =>
    conversations?.find(item => getOtherParticipant(item, userId).id === otherId)

  return (
    <>
      {create.error && (
        <p className={styles.error} role="alert">
          <strong>{t.createError}.</strong> {getErrorMessage(create.error, t)}
        </p>
      )}
      <VirtualList items={users} getKey={({ id }) => id}>
        {user => (
          <RecipientItem
            user={user}
            name={getName(user)}
            conversation={findConversation(user.id)}
            // Without the conversations, we could create a duplicate
            isDisabled={!conversations || create.isPending}
            onCreate={() => createConversation(user)}
            onOpen={onOpen}
          />
        )}
      </VirtualList>
    </>
  )
}

interface RecipientItemProps {
  user: PublicUser
  name: string
  conversation: Conversation | undefined
  isDisabled: boolean
  onCreate: () => void
  onOpen?: () => void
}

function RecipientItem({
  user,
  name,
  conversation,
  isDisabled,
  onCreate,
  onOpen,
}: RecipientItemProps) {
  const { t } = useI18n()
  // An empty conversation is presented like no conversation at all
  const notes = [
    name !== user.nickname && user.nickname,
    conversation?.lastMessage && t.existingConversation,
  ]
  const secondary = notes.filter(Boolean).join(' · ')
  const content = (
    <>
      <Avatar userId={user.id} nickname={name} />
      <span className={list.details}>
        <span className={list.nickname}>{name}</span>
        {secondary && <span className={list.secondary}>{secondary}</span>}
      </span>
    </>
  )

  // It is still reopened, so that the list never shows the same person twice
  return conversation ? (
    <Link href={`/conversations/${conversation.id}`} className={list.item} onClick={onOpen}>
      {content}
    </Link>
  ) : (
    <button type="button" className={list.item} disabled={isDisabled} onClick={onCreate}>
      {content}
    </button>
  )
}
