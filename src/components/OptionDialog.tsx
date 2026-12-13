import { Highlight } from './Highlight'
import { Icon } from './Icon'
import { Modal } from './Modal'
import styles from './OptionDialog.module.css'

interface Option<T> {
  value: T
  name: string
  hint: string
  /** When it isn't the language of the page. */
  lang?: string
}

interface OptionListProps<T> {
  options: Option<T>[]
  selected: T
  onSelect: (value: T) => void
}

interface OptionDialogProps<T> extends OptionListProps<T> {
  title: string
  onClose: () => void
}

/** Choosing an option applies it and closes the modal. */
export function OptionDialog<T extends string>({
  title,
  onSelect,
  onClose,
  ...props
}: OptionDialogProps<T>) {
  return (
    <Modal title={title} onClose={onClose}>
      <OptionList
        {...props}
        onSelect={value => {
          onSelect(value)
          onClose()
        }}
      />
    </Modal>
  )
}

export function OptionList<T extends string>({ options, selected, onSelect }: OptionListProps<T>) {
  return (
    <div className={styles.options}>
      <Highlight items="li" />
      <ul className={styles.list}>
        {options.map(({ value, name, hint, lang }) => {
          const isSelected = value === selected
          return (
            <li key={value}>
              <button
                type="button"
                lang={lang}
                className={styles.option}
                aria-pressed={isSelected}
                data-autofocus={isSelected || undefined}
                onClick={() => onSelect(value)}
              >
                <span className={styles.details}>
                  <span className={styles.name}>{name}</span>
                  <span className={styles.hint}>{hint}</span>
                </span>
                {isSelected && (
                  <span className={styles.check}>
                    <Icon name="check" />
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
