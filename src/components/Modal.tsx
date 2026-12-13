import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { Icon } from './Icon'
import styles from './Modal.module.css'

interface ModalProps {
  title: string
  onClose: () => void
  /** While something is being saved, closing would look like cancelling it. */
  isBusy?: boolean
  children: ReactNode
}

/**
 * Open for as long as it is rendered. It is a native modal: the browser handles
 * Escape, keeps the focus inside, and gives it back afterwards. The element with
 * `data-autofocus` gets the focus first.
 */
export function Modal({ title, onClose, isBusy = false, children }: ModalProps) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={event => {
        if (isBusy) event.preventDefault()
      }}
      onClick={event => {
        // The content covers the whole dialog, so only the backdrop targets it directly
        if (event.target === event.currentTarget && !isBusy) onClose()
      }}
    >
      <div className={styles.content}>
        <div className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <button
            type="button"
            className={styles.close}
            aria-label={t.close}
            disabled={isBusy}
            onClick={onClose}
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
