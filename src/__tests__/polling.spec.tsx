import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Router } from 'next/router'
import App from '../pages/_app'
import ConversationPage from '../pages/conversations/[id]'
import { createQueryClient } from '../api/queryClient'
import { installFakeApi } from '../testing/fakeApi'
import { goTo, mockRouter } from '../testing/router'

jest.mock('next/router', () => ({
  useRouter: () => jest.requireActual('../testing/router').mockRouter,
}))

jest.mock('../api/queryClient', () => {
  const actual = jest.requireActual('../api/queryClient')
  const queryClient = actual.createQueryClient()
  return { ...actual, createQueryClient: () => queryClient }
})

const queryClient = createQueryClient()
let api: ReturnType<typeof installFakeApi>

const wait = (seconds: number) => act(() => jest.advanceTimersByTimeAsync(seconds * 1000))
const getNames = () =>
  within(screen.getByRole('navigation'))
    .queryAllByRole('link')
    .map(link => link.textContent?.match(/Elodie|Jeremie|Camille/)?.[0])
    .filter(Boolean)

beforeEach(async () => {
  jest.useFakeTimers()
  api = installFakeApi()
  goTo('/conversations/[id]', '1')
})
afterEach(() => {
  cleanup()
  queryClient.clear()
  jest.useRealTimers()
})

const renderPage = async () => {
  render(
    <App
      Component={ConversationPage}
      pageProps={{}}
      router={mockRouter as unknown as Router}
      locale="fr"
    />
  )
  await wait(1)
}

it('shows what others write, in the open conversation and in the list', async () => {
  await renderPage()
  expect(getNames()).toEqual(['Elodie', 'Jeremie'])

  // In the open conversation
  api.messages.push({ id: 50, conversationId: 1, authorId: 2, timestamp: 300, body: 'Alors ?' })
  api.conversations[0].lastMessageTimestamp = 300
  await wait(11)
  expect(within(screen.getByRole('log')).getByText('Alors ?')).toBeInTheDocument()
  expect(getNames()).toEqual(['Jeremie', 'Elodie'])

  // In another one, and in a new one
  const list = within(screen.getByRole('navigation'))
  api.messages.push({ id: 51, conversationId: 3, authorId: 4, timestamp: 400, body: 'Bonjour !' })
  api.conversations[1].lastMessageTimestamp = 400
  api.conversations.push({
    id: 9,
    senderId: 5,
    senderNickname: 'Camille',
    recipientId: 1,
    recipientNickname: 'Thibaut',
    lastMessageTimestamp: 500,
  })
  expect(list.queryByText('Bonjour !')).not.toBeInTheDocument()
  await wait(11)
  expect(list.getByText('Bonjour !')).toBeInTheDocument()
  expect(getNames()).toEqual(['Camille', 'Elodie', 'Jeremie'])
})

it('finds an older message, which the list cannot show', async () => {
  await renderPage()
  api.messages.push({ id: 52, conversationId: 1, authorId: 2, timestamp: 95, body: 'Et aussi' })
  await wait(11)
  expect(within(screen.getByRole('log')).getByText('Et aussi')).toBeInTheDocument()
})

it('never loads the messages of the other conversations', async () => {
  await renderPage()
  const countLoads = (id: number) =>
    jest.mocked(global.fetch).mock.calls.filter(([url]) => String(url).endsWith(`/messages/${id}`)).length
  await wait(60)
  expect(countLoads(3)).toBe(0)
})

it('slows down during an outage, then recovers by itself', async () => {
  await renderPage()
  api.failWith = () => 503
  await wait(20)
  expect(screen.getByText(/pas pu être actualisée/)).toBeInTheDocument()

  jest.mocked(global.fetch).mockClear()
  await wait(60)
  // Twice for the list and the messages, with two retries each. At the usual pace it would be 36
  expect(jest.mocked(global.fetch).mock.calls.length).toBeLessThanOrEqual(18)

  api.failWith = () => undefined
  await wait(35)
  expect(screen.queryByText(/pas pu être actualisée/)).not.toBeInTheDocument()
})

it('keeps failed messages for as long as the page is open', async () => {
  await renderPage()
  api.failWith = method => (method === 'POST' ? 503 : undefined)
  for (const text of ['un', 'deux']) {
    const input = screen.getByRole('textbox', { name: 'Votre message' })
    fireEvent.change(input, { target: { value: text } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await wait(1)
  }
  await wait(10 * 60)
  expect(screen.getAllByText('Message non envoyé', { selector: 'span' })).toHaveLength(2)
})
