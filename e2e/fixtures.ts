import { test as base, type Page } from '@playwright/test'
import type { Server } from 'http'
import type { Socket } from 'net'
import { API_PORT } from '../playwright.config'
import createServer from '../src/server'
import db from '../src/server/db.json'

export const THIBAUT = 1
export const JEREMIE = 2

/** The real mock API with the data of db.json, in memory. It can be stopped to play an outage. */
function createMockApi() {
  const data = structuredClone(db)
  const sockets = new Set<Socket>()
  let server: Server

  return {
    start: async () => {
      server = createServer(data, { logger: false })
      server.on('connection', socket => sockets.add(socket))
      await new Promise<void>(resolve => server.listen(API_PORT, resolve))
    },
    stop: async () => {
      const closed = new Promise(resolve => server.close(resolve))
      sockets.forEach(socket => socket.destroy())
      sockets.clear()
      await closed
    },
  }
}

interface Fixtures {
  api: ReturnType<typeof createMockApi>
  /** Opens the app as someone, in a browser of their own. */
  openAs: (userId: number, path?: string) => Promise<Page>
}

export const test = base.extend<Fixtures>({
  api: [
    async ({}, use) => {
      const api = createMockApi()
      await api.start()
      await use(api)
      await api.stop()
    },
    { auto: true },
  ],
  openAs: async ({ browser, baseURL }, use) => {
    const pages: Page[] = []
    await use(async (userId, path = '/') => {
      const context = await browser.newContext()
      await context.addCookies([{ name: 'user', value: String(userId), url: baseURL }])
      const page = await context.newPage()
      pages.push(page)
      await page.goto(path)
      return page
    })
    await Promise.all(pages.map(page => page.context().close()))
  },
})

export { expect } from '@playwright/test'

export const getInput = (page: Page) => page.getByRole('textbox', { name: 'Votre message' })
export const getMessages = (page: Page) => page.getByRole('log')
export const getList = (page: Page) => page.getByRole('navigation', { name: 'Messages' })
