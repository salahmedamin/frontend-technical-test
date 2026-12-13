import styles from './ListSkeleton.module.css'

/** `label` is read by screen readers while the grey shapes are on screen. */
export function ListSkeleton({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="visually-hidden">{label}</span>
      <div className={styles.rows} aria-hidden="true">
        {[0, 1, 2, 3].map(row => (
          <div key={row} className={styles.row}>
            <div className={styles.avatar} />
            <div className={styles.lines}>
              <div className={styles.line} />
              <div className={styles.line} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
