export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3005'
const TIMEOUT_MS = 10_000

export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'invalid_response'

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** Temporary failures, as opposed to requests that would fail again. */
  get isRetryable(): boolean {
    if (this.kind === 'http') return this.status !== undefined && this.status >= 500
    return this.kind === 'network' || this.kind === 'timeout'
  }
}

interface RequestOptions<T> {
  /** Validates the payload, so malformed data never reaches the UI. */
  parse: (data: unknown) => T
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  /** Lets the request finish even if the page is closed. */
  keepalive?: boolean
  /** Set to '' to call this app's own API routes. */
  baseUrl?: string
}

export async function request<T>(
  path: string,
  { parse, method = 'GET', body, signal, keepalive, baseUrl = API_URL }: RequestOptions<T>
): Promise<T> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, TIMEOUT_MS)
  const cancel = () => controller.abort()
  if (signal?.aborted) cancel()
  signal?.addEventListener('abort', cancel)

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      keepalive,
      signal: controller.signal,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })

    if (!response.ok) {
      throw new ApiError('http', `${method} ${path} failed with ${response.status}`, response.status)
    }

    // Read as text first: a dropped connection is then not mistaken for bad JSON
    const text = await response.text()
    try {
      return parse(text === '' ? undefined : JSON.parse(text))
    } catch {
      throw new ApiError('invalid_response', `${method} ${path} returned unexpected data`)
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (timedOut) throw new ApiError('timeout', `${method} ${path} timed out`)
    // Cancelled by the caller (e.g. unmount): not an API failure
    if (signal?.aborted) throw error
    throw new ApiError('network', `${method} ${path} could not reach the server`)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}
