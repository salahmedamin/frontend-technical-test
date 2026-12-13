import { devices } from '@playwright/test'
import { expect, getInput, getList, getMessages, JEREMIE, test, THIBAUT } from './fixtures'

test('reads a conversation and answers', async ({ openAs }) => {
  const page = await openAs(THIBAUT)
  await getList(page).getByRole('link', { name: /Jeremie/ }).click()
  await expect(getMessages(page)).toContainText('premier message')

  await getInput(page).fill('Toujours disponible ?')
  await getInput(page).press('Enter')
  await expect(getMessages(page).getByText('Toujours disponible ?')).toBeVisible()
  await expect(getInput(page)).toHaveValue('')
  await expect(getList(page)).toContainText('Vous : Toujours disponible ?')

  await page.reload()
  await expect(getMessages(page).getByText('Toujours disponible ?')).toHaveCount(1)
})

test('two people talk live, and see each other writing', async ({ openAs }) => {
  const thibaut = await openAs(THIBAUT, '/conversations/1')
  const jeremie = await openAs(JEREMIE, '/conversations/1')
  await expect(getMessages(jeremie)).toBeVisible()
  await expect(getMessages(thibaut)).toBeVisible()

  await getInput(thibaut).pressSequentially('Salut')
  await expect(jeremie.getByText('Thibaut écrit')).toBeVisible()
  await expect(getList(jeremie)).toContainText('écrit…')
  await expect(thibaut.getByText('Jeremie écrit')).toBeHidden()

  await getInput(thibaut).press('Enter')
  // Well before the next refresh
  await expect(getMessages(jeremie).getByText('Salut')).toBeVisible({ timeout: 2000 })
  await expect(jeremie.getByText('Thibaut écrit')).toBeHidden()
})

test('shows what is unread, until it is opened', async ({ openAs }) => {
  const thibaut = await openAs(THIBAUT)
  const jeremie = await openAs(JEREMIE, '/conversations/1')
  await expect(getList(thibaut).getByRole('link', { name: /Jeremie/ })).toBeVisible()
  await expect(thibaut).toHaveTitle('Messages - leboncoin')

  await getInput(jeremie).fill('Bonjour')
  await getInput(jeremie).press('Enter')
  await expect(thibaut).toHaveTitle('(1) Messages - leboncoin')
  await getInput(jeremie).fill('Toujours disponible ?')
  await getInput(jeremie).press('Enter')
  await expect(thibaut).toHaveTitle('(2) Messages - leboncoin')
  await expect(getList(thibaut)).toContainText('2 messages non lus')
  await thibaut.reload()
  await expect(getList(thibaut)).toContainText('2 messages non lus')

  const saved = thibaut.waitForResponse(response => response.url().includes('/reads/1/1') && response.ok())
  await getList(thibaut).getByRole('link', { name: /Jeremie/ }).click()
  await expect(getMessages(thibaut).getByText('Toujours disponible ?')).toBeVisible()
  await saved
  await thibaut.goto('/')
  await expect(getList(thibaut).getByRole('link', { name: /Jeremie/ })).toBeVisible()
  await expect(getList(thibaut)).not.toContainText('non lu')
  await expect(thibaut).toHaveTitle('Messages - leboncoin')
})

test('edits a message, then deletes it, for both people', async ({ openAs }) => {
  const thibaut = await openAs(THIBAUT, '/conversations/1')
  const jeremie = await openAs(JEREMIE, '/conversations/1')
  const chooseOption = async (text: string, name: string) => {
    const message = getMessages(thibaut).getByRole('listitem').filter({ hasText: text })
    await message.hover()
    await message.getByRole('button', { name: 'Options du message' }).click()
    await thibaut.getByRole('dialog').getByRole('button', { name }).click()
  }
  await chooseOption('second message', 'Modifier le message')
  await thibaut.getByRole('dialog').getByRole('textbox').fill('Finalement, non')
  await thibaut.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(getMessages(thibaut)).toContainText('Finalement, non')

  await expect(getMessages(jeremie)).toContainText('Finalement, non', { timeout: 2000 })
  await getMessages(jeremie).getByRole('button', { name: 'Modifié' }).click()
  await expect(jeremie.getByRole('dialog')).toContainText('second message')
  await jeremie.keyboard.press('Escape')

  await chooseOption('Finalement, non', 'Supprimer le message')
  await thibaut.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click()
  await expect(getMessages(jeremie).getByText('Message supprimé')).toBeVisible({ timeout: 2000 })
  await expect(getMessages(jeremie)).not.toContainText('Finalement, non')
})

