# Browser scenarios

These are the [Playwright](https://playwright.dev) tests. They use the production version of the app in a real browser, and run at each push. Each one starts its own mock API in memory, so they can't affect each other.

```bash
npx playwright install chromium   # once
npm run test:e2e                  # stop "npm run dev" first
```

The videos show these same tests, slowed down. The blue dot is the mouse. With two people, each one has their own browser, side by side.

## 1. Reading and answering

Thibaut opens a conversation and sends a message. It shows at once, the list follows, and it is still there after a reload. [Test](smoke.spec.ts#L4-L17)

![Reading and answering](../docs/media/read-and-send.webp)

## 2. Two people talking live

Thibaut types, and Jeremie sees "écrit…" in the conversation and in the list. The message then arrives without any reload. [Test](smoke.spec.ts#L19-L34)

![Two people talking live](../docs/media/live.webp)

## 3. Editing, then deleting a message

Thibaut changes a message. Jeremie sees it live, marked "Modifié", and opens its history. Thibaut then deletes it, and both see "Message supprimé". [Test](smoke.spec.ts#L36-L59)

![Editing, then deleting a message](../docs/media/edit-and-delete.webp)

## 4. An outage

The API is really stopped. The message fails and stays on screen. Once the API is back, nothing is sent until Thibaut clicks "Réessayer", and Jeremie receives it only once. [Test](smoke.spec.ts#L81-L99)

![An outage](../docs/media/outage.webp)

## 5. Drafts

Thibaut leaves in the middle of a message. The text is still there after a reload and shows in the list. Jeremie never sees it. [Test](smoke.spec.ts#L101-L114)

![Drafts](../docs/media/draft.webp)

## 6. Pinning, then deleting for one person

Thibaut pins a conversation, then deletes it. Jeremie still has it, and brings it back by writing. [Test](smoke.spec.ts#L116-L138)

![Pinning, then deleting for one person](../docs/media/pin-and-delete.webp)

## 7. A new conversation

The page shows recent contacts. Camille is not one of them, so Thibaut searches for the name. [Test](smoke.spec.ts#L69-L79)

![A new conversation](../docs/media/new-conversation.webp)

## 8. Switching account

Choosing another person shows their own conversations. [Test](smoke.spec.ts#L61-L67)

![Switching account](../docs/media/switch-account.webp)

## 9. On a phone

One screen at a time, with a button to go back. [Test](smoke.spec.ts#L144-L151)

![On a phone](../docs/media/phone.webp)

## 10. Accessibility

axe looks for problems such as weak contrast or missing labels, in the light and dark themes:

- **Pages:** home, conversation, message search, new conversation. [Test](accessibility.spec.ts#L17)
- **Menus and windows:** accounts, conversation menu, then the options, editing, history and deletion of a message. [Test](accessibility.spec.ts#L36)

![Message options in the light theme, message history in the dark theme](../docs/media/windows.webp)
