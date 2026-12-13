import { ApiError } from '../api/client'
import type { Translations } from '../i18n'

export function getErrorMessage(error: unknown, t: Translations): string {
  if (error instanceof ApiError) {
    if (error.kind === 'network') return t.errorNetwork
    if (error.kind === 'timeout') return t.errorTimeout
    if (error.isRetryable) return t.errorServer
  }
  return t.errorUnexpected
}
