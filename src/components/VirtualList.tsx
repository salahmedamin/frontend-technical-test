import { useRef, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Highlight } from './Highlight'
import styles from './VirtualList.module.css'

const ESTIMATED_ROW_HEIGHT = 68
/** The server can't measure the screen: it prepares the rows for this height. */
const SERVER_HEIGHT = 800

interface VirtualListProps<T> {
  items: T[]
  getKey: (item: T) => number
  children: (item: T) => ReactNode
}

/** Only the rows on screen are in the page, so thousands of them stay fast. */
export function VirtualList<T>({ items, getKey, children }: VirtualListProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    initialRect: { width: 0, height: SERVER_HEIGHT },
    getItemKey: index => getKey(items[index]),
    gap: 4,
    paddingStart: 8,
    paddingEnd: 8,
    // Rows ready outside the screen, also needed to move with the Tab key
    overscan: 5,
  })

  return (
    <div
      ref={scrollRef}
      className={styles.scroll}
      data-overflows={virtualizer.getTotalSize() > (virtualizer.scrollRect?.height ?? 0)}
    >
      <Highlight items="li" isInstant={virtualizer.isScrolling} />
      <ul className={styles.list} style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(({ key, index, start }) => (
          <li
            key={key}
            ref={virtualizer.measureElement}
            data-index={index}
            className={styles.row}
            style={{ transform: `translateY(${start}px)` }}
            // The browser can't count the rows that are not in the page
            aria-setsize={items.length}
            aria-posinset={index + 1}
          >
            {children(items[index])}
          </li>
        ))}
      </ul>
    </div>
  )
}
