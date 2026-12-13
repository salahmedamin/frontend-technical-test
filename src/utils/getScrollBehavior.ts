/** CSS can't turn off the scrolls started by the code, so they have to check this. */
export const getScrollBehavior = (): 'auto' | 'smooth' =>
  globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ? 'smooth' : 'auto'
