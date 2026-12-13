import { onlineManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Router } from 'next/router'
import App from '../pages/_app'
import HomePage from '../pages'
import ConversationPage from '../pages/conversations/[id]'
import { createQueryClient } from '../api/queryClient'
import { installFakeApi } from '../testing/fakeApi'
import { goTo, mockRouter } from '../testing/router'

jest.mock('next/router', () => ({
  useRouter: () => jest.requireActual('../testing/router').mockRouter,
}))

// Keeps the real retry rules, without the waiting
jest.mock('../api/queryClient', () => {
  const { createQueryClient } = jest.requireActual('../api/queryClient')
  const queryClient = createQueryClient()
  const { queries, ...defaults } = queryClient.getDefaultOptions()
  queryClient.setDefaultOptions({ ...defaults, queries: { ...queries, retryDelay: 0 } })
  return { createQueryClient: () => queryClient }
})

const queryClient = createQueryClient()
let api: ReturnType<typeof installFakeApi>

beforeEach(() => {
  api = installFakeApi()
  mockRouter.push.mockReset()
  goTo('/')
  // jsdom has no layout: every element counts as visible
  Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList
})
afterEach(() => {
  act(() => onlineManager.setOnline(true))
  cleanup()
  queryClient.clear()
})

const renderPage = (Component: typeof HomePage = HomePage) =>
  render(<App Component={Component} pageProps={{}} router={mockRouter as unknown as Router} locale="fr" />)

const getList = () => within(screen.getByRole('navigation'))
const findRow = (name: RegExp) => getList().findByRole('link', { name })

async function choose(name: string, action: string) {
  fireEvent.click(
    await getList().findByRole('button', { name: `Options de la conversation avec ${name}` })
  )
  fireEvent.click(screen.getByRole('menuitem', { name: action }))
}

it('goes back to the home page from the logo', async () => {
  goTo('/conversations/[id]', '1')
  renderPage(ConversationPage)
  await findRow(/Jeremie/)
  expect(screen.getByRole('link', { name: /^leboncoin/ })).toHaveAttribute('href', '/')
})