test('switches account', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Compte Thibaut' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Jeremie/ }).click()
  await expect(page.getByRole('button', { name: 'Compte Jeremie' })).toBeVisible()
  await expect(getList(page).getByRole('link', { name: /Thibaut/ })).toBeVisible()
})

test('finds someone and starts a conversation', async ({ openAs }) => {
  const page = await openAs(THIBAUT, '/conversations/new')
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: /Jeremie/ })).toBeVisible()
  // Only the recent contacts are offered, the others are found by name
  await expect(main.getByText('Camille')).toBeHidden()
  await main.getByRole('searchbox').fill('cam')
  await main.getByRole('button', { name: /Camille/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Camille' })).toBeVisible()
  await expect(page).toHaveURL(/\/conversations\/\d+$/)
})

test('an outage loses nothing, and only the user sends again', async ({ api, openAs }) => {
  const page = await openAs(THIBAUT, '/conversations/1')
  await expect(getMessages(page)).toContainText('premier message')

  await api.stop()
  await getInput(page).fill('Après la panne')
  await getInput(page).press('Enter')
  await expect(getMessages(page).getByText('Message non envoyé')).toBeVisible()
  await expect(getMessages(page)).toContainText('premier message')

  await api.start()
  const jeremie = await openAs(JEREMIE, '/conversations/1')
  await expect(getMessages(jeremie)).toContainText('premier message')
  await expect(getMessages(jeremie)).not.toContainText('Après la panne')

  await page.getByRole('button', { name: 'Réessayer' }).click()
  await expect(getMessages(page).getByText('Message non envoyé')).toBeHidden()
  await expect(getMessages(jeremie).getByText('Après la panne')).toHaveCount(1)
})

test('keeps a draft, hidden from the other person', async ({ openAs }) => {
  const page = await openAs(THIBAUT, '/conversations/1')
  await expect(getMessages(page)).toBeVisible()
  await getInput(page).fill('Je réfléchis')
  // Reloading at once: the draft is saved when leaving
  await page.reload()
  await expect(getInput(page)).toHaveValue('Je réfléchis')
  await page.goto('/')
  await expect(getList(page)).toContainText('Brouillon : Je réfléchis')

  const jeremie = await openAs(JEREMIE)
  await expect(getList(jeremie).getByRole('link', { name: /Thibaut/ })).toBeVisible()
  await expect(jeremie.getByText('Je réfléchis')).toBeHidden()
})

test('pins a conversation, then deletes it for one person only', async ({ openAs }) => {
  const page = await openAs(THIBAUT)
  const chooseOption = async (name: string) => {
    await page.getByRole('button', { name: 'Options de la conversation avec Jeremie' }).click()
    await page.getByRole('menuitem', { name }).click()
  }
  const saved = page.waitForResponse(response => response.url().includes('/pins/1/1') && response.ok())
  await chooseOption('Épingler')
  await saved
  await page.reload()
  await expect(getList(page).getByText('Épinglée')).toBeVisible()

  await chooseOption('Supprimer la conversation')
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click()
  await expect(getList(page).getByRole('link', { name: /Jeremie/ })).toBeHidden()

  // The other person still has it, and brings it back by writing
  const jeremie = await openAs(JEREMIE, '/conversations/1')
  await expect(getMessages(jeremie)).toContainText('premier message')
  await getInput(jeremie).fill('Tu es là ?')
  await getInput(jeremie).press('Enter')
  await expect(getList(page).getByRole('link', { name: /Jeremie.*Tu es là/ })).toBeVisible()
})

test.describe('on a phone', () => {
  const { viewport, userAgent, hasTouch, isMobile, deviceScaleFactor } = devices['Pixel 7']
  test.use({ viewport, userAgent, hasTouch, isMobile, deviceScaleFactor })

  test('shows one screen at a time', async ({ page }) => {
    await page.goto('/')
    await getList(page).getByRole('link', { name: /Jeremie/ }).tap()
    await expect(getMessages(page)).toContainText('premier message')
    await expect(getList(page)).toBeHidden()
    await page.getByRole('link', { name: 'Retour aux conversations' }).tap()
    await expect(getList(page)).toBeVisible()
  })
})
