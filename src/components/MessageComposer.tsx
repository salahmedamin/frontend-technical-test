import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type Ref } from 'react'
import { MAX_MESSAGE_LENGTH } from '../api/messages'
import { useI18n } from '../i18n'
import styles from './MessageComposer.module.css'

const SHOW_COUNTER_FROM = MAX_MESSAGE_LENGTH * 0.9

interface MessageComposerProps {
  inputRef: Ref<HTMLTextAreaElement>
  /** What was left unsent last time. Undefined while loading. */
  draft: string | undefined
  onChange: (text: string) => void
  onSend: (body: string) => void
  /** The text can still be typed, and is kept. */
  isSendingDisabled: boolean
}

export function MessageComposer({
  inputRef,
  draft = '',
  onChange,
  onSend,
  isSendingDisabled,
}: MessageComposerProps) {
  const { t } = useI18n()
  const [text, setText] = useState(draft)
  const hasTypedRef = useRef(false)

  // The draft can arrive after the page: it must not replace what is being typed
  useEffect(() => {
    if (!hasTypedRef.current) setText(draft)
  }, [draft])

  const change = (value: string) => {
    hasTypedRef.current = true
    setText(value)
    onChange(value)
  }

  const body = text.trim()
  const isTooLong = body.length > MAX_MESSAGE_LENGTH
  const canSend = body !== '' && !isTooLong && !isSendingDisabled

  const submit = (event: FormEvent | KeyboardEvent) => {
    event.preventDefault()
    if (!canSend) return
    onSend(body)
    // Also what prevents sending twice: there is nothing left to send
    change('')
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    // While composing (accents, Japanese…), Enter confirms a character
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <div className={styles.row}>
        <textarea
          ref={inputRef}
          className={styles.input}
          rows={1}
          value={text}
          onChange={event => change(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={t.yourMessage}
          placeholder={t.messagePlaceholder}
          enterKeyHint="send"
          aria-invalid={isTooLong}
          aria-describedby="message-length"
        />
        <button type="submit" className={styles.send} disabled={!canSend} aria-label={t.send}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M3 20.5v-6.5l9-2-9-2V3.5l19 8.5z" fill="currentColor" />
          </svg>
        </button>
      </div>
      {/* Too long is an error to fix, not a silent cut in the middle of a pasted text */}
      <p id="message-length" className={styles.length} data-error={isTooLong}>
        {isTooLong && <span role="alert">{t.messageTooLong} </span>}
        {body.length >= SHOW_COUNTER_FROM && `${body.length} / ${MAX_MESSAGE_LENGTH}`}
      </p>
    </form>
  )
}
