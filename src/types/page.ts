import type { NextPage } from 'next'
import type { ReactNode } from 'react'

/** A layout set here stays mounted between pages, so the list keeps its scroll position. */
export type PageWithLayout = NextPage & {
  getLayout?: (page: ReactNode) => ReactNode
}
