import { Component, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { reportError } from '../utils/reportError'
import { StatusMessage } from './StatusMessage'

/** Last resort: a bug in one component must not leave a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: unknown) {
    reportError(error, 'interface')
  }

  render() {
    return this.state.hasError ? <CrashMessage /> : this.props.children
  }
}

function CrashMessage() {
  const { t } = useI18n()

  return (
    <main>
      <StatusMessage
        title={t.crashTitle}
        titleAs="h1"
        isError
        onRetry={() => window.location.reload()}
        retryLabel={t.reload}
      >
        {t.crashHint}
      </StatusMessage>
    </main>
  )
}
