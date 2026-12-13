import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { ApiError, request } from '../client'
import { useConversations } from '../conversations'
import { useMessages } from '../messages'
import { createQueryClient } from '../queryClient'

const fetchMock = jest.fn()
const reply = (data: unknown, status = 200) => ({
  ok: status < 400,
  status,
  text: async () => (typeof data === 'string' ? data : JSON.stringify(data)),
})

const conversation = (id: number, lastMessageTimestamp: number) => ({
  id,
  recipientId: 2,
  recipientNickname: 'Jeremie',
  senderId: 1,
  senderNickname: 'Thibaut',
  lastMessageTimestamp,
  lastMessage: null,
  draft: '',
  unreadCount: 0,
})

let client: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
)

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock
  client = createQueryClient()
  // Keeps the real retry rules, without the waiting
  const defaults = client.getDefaultOptions()
  client.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retryDelay: 0 } })
})
afterEach(() => client.clear())

describe('request', () => {
  const parse = (data: unknown) => data

  it.each([
    ['network', () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch')), true],
    ['http', () => fetchMock.mockResolvedValue(reply({}, 503)), true],
    ['http', () => fetchMock.mockResolvedValue(reply({}, 400)), false],
    ['invalid_response', () => fetchMock.mockResolvedValue(reply('<html>')), false],
  ])('reports a %s error', async (kind, arrange, isRetryable) => {
    arrange()
    const error = await request('/x', { parse }).catch(e => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ kind, isRetryable })
  })

  it('gives up when the server never answers', async () => {
    jest.useFakeTimers()
    try {
      fetchMock.mockImplementation(
        (_url, { signal }) =>
          new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () => reject(new Error('aborted')))
          )
      )
      const result = request('/x', { parse }).catch(e => e)
      jest.advanceTimersByTime(10_000)
      expect(await result).toMatchObject({ kind: 'timeout' })
    } finally {
      jest.useRealTimers()
    }
  })
})

describe('useConversations', () => {
  it('lists the newest first and drops unknown fields', async () => {
    fetchMock.mockResolvedValue(
      reply([conversation(1, 100), { ...conversation(2, 200), token: 'secret' }])
    )
    const { result } = renderHook(() => useConversations(1), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([conversation(2, 200), conversation(1, 100)])
  })

  it('treats 404 as an empty list', async () => {
    fetchMock.mockResolvedValue(reply({}, 404))
    const { result } = renderHook(() => useConversations(1), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
  })

  it('recovers from a temporary crash', async () => {
    fetchMock.mockResolvedValueOnce(reply({}, 503)).mockResolvedValue(reply([]))
    const { result } = renderHook(() => useConversations(1), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('leaves out an invalid conversation rather than hiding them all', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    fetchMock.mockResolvedValue(reply([{ ...conversation(1, 100), senderId: '1' }, conversation(2, 200)]))
    const { result } = renderHook(() => useConversations(1), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([conversation(2, 200)]))
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('does not retry malformed data', async () => {
    fetchMock.mockResolvedValue(reply([{ id: 1 }]))
    const { result } = renderHook(() => useConversations(1), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('useMessages', () => {
  it('waits for a conversation id', () => {
    const { result } = renderHook(() => useMessages(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
