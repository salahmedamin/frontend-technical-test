import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react'
import { Highlight } from './Highlight'
import { Icon } from './Icon'
import styles from './ActionMenu.module.css'

interface Action {
  label: string
  icon: ComponentProps<typeof Icon>['name']
  onSelect: () => void
  isDangerous?: boolean
}

interface ActionMenuProps {
  label: string
  actions: Action[]
}

const ITEM_HEIGHT = 44

/** A three-dot button with a menu placed next to it. */
export function ActionMenu({ label, actions }: ActionMenuProps) {
  const [placement, setPlacement] = useState<'above' | 'below'>()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const isOpen = placement !== undefined

  useEffect(() => {
    if (isOpen) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [isOpen])

  const open = () => {
    // Near the bottom of the screen, the menu would be cut
    const bottom = buttonRef.current?.getBoundingClientRect().bottom ?? 0
    const menuHeight = actions.length * ITEM_HEIGHT + 24
    setPlacement(bottom + menuHeight > window.innerHeight ? 'above' : 'below')
  }
  const close = () => setPlacement(undefined)

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!isOpen) return
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
    )
    const current = items.findIndex(item => item === document.activeElement)
    const targets: Record<string, number> = {
      ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }

    if (event.key === 'Escape') {
      close()
      buttonRef.current?.focus()
    } else if (event.key in targets) {
      event.preventDefault()
      items[targets[event.key]].focus()
    }
  }

  return (
    <div
      className={styles.wrapper}
      onKeyDown={handleKeyDown}
      // Clicking elsewhere or moving on with Tab closes it. Safari doesn't focus
      // clicked buttons: without preventDefault, it would close before the click
      onMouseDown={event => event.preventDefault()}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) close()
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={isOpen ? close : open}
      >
        <Icon name="more" size={18} />
      </button>

      {isOpen && (
        <div ref={menuRef} role="menu" aria-label={label} className={styles.menu} data-placement={placement}>
          <Highlight items="[role='menuitem']" />
          {actions.map(({ label: actionLabel, icon, onSelect, isDangerous }) => (
            <button
              key={actionLabel}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={styles.item}
              data-dangerous={isDangerous}
              onClick={() => {
                close()
                // So that a modal opened by the action gives the focus back here
                buttonRef.current?.focus()
                onSelect()
              }}
            >
              <Icon name={icon} size={18} />
              {actionLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