describe('Nicknames', () => {
  const save = (nickname: string) => {
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByRole('textbox', { name: 'Surnom' }), { target: { value: nickname } })
    fireEvent.click(dialog.getByRole('button', { name: 'Enregistrer' }))
  }

  it('replaces the name in the list, and an empty one brings it back', async () => {
    renderPage()
    await choose('Jeremie', 'Donner un surnom')
    expect(screen.getByRole('textbox', { name: 'Surnom' })).toHaveFocus()
    save('  Jéjé ')
    expect(await findRow(/Jéjé/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.nicknames).toEqual([{ contactId: 2, nickname: 'Jéjé' }])
    expect(getList().queryByText('Jeremie')).not.toBeInTheDocument()

    await choose('Jéjé', 'Donner un surnom')
    expect(screen.getByRole('textbox', { name: 'Surnom' })).toHaveValue('Jéjé')
    save('')
    expect(await findRow(/Jeremie/)).toBeInTheDocument()
  })

  it('keeps the text and explains when it cannot be saved', async () => {
    api.failWith = method => (method === 'PUT' ? 503 : undefined)
    renderPage()
    await choose('Jeremie', 'Donner un surnom')
    save('Jéjé')
    expect(await screen.findByRole('alert')).toHaveTextContent('Nos serveurs rencontrent un problème')
    expect(screen.getByRole('textbox', { name: 'Surnom' })).toHaveValue('Jéjé')
    expect(await findRow(/Jeremie/)).toBeInTheDocument()
  })

  it('shows the real names when the nicknames cannot be loaded', async () => {
    api.failWith = (_method, path) => (path.startsWith('/nicknames') ? 503 : undefined)
    renderPage()
    expect(await findRow(/Jeremie/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('changes nothing when cancelled', async () => {
    renderPage()
    await choose('Jeremie', 'Donner un surnom')
    fireEvent.change(screen.getByRole('textbox', { name: 'Surnom' }), { target: { value: 'Oups' } })
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(await findRow(/Jeremie/)).toBeInTheDocument()
  })
})

describe('Deletion', () => {
  const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }))

  it('asks first, then deletes and leaves the open conversation', async () => {
    goTo('/conversations/[id]', '1')
    renderPage(ConversationPage)
    await choose('Jeremie', 'Supprimer la conversation')
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus()
    expect(api.deletions).toEqual([])

    confirm()
    await waitFor(() => expect(getList().queryByRole('link', { name: /Jeremie/ })).toBeNull())
    expect(api.deletions).toEqual(['/conversation/1?userId=1'])
    expect(mockRouter.push).toHaveBeenCalledWith('/')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await findRow(/Elodie/)).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toHaveFocus()
  })

  it('stays on the page when another conversation is deleted', async () => {
    goTo('/conversations/[id]', '1')
    renderPage(ConversationPage)
    await choose('Elodie', 'Supprimer la conversation')
    confirm()
    await waitFor(() => expect(getList().queryByRole('link', { name: /Elodie/ })).toBeNull())
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('keeps the conversation and explains when it fails', async () => {
    api.failWith = method => (method === 'DELETE' ? 503 : undefined)
    renderPage()
    await choose('Jeremie', 'Supprimer la conversation')
    confirm()
    const dialog = within(screen.getByRole('dialog'))
    expect(await dialog.findByRole('alert')).toHaveTextContent('Nos serveurs rencontrent un problème')
    expect(await findRow(/Jeremie/)).toBeInTheDocument()
  })

  it('fails at once when offline, instead of deleting it much later', async () => {
    const { fetch } = global
    renderPage()
    await choose('Jeremie', 'Supprimer la conversation')
    act(() => onlineManager.setOnline(false))
    global.fetch = () => Promise.reject(new TypeError('Failed to fetch'))
    confirm()
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    global.fetch = fetch
    await act(async () => onlineManager.setOnline(true))
    await act(() => new Promise(resolve => setTimeout(resolve, 50)))
    expect(api.deletions).toEqual([])
    expect(await findRow(/Jeremie/)).toBeInTheDocument()
  })

  it('cannot be cancelled once it has started', async () => {
    let letThrough = () => {}
    api.writeGate = new Promise(resolve => (letThrough = resolve))
    renderPage()
    await choose('Jeremie', 'Supprimer la conversation')
    const dialog = screen.getByRole('dialog')
    confirm()
    expect(await within(dialog).findByRole('button', { name: 'Suppression…' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Annuler' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Fermer' })).toBeDisabled()
    // What Escape does. False means that it was prevented
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false)
    fireEvent.click(dialog)
    expect(dialog).toBeInTheDocument()

    await act(async () => letThrough())
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
  })

  it('leaves nothing unsent behind if the conversation comes back', async () => {
    goTo('/conversations/[id]', '1')
    const [deleted] = api.conversations
    api.failWith = method => (method === 'POST' ? 503 : undefined)
    renderPage(ConversationPage)
    const log = await screen.findByRole('log')
    const input = screen.getByRole('textbox', { name: 'Votre message' })
    fireEvent.change(input, { target: { value: 'Jamais parti' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await within(log).findByText('Message non envoyé')).toBeInTheDocument()

    await choose('Jeremie', 'Supprimer la conversation')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByText('Conversation introuvable')).toBeInTheDocument()

    api.conversations.push(deleted)
    await act(() => queryClient.refetchQueries())
    expect(await screen.findByText('Toujours disponible ?')).toBeInTheDocument()
    expect(screen.queryByText('Jamais parti')).not.toBeInTheDocument()
  })

  it('accepts that it was already deleted elsewhere', async () => {
    renderPage()
    await choose('Jeremie', 'Supprimer la conversation')
    api.conversations.splice(0, 1)
    confirm()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(getList().queryByRole('link', { name: /Jeremie/ })).toBeNull()
  })
})

describe('User search', () => {
  const getField = () => screen.getByRole('searchbox', { name: 'Rechercher un utilisateur' })
  const type = (value: string) => fireEvent.change(getField(), { target: { value } })

  it('asks the server once the user pauses, not for each letter', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Rechercher un utilisateur' }))
    expect(getField()).toHaveFocus()
    type('c')
    type('ca')
    type('cam')
    expect(await getList().findByRole('button', { name: /^Camille/ })).toBeInTheDocument()
    expect(getList().getByText('1 résultat')).toBeInTheDocument()
    expect(api.searches).toEqual(['cam'])
  })

  it('also finds people by the nickname given to them', async () => {
    api.nicknames.push({ contactId: 4, nickname: 'Voisine' })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Rechercher un utilisateur' }))
    type('voisine')
    const result = await getList().findByRole('link', { name: 'Voisine Elodie' })
    expect(result).toHaveAttribute('href', '/conversations/3')
  })

  it('says when nobody is found, and Escape brings the conversations back', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Rechercher un utilisateur' }))
    type('zzz')
    expect(await screen.findByText('Aucun utilisateur trouvé')).toBeInTheDocument()
    fireEvent.keyDown(getField(), { key: 'Escape' })
    expect(await findRow(/Jeremie/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rechercher un utilisateur' })).toHaveFocus()
  })

  it('opens with Ctrl+F, and leaves a second Ctrl+F to the browser', async () => {
    renderPage()
    await findRow(/Jeremie/)
    // fireEvent returns false when the browser's own action was prevented
    expect(fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true })).toBe(false)
    expect(getField()).toHaveFocus()
    expect(fireEvent.keyDown(getField(), { key: 'f', ctrlKey: true })).toBe(true)
  })

  it('leaves Ctrl+F alone while a dialog is open', async () => {
    renderPage()
    await choose('Jeremie', 'Donner un surnom')
    expect(fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true })).toBe(true)
    await act(async () => {})
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})
