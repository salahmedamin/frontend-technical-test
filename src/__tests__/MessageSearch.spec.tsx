import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
  const { createQueryClient } = jest.requireActual('../api/queryClient')
  const queryClient = createQueryClient()
  return { createQueryClient: () => queryClient }
})

const queryClient = createQueryClient()
let api: ReturnType<typeof installFakeApi>

beforeEach(() => {
  api = installFakeApi()
  goTo('/conversations/[id]', '1')
})
afterEach(() => {
  cleanup()
  queryClient.clear()
})

async function openConversation() {
  render(
    <App
      Component={ConversationPage}
      pageProps={{}}
      router={mockRouter as unknown as Router}
      locale="fr"
    />
  )
  await screen.findByRole('heading', { level: 1, name: 'Jeremie' })
  return screen.findByRole('log')
}

const getComposer = () => screen.getByRole('textbox', { name: 'Votre message' })
const getField = () => screen.getByRole('searchbox', { name: 'Rechercher dans la conversation' })
const queryField = () => screen.queryByRole('searchbox', { name: 'Rechercher dans la conversation' })

/** Returns whether the browser's own search was prevented. */
function pressCtrlF(element: Element) {
  const event = createEvent.keyDown(element, { key: 'f', ctrlKey: true })
  fireEvent(element, event)
  return event.defaultPrevented
}

async function searchFor(text: string) {
  act(() => getComposer().focus())
  pressCtrlF(getComposer())
  fireEvent.change(getField(), { target: { value: text } })
  const main = screen.getByRole('main')
  return waitFor(() => {
    const results = within(main)
      .getAllByRole('button')
      .filter(button => button.querySelector('mark'))
    expect(results).not.toHaveLength(0)
    return results
  })
}

const addMessage = (id: number, body: string, authorId = 2) =>
  api.messages.push({ id, conversationId: 1, authorId, timestamp: id, body })

describe('Search in a conversation', () => {
  it('replaces Ctrl+F in the conversation, and leaves the browser search when pressed twice', async () => {
    await openConversation()
    act(() => getComposer().focus())
    expect(pressCtrlF(getComposer())).toBe(true)
    expect(getField()).toHaveFocus()

    expect(pressCtrlF(getField())).toBe(false)
    expect(getField()).toHaveFocus()

    fireEvent.keyDown(getField(), { key: 'Escape' })
    expect(queryField()).not.toBeInTheDocument()
    expect(getComposer()).toHaveFocus()
  })

  it('also opens with the button', async () => {
    await openConversation()
    fireEvent.click(screen.getByRole('button', { name: 'Rechercher dans la conversation' }))
    expect(getField()).toHaveFocus()
  })

  it('finds messages without case or accents, newest first', async () => {
    addMessage(200, 'Le vélo est à Orléans')
    addMessage(300, `${'mot '.repeat(50)}mon VELO`, 1)
    await openConversation()
    const [first, second, ...others] = await searchFor('velo')
    expect(others).toHaveLength(0)
    expect(first).toHaveTextContent(/^Vous.*….*mon VELO$/)
    expect(first.querySelector('mark')).toHaveTextContent('VELO')
    expect(second).toHaveTextContent(/^Jeremie.*Le vélo est à Orléans$/)
    expect(screen.getByText('2 résultats')).toHaveAttribute('role', 'status')
  })

  it('limits the results, and says when there are none', async () => {
    for (let id = 1000; id < 1100; id++) addMessage(id, `bonjour ${id}`)
    await openConversation()
    expect(await searchFor('bonjour')).toHaveLength(50)
    expect(screen.getByText('50 premiers résultats')).toBeInTheDocument()

    fireEvent.change(getField(), { target: { value: 'introuvable' } })
    expect(await screen.findByText('Aucun message trouvé')).toBeInTheDocument()
  })

  it('goes to the chosen message and highlights it for a moment', async () => {
    const log = await openConversation()
    const [result] = await searchFor('toujours')
    const bubble = within(log).getByText('Toujours disponible ?')
    fireEvent.click(result)
    expect(log).toHaveFocus()
    // Uncovers the conversation, but keeps the search
    expect(result).not.toBeInTheDocument()
    expect(getField()).toHaveValue('toujours')
    // Only once the scroll is over
    expect(bubble).not.toHaveAttribute('data-highlighted', 'true')
    await waitFor(() => expect(bubble).toHaveAttribute('data-highlighted', 'true'), { timeout: 2000 })
    expect(screen.getByText('Jeremie: Toujours disponible ?')).toBeInTheDocument()

    await act(() => queryClient.refetchQueries())
    expect(bubble).toHaveAttribute('data-highlighted', 'true')
    await waitFor(() => expect(bubble).not.toHaveAttribute('data-highlighted', 'true'), { timeout: 3500 })

    act(() => getField().focus())
    expect(screen.getByText('1 résultat')).toBeInTheDocument()
  }, 10_000)

  it('opens the first result with Enter', async () => {
    const log = await openConversation()
    await searchFor('oui')
    fireEvent.keyDown(getField(), { key: 'Enter' })
    expect(log).toHaveFocus()
    await waitFor(() => expect(within(log).getByText('Oui !')).toHaveAttribute('data-highlighted', 'true'), { timeout: 2000 })
  })
})

it('uses the nickname in the conversation, and keeps the real name visible', async () => {
  api.nicknames.push({ contactId: 2, nickname: 'Jéjé' })
  render(
    <App Component={ConversationPage} pageProps={{}} router={mockRouter as unknown as Router} locale="fr" />
  )
  const main = screen.getByRole('main')
  expect(await within(main).findByRole('heading', { level: 1, name: 'Jéjé' })).toBeInTheDocument()
  expect(within(main).getByText('Jeremie')).toBeInTheDocument()
  const [first] = within(await screen.findByRole('log')).getAllByRole('listitem')
  expect(first).toHaveTextContent('Jéjé')
})
