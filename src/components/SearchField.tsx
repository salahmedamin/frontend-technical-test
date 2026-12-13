import { useEffect, type Ref, type RefObject } from 'react'
import { useI18n } from '../i18n'
import { Icon } from './Icon'
import styles from './SearchField.module.css'

interface SearchFieldProps {
  inputRef: RefObject<HTMLInputElement | null>
  label: string
  value: string
  onChange: (value: string) => void
  onClose: () => void
  /** For a field that is part of the page: closing it only empties it. */
  isPermanent?: boolean
  onEnter?: () => void
  onFocus?: () => void
}

export function SearchField({
  inputRef,
  label,
  value,
  onChange,
  onClose,
  isPermanent = false,
  onEnter,
  onFocus,
}: SearchFieldProps) {
  const { t } = useI18n()

  // Otherwise it only appears when the user asks for it
  useEffect(() => {
    if (!isPermanent) inputRef.current?.focus()
  }, [inputRef, isPermanent])

  return (
    <div className={styles.field} role="search">
      <Icon name="search" size={18} />
      <input
        ref={inputRef as Ref<HTMLInputElement>}
        type="search"
        className={styles.input}
        aria-label={label}
        placeholder={label}
        maxLength={100}
        autoComplete="off"
        value={value}
        onFocus={onFocus}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            // Otherwise the browser only empties the field
            event.preventDefault()
            onClose()
          }
          // While composing (Japanese…), Enter confirms a character
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) onEnter?.()
        }}
      />
      {(!isPermanent || value !== '') && (
        <button
          type="button"
          className={styles.close}
          aria-label={isPermanent ? t.clearSearch : t.closeSearch}
          onClick={onClose}
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  )
}
