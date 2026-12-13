import { useI18n } from '../i18n'
import { Highlight } from './Highlight'
import { Icon } from './Icon'
import { Modal } from './Modal'
import styles from './MessageActionsDialog.module.css'

interface MessageActionsDialogProps {
  onEdit: () => void
  onDelete: () => void
  onClose: () => void
}

/** What the author of a message can do with it. */
export function MessageActionsDialog({ onEdit, onDelete, onClose }: MessageActionsDialogProps) {
  const { t } = useI18n()

  return (
    <Modal title={t.messageOptions} onClose={onClose}>
      <div className={styles.actions}>
        <Highlight items="button" />
        <button type="button" className={styles.action} onClick={onEdit} data-autofocus>
          <Icon name="pencil" />
          {t.editMessage}
        </button>
        <button type="button" className={styles.dangerous} onClick={onDelete}>
          <Icon name="trash" />
          {t.deleteMessage}
        </button>
      </div>
    </Modal>
  )
}
