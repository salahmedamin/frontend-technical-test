import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import type { Router } from 'next/router'
import type { ReactNode } from 'react'
import App from '../pages/_app'
import HomePage from '../pages'
import ConversationPage from '../pages/conversations/[id]'
import NewConversationPage from '../pages/conversations/new'
import type { Locale } from '../i18n'
import { createQueryClient } from '../api/queryClient'
import { installFakeApi } from '../testing/fakeApi'
import { goTo, mockRouter } from '../testing/router'

// Next.js fills it outside of React. React can also do it, which is enough here
jest.mock('next/head', () => ({ children }: { children: ReactNode }) => children)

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
})
afterEach(() => {
  act(() => onlineManager.setOnline(true))
  cleanup()
  queryClient.clear()
  jest.restoreAllMocks()
})

const renderPage = (Component: typeof HomePage, locale: Locale = 'fr') =>
  render(
    <App
      Component={Component}
      pageProps={{}}
      router={mockRouter as unknown as Router}
      locale={locale}
    />
  )

describe('Home page', () => {
  beforeEach(() => goTo('/'))

  it('lists the conversations', async () => {
    renderPage(HomePage)
    expect(screen.getByRole('heading', { level: 1, name: 'Messages' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Jeremie/ })).toBeInTheDocument()
  })

  it('shows how many messages are unread, also in the title', async () => {
    api.lastReadIds[1] = 0
    renderPage(HomePage)
    expect(await screen.findByRole('link', { name: /1 message non lu.*Jeremie/ })).toBeInTheDocument()
    expect(screen.getAllByText(/non lu/)).toHaveLength(1)
    await waitFor(() => expect(document.title).toBe('(1) Messages - leboncoin'))
  })

  it('changes the language without changing the address, and remembers it', async () => {
    renderPage(HomePage, 'en')
    await screen.findByRole('link', { name: /Jeremie/ })
    expect(screen.getByText('Select a conversation')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Language EN' }))
    const dialog = screen.getByRole('dialog', { name: 'Language' })
    const english = within(dialog).getByRole('button', { name: /English/, pressed: true })
    const french = within(dialog).getByRole('button', { name: /Français/, pressed: false })
    expect(english).toHaveFocus()
    expect(french).toHaveTextContent('Afficher l’application en français')

    // Clicking inside keeps it open, clicking around it closes it
    fireEvent.click(within(dialog).getByRole('heading'))
    expect(dialog).toBeInTheDocument()
    fireEvent.click(dialog)
    expect(dialog).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Language EN' }))

    fireEvent.click(screen.getByRole('button', { name: /Français/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Sélectionnez une conversation')).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('lang', 'fr')
    expect(document.cookie).toContain('locale=fr')
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('follows the system colours until a theme is chosen', async () => {
    renderPage(HomePage)
    const openThemes = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Choisir le thème' }))
      return within(screen.getByRole('dialog', { name: 'Thème' }))
    }
    expect(openThemes().getByRole('button', { name: /Système/, pressed: true })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: /Sombre.*fond sombre/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(document.cookie).toContain('theme=dark')

    expect(openThemes().getByRole('button', { name: /Sombre/, pressed: true })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: /Système/ }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'system')
  })

  it('switches to the opposite of the colours on screen', () => {
    const systemIs = (isDark: boolean) =>
      Object.assign(window, { matchMedia: () => ({ matches: isDark }) })
    const getSaved = () => document.cookie.match(/theme=(\w+)/)?.[1]

    systemIs(true)
    renderPage(HomePage)
    // Both names are there in jsdom: the browser only shows one, with CSS
    const button = screen.getByRole('button', { name: /Passer au thème/ })
    fireEvent.click(button)
    expect(getSaved()).toBe('light')
    fireEvent.click(button)
    expect(getSaved()).toBe('dark')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    Object.assign(window, { matchMedia: undefined })
  })

  it('tells which account is used, and offers the others', async () => {
    renderPage(HomePage)
    fireEvent.click(await screen.findByRole('button', { name: 'Compte Thibaut' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Compte' }))
    expect(await dialog.findByRole('button', { name: /Thibaut/, pressed: true })).toBeInTheDocument()
    expect(dialog.getByRole('button', { name: /Jeremie.*Utilisateur n° 2/ })).toBeInTheDocument()
  })

  it('reports a component that crashes, and offers to reload', () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('bug')
    const Broken = () => {
      throw error
    }
    renderPage(Broken)
    expect(screen.getByRole('alert')).toHaveTextContent('Un problème est survenu')
    expect(screen.getByRole('button', { name: 'Recharger la page' })).toBeInTheDocument()
    expect(log).toHaveBeenCalledWith('[interface]', error)
  })

  it('also reports what breaks outside of rendering', () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = renderPage(HomePage)
    const error = new Error('bug')
    const reject = () =>
      window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'lost' }))
    window.dispatchEvent(new ErrorEvent('error', { error }))
    reject()
    expect(log.mock.calls).toEqual([
      ['[browser]', error],
      ['[browser]', 'lost'],
    ])
    unmount()
    reject()
    expect(log).toHaveBeenCalledTimes(2)
  })
})

describe('Conversation page', () => {
  beforeEach(() => goTo('/conversations/[id]', '1'))

  const getInput = () => screen.getByRole('textbox', { name: 'Votre message' })
  const getSendButton = () => screen.getByRole('button', { name: 'Envoyer' })
  const type = (value: string) => fireEvent.change(getInput(), { target: { value } })
  const pressEnter = (options = {}) => fireEvent.keyDown(getInput(), { key: 'Enter', ...options })
  const findLog = () => screen.findByRole('log')

  async function openAndSend(text: string) {
    renderPage(ConversationPage)
    const log = await findLog()
    type(text)
    pressEnter()
    return log
  }

  it('shows who wrote what, oldest first', async () => {
    renderPage(ConversationPage)
    const log = await findLog()
    expect(await screen.findByRole('heading', { level: 1, name: 'Jeremie' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Jeremie/ })).toHaveAttribute('aria-current', 'page')

    const [first, second] = within(log).getAllByRole('listitem')
    expect(first).toHaveTextContent(/^1 janvier 1970Jeremie.*Toujours disponible/)
    expect(second).toHaveTextContent(/^Vous.*Oui !/)
  })

  it('announces new messages from the other person, not the old ones', async () => {
    renderPage(ConversationPage)
    await findLog()
    const announcement = 'Jeremie: Toujours disponible ?'
    expect(screen.queryByText(announcement)).not.toBeInTheDocument()

    api.messages.push({ id: 50, conversationId: 1, authorId: 2, timestamp: 300, body: 'Alors ?' })
    await act(() => queryClient.refetchQueries())
    expect(await screen.findByText('Jeremie: Alors ?')).toBeInTheDocument()
  })

  it('only renders the messages on screen', async () => {
    for (let id = 1000; id < 6000; id++) {
      api.messages.push({ id, conversationId: 1, authorId: 2, timestamp: id, body: `n° ${id}` })
    }
    renderPage(ConversationPage)
    const rows = within(await findLog()).getAllByRole('listitem')
    expect(rows.length).toBeLessThan(60)
    expect(rows[0]).toHaveAttribute('aria-setsize', '5002')
  })

  it('offers to go to the latest messages once two of them are out of sight', async () => {
    for (let id = 1000; id < 1100; id++) {
      api.messages.push({ id, conversationId: 1, authorId: 2, timestamp: id, body: `n° ${id}` })
    }
    renderPage(ConversationPage)
    const log = await findLog()
    const button = screen.getByRole('button', { name: 'Aller aux derniers messages' })
    const scrollTo = (top: number) => {
      log.scrollTop = top
      fireEvent.scroll(log)
    }
    scrollTo(0)
    await waitFor(() => expect(button).toHaveAttribute('data-visible', 'true'))
    scrollTo(100_000)
    await waitFor(() => expect(button).toHaveAttribute('data-visible', 'false'))

    scrollTo(0)
    await waitFor(() => expect(button).toHaveAttribute('data-visible', 'true'))
    // jsdom doesn't scroll, and has no heights
    Object.defineProperty(log, 'scrollHeight', { value: 10_000 })
    log.scrollTo = ((options: ScrollToOptions) => scrollTo(options.top!)) as typeof log.scrollTo
    fireEvent.click(button)
    expect(log).toHaveFocus()
    await waitFor(() => expect(button).toHaveAttribute('data-visible', 'false'))
    expect(within(log).getByText('n° 1099')).toBeInTheDocument()
  })

  it('shows a sent message at once, then confirms it', async () => {
    let letThrough = () => {}
    api.writeGate = new Promise(resolve => (letThrough = resolve))
    const log = await openAndSend('  Je passe demain  ')

    expect(await within(log).findByText('Je passe demain')).toBeInTheDocument()
    expect(within(log).getByText('Envoi…')).toBeInTheDocument()
    expect(getInput()).toHaveValue('')

    await act(async () => letThrough())
    await waitFor(() => expect(within(log).queryByText('Envoi…')).not.toBeInTheDocument())
    expect(within(log).getAllByText('Je passe demain')).toHaveLength(1)
    expect(api.posts).toEqual([
      {
        path: '/messages/1',
        body: expect.objectContaining({ conversationId: 1, authorId: 1, body: 'Je passe demain' }),
      },
    ])
  })

  it('does not send twice, nor blank messages', async () => {
    await openAndSend('Salut')
    pressEnter()
    fireEvent.click(getSendButton())
    type('   ')
    expect(getSendButton()).toBeDisabled()
    pressEnter()
    await waitFor(() => expect(api.messages).toHaveLength(3))
    expect(api.posts).toHaveLength(1)
  })

  it('sends quick messages one at a time, in order', async () => {
    let letThrough = () => {}
    api.writeGate = new Promise(resolve => (letThrough = resolve))
    await openAndSend('un')
    type('deux')
    pressEnter()
    // Leaves the second one enough time to go, if nothing held it
    await act(() => new Promise(resolve => setTimeout(resolve, 50)))
    expect(api.posts).toHaveLength(1)
    await act(async () => letThrough())
    await waitFor(() => expect(api.posts.map(({ body }) => body.body)).toEqual(['un', 'deux']))
  })

  it('keeps Enter for new lines and text composition when needed', async () => {
    renderPage(ConversationPage)
    await findLog()
    type('Salut')
    pressEnter({ shiftKey: true })
    pressEnter({ isComposing: true })
    expect(api.posts).toHaveLength(0)
    expect(getInput()).toHaveValue('Salut')
  })

  it('refuses a message that is too long without cutting it', async () => {
    const text = 'a'.repeat(1001)
    await openAndSend(text)
    expect(screen.getByRole('alert')).toHaveTextContent('trop long')
    expect(screen.getByText(/1001 \/ 1000/)).toBeInTheDocument()
    expect(getInput()).toHaveValue(text)
    expect(api.posts).toHaveLength(0)
  })

  it('shows code as text instead of running it', async () => {
    const log = await openAndSend('<img src=x onerror=alert(1)>')
    expect(await within(log).findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
    expect(log.querySelector('img')).toBeNull()
  })

  it('marks the messages as read when opened, again later if it fails', async () => {
    api.lastReadIds[1] = 0
    api.failWith = (_method, path) => (path.startsWith('/reads') ? 503 : undefined)
    renderPage(ConversationPage)
    await screen.findByText('Toujours disponible ?')
    const getReads = () =>
      jest.mocked(global.fetch).mock.calls.filter(([url]) => String(url).endsWith('/reads/1/1'))
    await waitFor(() => expect(getReads()).toHaveLength(1))
    expect(api.lastReadIds[1]).toBe(0)

    api.failWith = () => undefined
    await act(() => queryClient.refetchQueries({ queryKey: ['messages', 1] }))
    await waitFor(() => expect(api.lastReadIds[1]).toBe(2))
    await waitFor(() => expect(document.title).toBe('Jeremie - leboncoin'))
  })

  it('never resends a failed message by itself, but lets the user do it', async () => {
    api.failWith = method => (method === 'POST' ? 503 : undefined)
    const log = await openAndSend('Salut')
    expect(await within(log).findByText('Message non envoyé')).toBeInTheDocument()
    expect(api.posts).toHaveLength(1)

    // Polling must not erase it
    await act(() => queryClient.refetchQueries())
    expect(within(log).getByText('Salut')).toBeInTheDocument()

    api.failWith = () => undefined
    fireEvent.click(within(log).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(api.messages).toHaveLength(3))
    await waitFor(() => expect(within(log).queryByText('Envoi…')).not.toBeInTheDocument())
    expect(within(log).queryByText('Message non envoyé')).not.toBeInTheDocument()
    expect(within(log).getAllByText('Salut')).toHaveLength(1)
  })

  it('lets the user delete a failed message', async () => {
    api.failWith = method => (method === 'POST' ? 503 : undefined)
    const log = await openAndSend('Salut')
    fireEvent.click(await within(log).findByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(within(log).queryByText('Salut')).not.toBeInTheDocument())
    expect(getInput()).toHaveFocus()
  })

  it('keeps the typed text when the messages cannot be loaded', async () => {
    api.failWith = (_method, path) => (path.startsWith('/messages') ? 503 : undefined)
    renderPage(ConversationPage)
    expect(await screen.findByText('Les messages ne s’affichent pas')).toBeInTheDocument()
    type('Salut')
    pressEnter()
    expect(api.posts).toHaveLength(0)
    expect(getInput()).toHaveValue('Salut')

    api.failWith = () => undefined
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await findLog()).toBeInTheDocument()
    expect(getSendButton()).toBeEnabled()
  })

  it('never sends by itself what was written offline', async () => {
    renderPage(ConversationPage)
    const log = await findLog()
    act(() => onlineManager.setOnline(false))
    expect(screen.getByText(/pourrez renvoyer vos messages/)).toBeInTheDocument()
    const { fetch } = global
    global.fetch = () => Promise.reject(new TypeError('Failed to fetch'))
    type('Salut')
    pressEnter()
    expect(await within(log).findByText('Message non envoyé')).toBeInTheDocument()

    global.fetch = fetch
    await act(async () => onlineManager.setOnline(true))
    await act(() => new Promise(resolve => setTimeout(resolve, 50)))
    expect(api.posts).toHaveLength(0)

    fireEvent.click(within(log).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(api.messages).toHaveLength(3))
  })

  it('does not download the conversation again after each message', async () => {
    await openAndSend('Salut')
    // The list follows too
    expect(await screen.findByRole('link', { name: /Jeremie.*Vous\s: Salut/ })).toBeInTheDocument()
    const loads = jest.mocked(global.fetch).mock.calls.filter(
      ([url, init]) => String(url).endsWith('/messages/1') && init?.method === 'GET'
    )
    expect(loads).toHaveLength(1)
  })

  const openEditor = async () => {
    renderPage(ConversationPage)
    const log = await findLog()
    // There are two messages: the one of the other person has no button
    fireEvent.click(within(log).getByRole('button', { name: 'Options du message' }))
    fireEvent.click(screen.getByRole('button', { name: 'Modifier le message' }))
    const dialog = screen.getByRole('dialog', { name: 'Modifier le message' })
    const field = within(dialog).getByRole('textbox')
    const save = (value: string) => {
      fireEvent.change(field, { target: { value } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    }
    return { log, dialog, field, save }
  }

  it('lets the author edit a message, and shows what it said before', async () => {
    const { log, field, save } = await openEditor()
    expect(field).toHaveValue('Oui !')
    expect(field).toHaveFocus()
    save('  Oui, toujours  ')
    expect(await within(log).findByText('Oui, toujours')).toBeInTheDocument()
    expect(within(log).queryByText('Oui !')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Vous\s: Oui, toujours/ })).toBeInTheDocument()

    fireEvent.click(within(log).getByRole('button', { name: 'Modifié' }))
    const history = screen.getByRole('dialog', { name: 'Historique du message' })
    const versions = within(history).getAllByRole('listitem').map(item => item.textContent)
    expect(versions).toEqual([
      expect.stringMatching(/^Version actuelle.*Oui, toujours$/),
      expect.stringMatching(/^Message d’origine.*Oui !$/),
    ])
  })

  const openDeletion = async () => {
    renderPage(ConversationPage)
    const log = await findLog()
    fireEvent.click(within(log).getByRole('button', { name: 'Options du message' }))
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer le message' }))
    const dialog = screen.getByRole('dialog', { name: 'Supprimer ce message ?' })
    return { log, dialog }
  }

  it('lets the author delete a message, after a confirmation', async () => {
    const { log, dialog } = await openDeletion()
    expect(within(dialog).getByRole('button', { name: 'Annuler' })).toHaveFocus()
    expect(api.messages[1].body).toBe('Oui !')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    expect(await within(log).findByText('Message supprimé')).toBeInTheDocument()
    expect(within(log).queryByText('Oui !')).not.toBeInTheDocument()
    // Nothing more can be done with it, and the focus is not lost
    expect(within(log).queryByRole('button')).not.toBeInTheDocument()
    expect(log).toHaveFocus()
    const row = screen.getByRole('link', { name: /Jeremie.*Message supprimé/ })
    expect(row).not.toHaveTextContent('Vous')
  })

  it('keeps the message when the deletion fails', async () => {
    api.failWith = method => (method === 'DELETE' ? 503 : undefined)
    const { log, dialog } = await openDeletion()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Nos serveurs')
    expect(within(log).getByText('Oui !')).toBeInTheDocument()
  })

  it('keeps the new text when an edit fails', async () => {
    api.failWith = method => (method === 'PUT' ? 503 : undefined)
    const { dialog, field, save } = await openEditor()
    save('Oui, toujours')
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Nos serveurs')
    expect(field).toHaveValue('Oui, toujours')
    expect(api.messages[1].body).toBe('Oui !')
  })

  it('refuses an empty or too long edit, and saves nothing without a change', async () => {
    const { dialog, field, save } = await openEditor()
    const button = within(dialog).getByRole('button', { name: 'Enregistrer' })
    fireEvent.change(field, { target: { value: '  ' } })
    expect(button).toBeDisabled()
    fireEvent.change(field, { target: { value: 'a'.repeat(1001) } })
    expect(button).toBeDisabled()
    expect(within(dialog).getByRole('alert')).toHaveTextContent('1001 / 1000')
    save('Oui !')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.messages[1].history).toBeUndefined()
  })

  it('saves the draft once the user pauses, and not for each letter', async () => {
    renderPage(ConversationPage)
    await findLog()
    const countSaves = () =>
      jest.mocked(global.fetch).mock.calls.filter(([url]) => String(url).includes('/drafts/')).length
    type('Je')
    type('Je pas')
    type('Je passe')
    expect(countSaves()).toBe(0)
    await waitFor(() => expect(api.drafts[1]).toBe('Je passe'), { timeout: 2000 })
    expect(countSaves()).toBe(1)

    // Sent: nothing is left to write
    pressEnter()
    await waitFor(() => expect(api.drafts[1]).toBe(''))
  })

  it('saves the draft when leaving, and shows it when coming back', async () => {
    const { unmount } = renderPage(ConversationPage)
    await findLog()
    type('Je passe')
    unmount()
    await waitFor(() => expect(api.drafts[1]).toBe('Je passe'))

    queryClient.clear()
    renderPage(ConversationPage)
    await waitFor(() => expect(getInput()).toHaveValue('Je passe'))
  })

  it('never replaces what is being typed with an old draft', async () => {
    api.drafts[1] = 'Ancien'
    renderPage(ConversationPage)
    type('Nouveau')
    await findLog()
    await screen.findByRole('link', { name: /Jeremie/ })
    expect(getInput()).toHaveValue('Nouveau')
  })

  it.each(['99', 'abc'])('handles the unknown conversation "%s"', async id => {
    goTo('/conversations/[id]', id)
    renderPage(ConversationPage)
    expect(await screen.findByText('Conversation introuvable')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})

describe('New conversation page', () => {
  beforeEach(() => goTo('/conversations/new'))

  const renderPicker = async () => {
    renderPage(NewConversationPage)
    const main = screen.getByRole('main')
    await within(main).findByRole('link', { name: /Jeremie/ })
    const field = within(main).getByRole('searchbox', { name: 'Rechercher un utilisateur' })
    const findCamille = async () => {
      fireEvent.change(field, { target: { value: 'cam' } })
      return within(main).findByRole('button', { name: /^Camille/ })
    }
    return { main, field, findCamille }
  }

  it('shows the recent contacts, not everyone', async () => {
    const { main } = await renderPicker()
    expect(within(main).getByRole('heading', { name: 'Contacts récents' })).toBeInTheDocument()
    const names = within(main).getAllByRole('link').map(link => link.textContent)
    expect(names.slice(-2)).toEqual(['EElodie', 'JJeremieConversation en cours'])
    expect(within(main).queryByText('Camille')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalledWith('/api/users', expect.anything())
  })

  it('explains what to do without any contact', async () => {
    api.conversations.length = 0
    renderPage(NewConversationPage)
    expect(await screen.findByText('Aucun contact récent')).toBeInTheDocument()
  })

  it('creates a conversation only once, then opens it', async () => {
    const { findCamille } = await renderPicker()
    const camille = await findCamille()
    fireEvent.click(camille)
    fireEvent.click(camille)
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/conversations/101'))
    expect(api.posts).toHaveLength(1)
    expect(api.posts[0]).toMatchObject({
      path: '/conversations/1',
      body: { senderNickname: 'Thibaut', recipientId: 5, recipientNickname: 'Camille' },
    })
    const list = screen.getByRole('navigation')
    expect(await within(list).findByRole('link', { name: /Camille/ })).toBeInTheDocument()
  })

  it('searches for someone, then writes to them', async () => {
    const { main, field } = await renderPicker()
    fireEvent.change(field, { target: { value: 'cam' } })
    expect(await within(main).findByText('1 résultat')).toBeInTheDocument()
    expect(api.searches).toEqual(['cam'])
    expect(within(main).queryByRole('link', { name: /Jeremie/ })).not.toBeInTheDocument()

    // Emptying the field brings the recent contacts back
    fireEvent.click(within(main).getByRole('button', { name: 'Effacer la recherche' }))
    expect(field).toHaveFocus()
    expect(await within(main).findByRole('link', { name: /Jeremie/ })).toBeInTheDocument()

    fireEvent.change(field, { target: { value: 'cam' } })
    fireEvent.click(await within(main).findByRole('button', { name: /^Camille/ }))
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/conversations/101'))
  })

  it('opens the existing conversation instead of creating a second one', async () => {
    const { main } = await renderPicker()
    expect(within(main).getByRole('link', { name: /Jeremie/ })).toHaveAttribute('href', '/conversations/1')
    expect(within(main).queryByText('Thibaut')).not.toBeInTheDocument()
  })

  it('only mentions the conversations in which something was said', async () => {
    const { main } = await renderPicker()
    const elodie = within(main).getByRole('link', { name: 'Elodie' })
    expect(elodie).toHaveAttribute('href', '/conversations/3')
    expect(await within(main).findByRole('link', { name: 'Jeremie Conversation en cours' })).toBeInTheDocument()
  })

  it('explains when the creation fails', async () => {
    api.failWith = method => (method === 'POST' ? 503 : undefined)
    const { findCamille } = await renderPicker()
    const camille = await findCamille()
    fireEvent.click(camille)
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être créée')
    expect(mockRouter.push).not.toHaveBeenCalled()
    expect(camille).toBeEnabled()
  })
})
