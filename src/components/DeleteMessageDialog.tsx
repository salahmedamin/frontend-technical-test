import { useEffect, useRef } from 'react'
import { useDeleteMessage } from '../api/messages'
import { useI18n } from '../i18n'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'

interface DeleteMessageDialogProps {
  messageId: number
  userId: number
  /** Called once the dialog has left, to move the focus. */
  onDeleted: () => void
  onClose: () => void
}

export function DeleteMessageDialog({
  messageId,
  userId,
  onDeleted,
  onClose,
}: DeleteMessageDialogProps) {
  const { t } = useI18n()
  const { mutate, isPending, error } = useDeleteMessage(userId)

  const whenGoneRef = useRef<() => void>(undefined)
  useEffect(() => () => whenGoneRef.current?.(), [])

  return (
    <ConfirmDeleteDialog
      title={t.deleteMessageTitle}
      warning={t.deleteMessageWarning}
      isPending={isPending}
      error={error}
      onConfirm={() =>
        mutate(messageId, {
          onSuccess: () => {
            whenGoneRef.current = onDeleted
            onClose()
          },
        })
      }
      onClose={onClose}
    />
  )
}
