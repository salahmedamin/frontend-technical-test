import { useEffect, useRef } from 'react'
import { useDeleteConversation } from '../api/conversations'
import { useI18n } from '../i18n'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'

interface DeleteConversationDialogProps {
  conversationId: number
  userId: number
  name: string
  onDeleted: () => void
  onClose: () => void
}

export function DeleteConversationDialog({
  conversationId,
  userId,
  name,
  onDeleted,
  onClose,
}: DeleteConversationDialogProps) {
  const { t } = useI18n()
  const { mutate, isPending, error } = useDeleteConversation(userId)

  // The button that opened this dialog leaves with its row: without this, the focus
  // would go back to the top of the page
  const isDeletedRef = useRef(false)
  useEffect(
    () => () => {
      if (isDeletedRef.current) document.getElementById('conversations')?.focus()
    },
    []
  )

  return (
    <ConfirmDeleteDialog
      title={t.deleteTitle(name)}
      warning={t.deleteWarning}
      isPending={isPending}
      error={error}
      onConfirm={() =>
        mutate(conversationId, {
          onSuccess: () => {
            isDeletedRef.current = true
            onDeleted()
            onClose()
          },
        })
      }
      onClose={onClose}
    />
  )
}
