/** The one place to connect a monitoring tool. Until then, errors are only in the console. */
export function reportError(error: unknown, source: string) {
  console.error(`[${source}]`, error)
}

/** ErrorBoundary only sees what breaks while rendering: this is for clicks and background work. */
export function reportUncaughtErrors() {
  const handleError = ({ error, message }: ErrorEvent) => reportError(error ?? message, 'browser')
  const handleRejection = ({ reason }: PromiseRejectionEvent) => reportError(reason, 'browser')

  window.addEventListener('error', handleError)
  window.addEventListener('unhandledrejection', handleRejection)
  return () => {
    window.removeEventListener('error', handleError)
    window.removeEventListener('unhandledrejection', handleRejection)
  }
}
