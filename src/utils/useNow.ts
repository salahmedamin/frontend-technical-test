import { useEffect, useState } from 'react'

const ONE_MINUTE_MS = 60_000

/** The current time, updated every minute so that relative dates stay right. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), ONE_MINUTE_MS)
    return () => clearInterval(timer)
  }, [])

  return now
}
