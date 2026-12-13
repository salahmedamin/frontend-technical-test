import { useI18n } from '../i18n'
import type { Message } from '../types/message'
import { formatDay, formatTime, toIsoString } from '../utils/formatDate'
import { Modal } from './Modal'
import styles from './MessageHistoryDialog.module.css'

interface MessageHistoryDialogProps {
  message: Message
  onClose: () => void
}

/** Every version of a message, latest first. */
export function MessageHistoryDialog({ message, onClose }: MessageHistoryDialogProps) {
  const { t, locale } = useI18n()
  const { body, timestamp, history = [] } = message
  // Each version was written when the one before was replaced
  const versions = [...history.map(version => version.body), body]
    .map((text, index) => ({
      text,
      writtenAt: index === 0 ? timestamp : history[index - 1].replacedAt,
    }))
    .reverse()

  return (
    <Modal title={t.messageHistory} onClose={onClose}>
      <ol className={styles.versions}>
        {versions.map(({ text, writtenAt }, index) => (
          <li key={index} className={styles.version}>
            <p className={styles.date}>
              {index === 0 && <strong>{t.currentVersion}</strong>}
              {index === versions.length - 1 && <strong>{t.originalVersion}</strong>}
              <time dateTime={toIsoString(writtenAt)}>
                {`${formatDay(writtenAt, locale)}, ${formatTime(writtenAt, locale)}`}
              </time>
            </p>
            <p className={styles.text}>{text}</p>
          </li>
        ))}
      </ol>
    </Modal>
  )
}
