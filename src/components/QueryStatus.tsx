import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { useI18n } from '../i18n'
import { getErrorMessage } from '../utils/getErrorMessage'
import { StatusMessage } from './StatusMessage'
import styles from './QueryStatus.module.css'

interface QueryStatusProps<T> {
  query: Pick<UseQueryResult<T>, 'data' | 'error' | 'isFetching' | 'isPaused' | 'refetch'>
  loading: ReactNode
  errorTitle: string
  offlineHint: string
  /** Shown above the data we already have when refreshing it fails. */
  staleMessage: string
  children: (data: T) => ReactNode
}

/** Every request can be loading, offline, failed or outdated: this handles all of them. */
export function QueryStatus<T>({
  query: { data, error, isFetching, isPaused, refetch },
  loading,
  errorTitle,
  offlineHint,
  staleMessage,
  children,
}: QueryStatusProps<T>) {
  const { t } = useI18n()
  const retry = () => void refetch()

  if (data === undefined) {
    if (error) {
      return (
        <StatusMessage title={errorTitle} isError onRetry={retry}>
          {getErrorMessage(error, t)}
        </StatusMessage>
      )
    }
    if (isPaused) {
      return (
        <StatusMessage title={t.offline} isError>
          {offlineHint}
        </StatusMessage>
      )
    }
    return <>{loading}</>
  }

  return (
    <>
      {error && (
        <div className={styles.stale} role="status">
          <span>{staleMessage}</span>
          <button type="button" onClick={retry} disabled={isFetching}>
            {t.retry}
          </button>
        </div>
      )}
      {children(data)}
    </>
  )
}
