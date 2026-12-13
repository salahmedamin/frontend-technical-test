import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { API_PORT } from '../playwright.config'
import { expect, getList, getMessages, JEREMIE, test, THIBAUT } from './fixtures'

/** What a machine can detect: contrast, missing names, wrong roles… The rest needs a person. */
async function expectNoIssue(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const issues = violations.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.html).join(' ')}`)
  expect(issues, screen).toEqual([])
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    // Without animations, as colours can't be measured on something that is still fading in
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })

    test('axe finds no issue on the pages', async ({ openAs }) => {
      const page = await openAs(THIBAUT)
      await expect(getList(page).getByRole('link', { name: /Jeremie/ })).toBeVisible()
      await page.request.post(`http://localhost:${API_PORT}/messages/1`, {
        data: { conversationId: 1, authorId: JEREMIE, timestamp: 1_800_000_000, body: 'Bonjour' },
      })
      await expect(getList(page)).toContainText('1 message non lu')
      await expectNoIssue(page, 'home')

      await page.goto('/conversations/1')
      await expect(getMessages(page)).toContainText('premier message')
      await expectNoIssue(page, 'conversation')

      await page.getByRole('button', { name: 'Rechercher dans la conversation' }).click()
      await page.getByRole('searchbox').fill('message')
      await expect(page.getByText(/résultats/)).toBeVisible()
      await expectNoIssue(page, 'message search')

      await page.goto('/conversations/new')
      await expect(page.getByRole('main').getByRole('link', { name: /Jeremie/ })).toBeVisible()
      await expectNoIssue(page, 'new conversation')
    })

    test('axe finds no issue in the menus and windows', async ({ openAs }) => {
      const page = await openAs(THIBAUT, '/conversations/1')
      await expect(getMessages(page)).toContainText('premier message')
      const dialog = page.getByRole('dialog')

      await page.getByRole('button', { name: 'Compte Thibaut' }).click()
      await expect(dialog.getByRole('button', { name: /Jeremie/ })).toBeVisible()
      await expectNoIssue(page, 'accounts')
      await page.keyboard.press('Escape')

      await page.getByRole('button', { name: 'Options de la conversation avec Jeremie' }).click()
      await expect(page.getByRole('menu')).toBeVisible()
      await expectNoIssue(page, 'conversation menu')
      await page.keyboard.press('Escape')

      const openOptions = async () => {
        const message = getMessages(page).getByRole('listitem').filter({ hasText: 'second message' })
        await message.hover()
        await message.getByRole('button', { name: 'Options du message' }).click()
      }
      await openOptions()
      await expectNoIssue(page, 'message options')
      await dialog.getByRole('button', { name: 'Modifier le message' }).click()
      await expectNoIssue(page, 'message editing')
      await dialog.getByRole('textbox').fill('Le second message, modifié')
      await dialog.getByRole('button', { name: 'Enregistrer' }).click()

      await getMessages(page).getByRole('button', { name: 'Modifié' }).click()
      await expect(dialog).toContainText('Version actuelle')
      await expectNoIssue(page, 'message history')
      await page.keyboard.press('Escape')

      await openOptions()
      await dialog.getByRole('button', { name: 'Supprimer le message' }).click()
      await expectNoIssue(page, 'message deletion')
    })
  })
}
