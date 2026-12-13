import { useSyncExternalStore } from 'react'
import { onlineManager } from '@tanstack/react-query'
import { useI18n } from '../i18n'
import styles from './OfflineBanner.module.css'

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange)

export function OfflineBanner() {
  const { t } = useI18n()
  const isOnline = useSyncExternalStore(
    subscribe,
    () => onlineManager.isOnline(),
    () => true
  )

  // Always rendered: screen readers only announce changes in an existing region
  return (
    <div role="status">{!isOnline && <p className={styles.banner}>{t.offlineBanner}</p>}</div>
  )
}
