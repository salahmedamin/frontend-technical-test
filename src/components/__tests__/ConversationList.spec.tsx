import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { onlineManager, QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { createQueryClient } from '../../api/queryClient'
import { ConversationList } from '../ConversationList'

jest.mock('next/router', () => ({
  useRouter: () => jest.requireActual('../../testing/router').mockRouter,
}))

const fetchMock = jest.fn()
const reply = (data: unknown, status = 200) => ({
  ok: status < 400,
  status,
  text: async () => JSON.stringify(data),
})
const thibaut = { id: 1, nickname: 'Thibaut' }
const conversation = (id: number, sender: typeof thibaut, recipient: typeof thibaut, at: number) => ({
  id,
  senderId: sender.id,
  senderNickname: sender.nickname,
  recipientId: recipient.id,
  recipientNickname: recipient.nickname,
  lastMessageTimestamp: at,
})
const conversations = [
  conversation(1, thibaut, { id: 2, nickname: 'Jeremie' }, 100),
  conversation(3, { id: 4, nickname: 'Elodie' }, thibaut, 200),
]

const pins: number[] = []

const replyWithConversations = (list: unknown[] = conversations) =>
  fetchMock.mockImplementation(async (url: string, { method }: RequestInit) => {
    const id = Number(url.match(/\/pins\/1\/(\d+)$/)?.[1])
    if (method === 'PUT') pins.push(id)
    if (method === 'DELETE') pins.splice(pins.indexOf(id), 1)
    if (url.endsWith('/pins/1')) return reply(pins.map(conversationId => ({ conversationId })))
    return reply(url.includes('/conversations/') ? list : [])
  })

let client: QueryClient
const renderList = (selectedId?: number) =>
  render(
    <QueryClientProvider client={client}>
      <ConversationList userId={1} selectedId={selectedId} />
    </QueryClientProvider>
  )

beforeEach(() => {
  fetchMock.mockReset()
  pins.length = 0
  global.fetch = fetchMock
  client = createQueryClient()
  const defaults = client.getDefaultOptions()
  client.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retryDelay: 0 } })
})
afterEach(() => {
  onlineManager.setOnline(true)
  client.clear()
})

describe('ConversationList', () => {
  it('names the other person, whether they are sender or recipient', async () => {
    replyWithConversations()
    renderList()
    expect(screen.getByRole('status')).toHaveTextContent('Chargement')

    const links = await screen.findAllByRole('link')
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/conversations/3', '/conversations/1'])
    expect(links[0]).toHaveTextContent('Elodie')
    expect(links[1]).toHaveTextContent('Jeremie')
    expect(screen.queryByText('Thibaut')).not.toBeInTheDocument()
  })

  it('shows the last message, and says when it is mine', async () => {
    const lastMessage = { id: 1, conversationId: 1, authorId: 1, body: 'Oui !', timestamp: 101 }
    replyWithConversations([
      { ...conversations[0], lastMessage },
      { ...conversations[1], lastMessage: { ...lastMessage, conversationId: 3, authorId: 4, body: 'Merci' } },
    ])
    renderList()
    expect(await screen.findByText(/^Vous\s: Oui !$/)).toBeInTheDocument()
    expect(screen.getByText('Merci')).toBeInTheDocument()
    // Everything comes with the list: no request for each row
    expect(fetchMock.mock.calls.filter(([url]) => url.includes('/messages/'))).toEqual([])
  })

  it('shows the draft instead, except in the open conversation', async () => {
    replyWithConversations(conversations.map(item => ({ ...item, draft: `Pour ${item.id}` })))
    renderList(1)
    expect(await screen.findByRole('link', { name: /Elodie.*Brouillon\s: Pour 3/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Jeremie/ })).not.toHaveTextContent('Brouillon')
  })

  it('says when a conversation has no message', async () => {
    replyWithConversations()
    renderList()
    expect(await screen.findAllByText('Aucun message')).toHaveLength(2)
  })

  it('keeps pinned conversations first, even after a reload', async () => {
    replyWithConversations()
    const getNames = async () =>
      (await screen.findAllByRole('link')).map(link => link.textContent?.match(/Elodie|Jeremie/)?.[0])
    const { unmount } = renderList()
    expect(await getNames()).toEqual(['Elodie', 'Jeremie'])

    const choose = (action: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'Options de la conversation avec Jeremie' }))
      fireEvent.click(screen.getByRole('menuitem', { name: action }))
    }
    choose('Épingler')
    await waitFor(async () => expect(await getNames()).toEqual(['Jeremie', 'Elodie']))
    await waitFor(() => expect(pins).toEqual([1]))
    expect(screen.getByRole('link', { name: /Jeremie/ })).toHaveTextContent('Épinglée')

    unmount()
    client.clear()
    renderList()
    await waitFor(async () => expect(await getNames()).toEqual(['Jeremie', 'Elodie']))
    choose('Désépingler')
    await waitFor(async () => expect(await getNames()).toEqual(['Elodie', 'Jeremie']))
    await waitFor(() => expect(pins).toEqual([]))
  })

  it('puts the pin back when it cannot be saved', async () => {
    replyWithConversations()
    renderList()
    await screen.findAllByRole('link')
    let refuse = () => {}
    const gate = new Promise<void>(resolve => (refuse = resolve))
    fetchMock.mockImplementation(async (url: string, { method }: RequestInit) => {
      if (method !== 'PUT') return reply(url.includes('/conversations/') ? conversations : [])
      await gate
      return reply({}, 503)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Options de la conversation avec Jeremie' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Épingler' }))
    expect(await screen.findByText('Épinglée')).toBeInTheDocument()
    refuse()
    await waitFor(() => expect(screen.queryByText('Épinglée')).not.toBeInTheDocument())
  })

  it('only renders the rows on screen', async () => {
    replyWithConversations(
      Array.from({ length: 2000 }, (_, index) =>
        conversation(index + 1, thibaut, { id: 2, nickname: 'Jeremie' }, index)
      )
    )
    renderList()
    expect((await screen.findAllByRole('link')).length).toBeLessThan(40)
  })

  it('explains an empty list', async () => {
    fetchMock.mockResolvedValue(reply([]))
    renderList()
    expect(await screen.findByText('Aucune conversation')).toBeInTheDocument()
  })

  it('warns about an outage and recovers on retry', async () => {
    fetchMock.mockImplementation(async () => reply({}, 503))
    renderList()
    expect(await screen.findByRole('alert')).toHaveTextContent('Nos serveurs rencontrent un problème')

    replyWithConversations()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findAllByRole('link')).toHaveLength(2)
  })

  it('keeps the list on screen when a refresh fails', async () => {
    replyWithConversations()
    renderList()
    await screen.findAllByRole('link')
    fetchMock.mockImplementation(async () => reply({}, 503))
    await act(() => client.refetchQueries())
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('pas pu être actualisée'))
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('says when the user is offline', () => {
    onlineManager.setOnline(false)
    renderList()
    expect(screen.getByRole('alert')).toHaveTextContent('Vous êtes hors ligne')
  })
})
