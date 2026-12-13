import { useIsTyping } from '../api/live'
import { useI18n } from '../i18n'
import styles from './TypingIndicator.module.css'

interface TypingIndicatorProps {
  conversationId: number
  name: string
}

/** Always takes the same place, so that the messages don't move when it shows. */
export function TypingIndicator({ conversationId, name }: TypingIndicatorProps) {
  const { t } = useI18n()
  const isTyping = useIsTyping(conversationId)

  // Not announced to screen readers: it would interrupt them all the time
  return (
    <p className={styles.indicator}>
      {isTyping && (
        <span className={styles.text}>
          {t.isTyping(name)}
          <span className={styles.dots} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </span>
      )}
    </p>
  )
}
