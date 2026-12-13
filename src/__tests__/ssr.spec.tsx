import { act, screen, waitFor, within } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import type { AppContext } from 'next/app'
import type { Router } from 'next/router'
import App from '../pages/_app'
import HomePage from '../pages'
import { createQueryClient } from '../api/queryClient'
import { installFakeApi } from '../testing/fakeApi'
import { goTo, mockRouter } from '../testing/router'

jest.mock('next/router', () => ({
  useRouter: () => jest.requireActual('../testing/router').mockRouter,
}))

// React's server code needs these when it loads, and jsdom doesn't have them
jest.mock('react-dom/server', () => {
  const { TextEncoder } = jest.requireActual('util')
  const MessageChannel = class {
    port1 = {}
    port2 = { postMessage: () => {} }
  }
  Object.assign(globalThis, { TextEncoder, MessageChannel })
  const server = jest.requireActual('react-dom/server')
  Object.assign(globalThis, { MessageChannel: undefined })
  return server
})

let api: ReturnType<typeof installFakeApi>

beforeEach(() => {
  api = installFakeApi()
  goTo('/')
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  createQueryClient().clear()
  jest.restoreAllMocks()
  jest.useRealTimers()
})

/** What App.getInitialProps gives to the first page. */
const getProps = async (cookie = ''): Promise<Parameters<typeof App>[0]> => ({
  ...(await App.getInitialProps({
    Component: HomePage,
    ctx: { req: { headers: { cookie } } },
  } as unknown as AppContext)),
  Component: HomePage,
  router: mockRouter as unknown as Router,
  pageProps: {},
})

const renderHtml = async (cookie?: string) => {
  const props = await getProps(cookie)
  const container = document.createElement('div')
  container.innerHTML = renderToString(<App {...props} />)
  return { props, container }
}
const getRows = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('nav li'), row => row.textContent?.match(/Jeremie|Elodie|Jéjé/)?.[0])

describe('First page sent by the server', () => {
  it('already shows the conversations, with the pins and nicknames', async () => {
    api.nicknames.push({ contactId: 2, nickname: 'Jéjé' })
    expect(getRows((await renderHtml()).container)).toEqual(['Elodie', 'Jéjé'])
    api.pins.push(1)
    const { container } = await renderHtml()
    expect(getRows(container)).toEqual(['Jéjé', 'Elodie'])
    // The last message comes with the list
    expect(container).toHaveTextContent('Oui !')
  })

  it('belongs to the account of the cookie', async () => {
    const { userId } = await getProps('user=4')
    expect(userId).toBe(4)
    expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/conversations\/4$/), expect.anything())
    expect((await getProps('user=oops')).userId).toBe(1)
  })

  it('leaves the dates to the browser, which takes over without any difference', async () => {
    const onRecoverableError = jest.fn()
    const { props, container } = await renderHtml()
    expect(container.querySelector('time')).toBeNull()
    expect(within(container).getAllByTestId('date-skeleton')).toHaveLength(2)

    document.body.append(container)
    const root = await act(async () =>
      hydrateRoot(container, <App {...props} />, { onRecoverableError })
    )
    await waitFor(() => expect(container.querySelectorAll('nav time')).toHaveLength(2))
    expect(screen.queryByTestId('date-skeleton')).not.toBeInTheDocument()
    expect(onRecoverableError).not.toHaveBeenCalled()
    await act(async () => root.unmount())
    container.remove()
  })

  it('only sends the first rows', async () => {
    for (let id = 100; id < 200; id++) api.conversations.push({ ...api.conversations[0], id })
    api.pins.push(150)
    const { initialData } = await getProps()
    expect(initialData?.conversations).toHaveLength(20)
    expect(initialData?.conversations?.[0].id).toBe(150)
  })

  it('is still sent when the API is down or too slow', async () => {
    api.failWith = () => 503
    const { container } = await renderHtml()
    expect(getRows(container)).toEqual([])
    expect(container).toHaveTextContent('Chargement des conversations')

    global.fetch = jest.fn(
      (_url, { signal }: RequestInit) =>
        new Promise((_resolve, reject) =>
          signal!.addEventListener('abort', () => reject(new Error('aborted')))
        )
    ) as unknown as typeof fetch
    jest.useFakeTimers()
    const onReady = jest.fn()
    void getProps().then(onReady)
    await jest.advanceTimersByTimeAsync(299)
    expect(onReady).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(1)
    expect(onReady).toHaveBeenCalledWith(
      expect.objectContaining({ initialData: { pinnedIds: [] } })
    )
  })
})
