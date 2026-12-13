import type { ReactNode } from 'react'
import { useI18n } from '../i18n'
import styles from './StatusMessage.module.css'

interface StatusMessageProps {
  title: string
  /** Use "h1" when this is the whole page. */
  titleAs?: 'p' | 'h1'
  children?: ReactNode
  /** Announced immediately by screen readers. */
  isError?: boolean
  onRetry?: () => void
  retryLabel?: string
}

export function StatusMessage({
  title,
  titleAs: Title = 'p',
  children,
  isError = false,
  onRetry,
  retryLabel,
}: StatusMessageProps) {
  const { t } = useI18n()

  return (
    <div className={styles.status} role={isError ? 'alert' : undefined}>
      <Title className={styles.title}>{title}</Title>
      {children && <p className={styles.text}>{children}</p>}
      {onRetry && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          {retryLabel ?? t.retry}
        </button>
      )}
    </div>
  )
}
