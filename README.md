# leboncoin messaging

A messaging app for the [leboncoin frontend test](https://github.com/leboncoin/frontend-technical-test): read conversations, send messages and start new ones, on desktop and mobile, in French and English.

I spent about 2 hours on it.

![The app in light and dark themes](docs/media/app.webp)

**[See the main scenarios on video](e2e/scenarios.md)**

## Run it

You need Node.js 22.12 or later.

```bash
npm ci
npm run start-server   # mock API on http://localhost:3005
npm run dev            # app on http://localhost:3000, in a second terminal
```

| Command | What it does |
| --- | --- |
| `npm test` | Unit and page tests |
| `npm run test:e2e` | Main scenarios and accessibility, in a real browser. Run `npx playwright install chromium` once, and stop `npm run dev` |
| `npm run build && npm start` | Production version. Set `NEXT_PUBLIC_API_URL` before building |
| `npm run generate-large-db`, then `npm run start-server:large` | Mock API with 10,000 users and more than 90,000 messages |

**To try it with two people**, open a private window and click the round avatar to change account.

**To try an outage**, stop the mock API, send a message, start the API again, then click "Try again".

## What it does

| Request | Answer |
| --- | --- |
| List of conversations | Most recent first, with the last message: [list](src/components/ConversationList.tsx#L31-L54) |
| Conversation | Sent messages show at once, and received ones live: [conversation](src/components/ConversationThread.tsx#L31-L146), [sending](src/api/messages.ts#L135-L191) |
| Desktop and mobile | Side by side, or one screen at a time: [layout](src/components/MessagingLayout.module.css#L22-L37) |
| Bonus 1: new conversation | Recent contacts first, the others through search: [page](src/components/RecipientPicker.tsx#L17-L47), [creation](src/api/conversations.ts#L76-L108) |
| Bonus 2: server crashes | Data on screen stays there, and a failed message can be sent again: [every state of a request](src/components/QueryStatus.tsx#L19-L61), [timeouts and errors](src/api/client.ts#L35-L81) |

I also added [unread messages](src/api/reads.ts#L26-L55), ["writing…"](src/components/TypingIndicator.tsx#L11-L30), [drafts](src/api/drafts.ts#L13-L62), [message editing and deletion](src/api/messages.ts#L96-L120), [search](src/components/MessageSearch.tsx#L26-L90), [pins](src/api/pins.ts#L19-L47), [nicknames](src/api/nicknames.ts#L30-L39), [a dark theme](src/styles/globals.css#L31-L52) and [a choice of account](src/components/AccountMenu.tsx#L17-L42).

## Main choices

- **Next.js 15, Pages Router and CSS Modules**, as in the original project. I upgraded Next.js within version 15 for its security fixes.
- **TanStack Query** for server data and **TanStack Virtual** for long lists ([code](src/components/VirtualList.tsx#L17-L57)). No other state, interface or validation library: the app doesn't need them.
- **The server sends the list in the first HTML**, in the right language and theme, which are saved in cookies. If the API takes more than 300 ms, the page leaves without the list and the browser loads it. [Code](src/api/fetchInitialData.ts#L13-L30)
- **Live messages use a WebSocket, and sending uses HTTP**, which clearly says whether it worked. If the WebSocket is lost, the app reconnects, and refreshes every 10 to 30 seconds meanwhile. [Code](src/api/live.tsx#L90-L113)
- **A failed message is never sent again automatically.** It may have reached the server before the connection dropped, so the user decides. [Code](src/api/queryClient.ts#L23-L29)
- **API responses are checked before use.** If one conversation out of 50 is invalid, the other 49 still show. [Code](src/api/parsers.ts#L24-L43)
- **User tokens stay on the server.** The API returns them with every user, so the app goes through its own routes, which remove them. [Code](src/pages/api/users.ts#L6-L25)
- **Ctrl+F opens the app's own search.** Only the messages on screen are in the page, so the browser's search would miss the others. Pressing it twice opens the browser's. [Code](src/components/ConversationThread.tsx#L56-L70)

## Quality

- **Tests** go through whole pages, as a user would. Playwright runs the production version with the real mock API: [scenarios](e2e/scenarios.md).
- **Accessibility:** it works with a keyboard, and axe finds no issue on the main screens, in both themes ([test](e2e/accessibility.spec.ts#L13-L78)).
- **Checks on GitHub:** lint, tests and production build run at each push ([workflow](.github/workflows/test.yml#L15-L20)).
- **Unexpected errors** go through [one function](src/utils/reportError.ts#L1-L4), ready for a monitoring tool.

## Changes to the mock API

This is a frontend test, so the backend stays simple: it still uses a JSON file, where I would otherwise use a database with indexes.

- **Fixed:** a new conversation was only listed after a restart ([code](src/server/middleware/conversations.js#L26-L28)).
- **Added:** [the last message of each conversation](src/server/middleware/conversations.js#L203-L218), [unread messages](src/server/middleware/conversations.js#L153-L166), [drafts](src/server/middleware/conversations.js#L144-L151), [pins](src/server/middleware/conversations.js#L168-L179), [nicknames](src/server/middleware/conversations.js#L181-L195), [message editing](src/server/middleware/conversations.js#L124-L134) and [a WebSocket](src/server/live.js#L12-L48). Deleting [a conversation](src/server/middleware/conversations.js#L112-L121) or [a message](src/server/middleware/conversations.js#L137-L142) was described in the Swagger file, but didn't work.

A deleted conversation only disappears for the person who deletes it. The server also [answers before it saves](src/server/saveLater.js#L10-L27), as json-server rewrites its whole file on each change. The routes are in the [Swagger file](docs/api-swagger.yaml).
