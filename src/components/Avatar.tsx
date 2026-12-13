import styles from './Avatar.module.css'

// White text is readable (WCAG AA) on each of these
const COLORS = ['#b3400a', '#1f6f5c', '#2b5fa8', '#8a3d7a', '#6b5310', '#a32f3f']

interface AvatarProps {
  userId: number
  nickname: string
  isSmall?: boolean
}

/** Decorative: the nickname is always written next to it. */
export function Avatar({ userId, nickname, isSmall }: AvatarProps) {
  const initial = Array.from(nickname.trim())[0] ?? '?'

  return (
    <span
      className={styles.avatar}
      data-small={isSmall}
      style={{ backgroundColor: COLORS[Math.abs(userId) % COLORS.length] }}
      aria-hidden="true"
    >
      {initial.toUpperCase()}
    </span>
  )
}
