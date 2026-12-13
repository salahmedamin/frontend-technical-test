import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { MAX_MESSAGE_LENGTH, useEditMessage } from '../api/messages'
import { useI18n } from '../i18n'
import type { Message } from '../types/message'
import { getErrorMessage } from '../utils/getErrorMessage'
import { Modal } from './Modal'
import styles from './Dialog.module.css'

interface EditMessageDialogProps {
  message: Message
  userId: number
  onClose: () => void
}

export function EditMessageDialog({ message, userId, onClose }: EditMessageDialogProps) {
  const { t } = useI18n()
  const [text, setText] = useState(message.body)
  const { mutate, isPending, error } = useEditMessage(userId)

  const body = text.trim()
  const isTooLong = body.length > MAX_MESSAGE_LENGTH
  const canSave = body !== '' && !isTooLong && !isPending

  const submit = (event: FormEvent | KeyboardEvent) => {
    event.preventDefault()
    if (!canSave) return
    if (body === message.body) onClose()
    else mutate({ id: message.id, body }, { onSuccess: onClose })
  }

  return (
    <Modal title={t.editMessage} onClose={onClose} isBusy={isPending}>
      <form className={styles.body} onSubmit={submit}>
        <textarea
          className={styles.textarea}
          rows={4}
          value={text}
          onChange={event => setText(event.target.value)}
          // Like the field to send a message
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              submit(event)
            }
          }}
          aria-label={t.yourMessage}
          aria-invalid={isTooLong}
          data-autofocus
        />
        {(isTooLong || error) && (
          <p className={styles.error} role="alert">
            {error ? getErrorMessage(error, t) : `${t.messageTooLong} (${body.length} / ${MAX_MESSAGE_LENGTH})`}
          </p>
        )}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={isPending} onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className={styles.primary} disabled={!canSave}>
            {isPending ? t.saving : t.save}
          </button>
        </div>
      </form>
    </Modal>
  )
}
