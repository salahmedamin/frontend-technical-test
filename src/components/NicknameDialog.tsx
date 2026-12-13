import { useState, type FormEvent } from 'react'
import { MAX_NICKNAME_LENGTH, useSetNickname } from '../api/nicknames'
import { useI18n } from '../i18n'
import type { PublicUser } from '../types/user'
import { getErrorMessage } from '../utils/getErrorMessage'
import { Modal } from './Modal'
import styles from './Dialog.module.css'

interface NicknameDialogProps {
  userId: number
  user: PublicUser
  nickname: string | undefined
  onClose: () => void
}

export function NicknameDialog({ userId, user, nickname = '', onClose }: NicknameDialogProps) {
  const { t } = useI18n()
  const [value, setValue] = useState(nickname)
  const { mutate, isPending, error } = useSetNickname(userId)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (isPending) return
    mutate({ contactId: user.id, nickname: value.trim() }, { onSuccess: onClose })
  }

  return (
    <Modal title={t.nicknameTitle(user.nickname)} onClose={onClose} isBusy={isPending}>
      <form className={styles.body} onSubmit={submit}>
        <label className={styles.label} htmlFor="nickname">
          {t.nickname}
        </label>
        <input
          id="nickname"
          className={styles.input}
          value={value}
          onChange={event => setValue(event.target.value)}
          maxLength={MAX_NICKNAME_LENGTH}
          placeholder={user.nickname}
          autoComplete="off"
          aria-describedby="nickname-hint"
          data-autofocus
        />
        <p id="nickname-hint" className={styles.hint}>
          {t.nicknameHint}
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {getErrorMessage(error, t)}
          </p>
        )}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={isPending} onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className={styles.primary} disabled={isPending}>
            {isPending ? t.saving : t.save}
          </button>
        </div>
      </form>
    </Modal>
  )
}
