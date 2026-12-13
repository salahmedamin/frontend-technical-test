import { useEffect, useRef } from 'react'
import styles from './Highlight.module.css'

interface HighlightProps {
  /** CSS selector of what can be highlighted inside the parent element. */
  items: string
  /** Moves at once instead of gliding, for example while the list scrolls. */
  isInstant?: boolean
}

/**
 * One background that glides to the item under the mouse, instead of one per item.
 * It follows its parent element, which needs the `container` class. The style is
 * changed directly: rendering a whole list at each move would be wasteful.
 */
export function Highlight({ items, isInstant = false }: HighlightProps) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const highlight = ref.current
    const container = highlight?.parentElement
    if (!highlight || !container) return

    const hide = () => {
      highlight.dataset.visible = 'false'
    }

    const moveTo = (target: EventTarget | null) => {
      const item = target instanceof Element ? target.closest(items) : null
      if (!item || !container.contains(item)) return hide()

      const from = container.getBoundingClientRect()
      const to = item.getBoundingClientRect()
      // Not 1 while the container is growing, as menus do when they open
      const scale = from.width / container.offsetWidth || 1
      const x = (to.left - from.left) / scale - container.clientLeft + container.scrollLeft
      const y = (to.top - from.top) / scale - container.clientTop + container.scrollTop

      // Appears in place, then glides from one item to the next
      const isAppearing = highlight.dataset.visible !== 'true'
      if (isAppearing) highlight.style.transition = 'none'
      highlight.style.width = `${to.width / scale}px`
      highlight.style.height = `${to.height / scale}px`
      highlight.style.transform = `translate(${x}px, ${y}px)`
      if (isAppearing) {
        // Reading a size makes the browser apply the new place before the transition is back
        void highlight.offsetWidth
        highlight.style.transition = ''
      }
      highlight.dataset.visible = 'true'
    }

    const handlePointerOver = (event: PointerEvent) => {
      // A finger doesn't hover
      if (event.pointerType !== 'touch') moveTo(event.target)
    }
    const handleFocusIn = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.matches(':focus-visible')) {
        moveTo(event.target)
      }
    }

    container.addEventListener('pointerover', handlePointerOver)
    container.addEventListener('pointerleave', hide)
    container.addEventListener('focusin', handleFocusIn)
    container.addEventListener('focusout', hide)
    return () => {
      container.removeEventListener('pointerover', handlePointerOver)
      container.removeEventListener('pointerleave', hide)
      container.removeEventListener('focusin', handleFocusIn)
      container.removeEventListener('focusout', hide)
    }
  }, [items])

  return (
    <span
      ref={ref}
      className={styles.highlight}
      data-visible="false"
      data-instant={isInstant}
      aria-hidden="true"
    />
  )
}
