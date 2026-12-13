import { useI18n } from '../i18n'
import { getErrorMessage } from '../utils/getErrorMessage'
import { Modal } from './Modal'
import styles from './Dialog.module.css'

interface ConfirmDeleteDialogProps {
  title: string
  warning: string
  isPending: boolean
  error: Error | null
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDeleteDialog({
  title,
  warning,
  isPending,
  error,
  onConfirm,
  onClose,
}: ConfirmDeleteDialogProps) {
  const { t } = useI18n()

  return (
    <Modal title={title} onClose={onClose} isBusy={isPending}>
      <div className={styles.body}>
        <p className={styles.text}>{warning}</p>
        {error && (
          <p className={styles.error} role="alert">
            {getErrorMessage(error, t)}
          </p>
        )}
        <div className={styles.actions}>
          {/* Focused first: pressing Enter by mistake must not delete anything */}
          <button
            type="button"
            className={styles.secondary}
            disabled={isPending}
            onClick={onClose}
            data-autofocus
          >
            {t.cancel}
          </button>
          <button
            type="button"
            className={styles.dangerous}
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? t.deleting : t.delete}
          </button>
        </div>
      </div>
    </Modal>
  )
}
