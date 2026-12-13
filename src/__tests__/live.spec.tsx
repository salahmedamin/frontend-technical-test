import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Router } from 'next/router'
import App from '../pages/_app'
import ConversationPage from '../pages/conversations/[id]'
import { createQueryClient } from '../api/queryClient'
import { installFakeApi } from '../testing/fakeApi'
import { FakeSocket } from '../testing/fakeSocket'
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

const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms))
const getSocket = () => FakeSocket.all[FakeSocket.all.length - 1]
const receive = (event: unknown) => act(() => getSocket().receive(event))
const getLog = () => within(screen.getByRole('log'))
const getList = () => within(screen.getByRole('navigation'))
const countRequests = () => jest.mocked(global.fetch).mock.calls.length
const type = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Votre message' }), { target: { value } })

const message = { id: 50, conversationId: 1, authorId: 2, timestamp: 300, body: 'Alors ?' }

beforeEach(async () => {
  jest.useFakeTimers()
  api = installFakeApi()
  goTo('/conversations/[id]', '1')
  render(
    <App
      Component={ConversationPage}
      pageProps={{}}
      router={mockRouter as unknown as Router}
      locale="fr"
    />
  )
  act(() => getSocket().open())
  await wait(1000)
})
afterEach(() => {
  cleanup()
  queryClient.clear()
  jest.useRealTimers()
})

it('shows a message as soon as it arrives, without any request', async () => {
  expect(getSocket().url).toBe('ws://localhost:3005/live?userId=1')
  const before = countRequests()
  receive({ type: 'message', message })
  await wait(0)
  expect(getLog().getByText('Alors ?')).toBeInTheDocument()
  expect(getList().getAllByRole('link', { name: /Jeremie|Elodie/ })[0]).toHaveTextContent('Alors ?')
  // Read by screen readers
  expect(screen.getByText('Jeremie: Alors ?')).toBeInTheDocument()

  // Received twice, shown once
  receive({ type: 'message', message })
  await wait(0)
  expect(getLog().getAllByText('Alors ?')).toHaveLength(1)
  expect(countRequests()).toBe(before)
})

it('shows an edit or a deletion at once, also when it is not the last message', async () => {
  const edit = (id: number, body: string) => ({
    type: 'changed',
    message: { ...api.messages[id - 1], body, history: [{ body: '?', replacedAt: 400 }] },
  })
  const before = countRequests()
  receive(edit(1, 'Encore disponible ?'))
  await wait(0)
  expect(getLog().getByText('Encore disponible ?')).toBeInTheDocument()
  expect(getLog().getByRole('button', { name: 'Modifié' })).toBeInTheDocument()
  expect(getList().getByRole('link', { name: /Jeremie/ })).toHaveTextContent('Oui !')

  receive(edit(2, 'Oui, toujours'))
  await wait(0)
  expect(getList().getByRole('link', { name: /Jeremie/ })).toHaveTextContent('Oui, toujours')

  const deleted = { ...api.messages[0], body: '', isDeleted: true }
  receive({ type: 'changed', message: deleted })
  await wait(0)
  expect(getLog().getByText('Message supprimé')).toBeInTheDocument()
  expect(getLog().queryByText('Encore disponible ?')).not.toBeInTheDocument()
  expect(countRequests()).toBe(before)
})

it('loads the list again for a conversation it does not know', async () => {
  api.conversations.push({
    id: 9,
    senderId: 5,
    senderNickname: 'Camille',
    recipientId: 1,
    recipientNickname: 'Thibaut',
    lastMessageTimestamp: 500,
  })
  receive({ type: 'message', message: { ...message, conversationId: 9, authorId: 5 } })
  await wait(100)
  expect(getList().getByRole('link', { name: /Camille/ })).toBeInTheDocument()
})

it('shows a message sent from this tab only once, even if it comes back first', async () => {
  let letThrough = () => {}
  api.writeGate = new Promise(resolve => (letThrough = resolve))
  type('Salut')
  fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
  await wait(0)
  receive({ type: 'message', message: { ...message, id: 101, authorId: 1, body: 'Salut' } })
  await wait(0)
  expect(getLog().getAllByText('Salut')).toHaveLength(1)
  letThrough()
  await wait(100)
  expect(getLog().getAllByText('Salut')).toHaveLength(1)
  expect(screen.queryByText('Envoi…')).not.toBeInTheDocument()
})

it('says when the other person is writing, until they stop or send', async () => {
  const typing = { type: 'typing', conversationId: 1 }
  receive(typing)
  expect(screen.getByText('Jeremie écrit')).toBeInTheDocument()
  expect(getList().getByRole('link', { name: /Jeremie.*écrit…/ })).toBeInTheDocument()

  await wait(3000)
  receive(typing)
  await wait(3000)
  expect(screen.getByText('Jeremie écrit')).toBeInTheDocument()
  await wait(1500)
  expect(screen.queryByText('Jeremie écrit')).not.toBeInTheDocument()

  receive(typing)
  receive({ type: 'message', message })
  expect(screen.queryByText('Jeremie écrit')).not.toBeInTheDocument()
})

it('says that the user is writing, but not for each letter', async () => {
  const getTyping = () => getSocket().sent
  type('S')
  type('Sa')
  type('Sal')
  expect(getTyping()).toEqual([{ type: 'typing', conversationId: 1 }])
  await wait(2500)
  type('Salu')
  expect(getTyping()).toHaveLength(2)
  // Emptying the field is not writing
  await wait(2500)
  type('')
  expect(getTyping()).toHaveLength(2)
})

it('hardly asks for news while it is connected, and more when the connection is lost', async () => {
  let before = countRequests()
  await wait(50_000)
  expect(countRequests()).toBe(before)

  act(() => getSocket().close())
  // Once more than usual for the list and the messages, as the pace has changed
  before = countRequests()
  await wait(10_500)
  expect(countRequests()).toBeGreaterThanOrEqual(before + 2)
})

it('connects again by itself, waiting longer each time, then catches up', async () => {
  act(() => getSocket().close())
  expect(FakeSocket.all).toHaveLength(1)
  await wait(1000)
  expect(FakeSocket.all).toHaveLength(2)
  act(() => getSocket().close())
  await wait(1500)
  expect(FakeSocket.all).toHaveLength(2)
  await wait(500)
  expect(FakeSocket.all).toHaveLength(3)

  api.messages.push(message)
  api.messages[0].body = 'Modifié pendant la coupure'
  act(() => getSocket().open())
  await wait(100)
  expect(getLog().getByText('Modifié pendant la coupure')).toBeInTheDocument()
  expect(getLog().getByText('Alors ?')).toBeInTheDocument()
})

it('ignores invalid events', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  receive(null)
  receive({ type: 'message', message: { id: 'x' } })
  receive({ type: 'unknown' })
  expect(warn).toHaveBeenCalledTimes(2)
  expect(getLog().getAllByRole('listitem')).toHaveLength(2)
  warn.mockRestore()
})
