# leboncoin messaging

A messaging interface built for the [leboncoin frontend test](https://github.com/leboncoin/frontend-technical-test). Users can read their conversations, send messages, start new conversations, search, and organise their list, on desktop and mobile, in French and English.

I spent about 2 hours on it.

This is a frontend test, so I kept the backend simple: the mock API still reads and writes a JSON file. Otherwise, I would have used a real database with indexes, and a real login.

## Run it

You need Node.js 20.9 or later (`.nvmrc` has the recommended version).

```bash
npm ci
npm run start-server   # mock API on http://localhost:3005
npm run dev            # app on http://localhost:3000, in a second terminal
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the unit and page tests |
| `npm run test:e2e` | Builds the app and runs the main scenarios in a real browser. Run `npx playwright install chromium` once before, and stop `npm run dev` |
| `npm run lint` | Checks the code style |
| `npm run build && npm start` | Builds and runs the production version |
| `npm run generate-large-db` | Creates a database with 10,000 users and 90,000 messages, 50,000 of them in one conversation |
| `npm run start-server:large` | Runs the mock API with that database, in place of `start-server` |
| `npm run backfill-db [file]` | Adds what an older database is missing, such as the last messages. Runs by itself before the mock API starts |

Set `NEXT_PUBLIC_API_URL` before building to use another API address.

**To use another account**, click the round avatar at the top of the list. There is no real login: the choice is saved in a cookie.

**To talk to yourself live**, open a second browser or a private window, choose the other person there, and open the same conversation in both. Two tabs of the same browser share the same account.

**To see how outages are handled**, stop the mock API while a conversation is open, send a message, start the API again, then click "Try again".

## What it does

| Request | Answer |
| --- | --- |
| List the conversations | Most recent first, with the other person's name, the last message and a short date |
| Open a conversation and send messages | Sent messages appear immediately, and incoming ones live |
| Desktop and mobile | Side by side on desktop, one screen at a time on mobile |
| Bonus 1: create a conversation | The **+** button. Someone you already talk to opens the existing conversation |
| Bonus 2: handle server crashes | See [When the servers crash](#when-the-servers-crash) |

Beyond what was asked, I added:

- **Live messages**, and "writing…" while the other person types.
- **Editing and deleting messages**, with the three dots next to your own. An edited message is marked "Edited", and a click on it shows every previous version.
- **Drafts.** Unsent text is saved, shown in the list, and only visible to its author.
- **A menu on each conversation** (the three dots) to pin it, give the person a nickname or delete the conversation.
- **User search**, done by the server: the magnifying glass above the list, and the new conversation page.
- **Message search.** Ctrl+F (Cmd+F on Mac) searches the messages when the focus is in a conversation, and the users everywhere else. Pressing it again opens the browser's own search.
- **Light and dark themes**, following the device by default.
- **An account menu**, to try the app as someone else.
- **A button back to the latest messages**, once the last two are out of sight.

### Starting point

The repository came with a welcome page, the types, a hard-coded user and a mock API. The whole interface is new. This is what the mock API already offered, and what I added:

| | Provided | Added |
| --- | --- | --- |
| Conversations | Routes to list and create them | The list, the conversation page and the creation page |
| Messages | Routes to list and send them | Reading, sending, retrying, and searching in a conversation |
| Deleting a conversation | Described in the Swagger file, but not working (404) | The route, for one person only, and the menu that uses it |
| Users | A route that returns everyone, with their tokens | Routes that remove the tokens, and the user search |
| Logged user | An id written in the code | The choice of an account |
| Deleting a message | Described in the Swagger file, but not working (404) | The route, and the modal that uses it |
| Live messages, message editing, drafts, pins, private nicknames, languages, themes | Nothing | Everything |

## Main choices

### Stack

- **Next.js 15, Pages Router and CSS Modules:** what the project already used. I upgraded Next.js within version 15 to fix known security flaws, some of them critical, without a major migration. For the same reason, `sharp` is newer and `postcss` has a minimum version. They are why Node.js 18 is no longer enough.
- **TanStack Query** for server data. Caching, retries, polling, cancellation and offline handling are easy to get subtly wrong by hand. It costs about 10 kB, and no other state library is needed.
- **TanStack Virtual** for long lists (see [Accessibility and speed](#accessibility-and-speed)).
- **Nunito Sans**, the default font of leboncoin's public design system, [Spark](https://github.com/leboncoin/spark-web). The file (31 kB, [open licence](src/styles/fonts/OFL.txt)) is in the project, so nothing is requested from Google.
- **No UI, validation or translation library.** The app is small enough for typed files to do the job.

### Language

The language is saved in a cookie, so the server sends each page in the right language from the start. On a first visit, it follows the browser's settings. The address stays the same in every language.

The trade-off is that pages are rendered on each request instead of once at build time, so a CDN can't simply cache them.

### Light and dark

The theme follows the device until the user chooses light or dark. The choice is also in a cookie, so the page never shows in the wrong colours first. When it follows the device, CSS alone picks the colours and the icon.

### Sending a message

- **A failed message is never resent automatically, even after being offline.** It may have reached the server before the connection dropped, so resending could post it twice. The message stays on screen with "Try again" and "Delete", and the user decides.
- **Messages are sent one at a time**, so they arrive in the order they were written.
- **Unconfirmed messages are kept apart from the server's data.** A refresh can't erase them.

### Editing and deleting a message

- **Both people can see the previous versions of an edited message.** It matters when people agree on a price.
- **A deleted message leaves "Message deleted" in its place**, for both people. Its text and its history are really erased from the server, not only hidden.
- **The server checks who the author is.** Hiding the button would not be enough.
- **Editing happens in a window, not in the list**, because a row leaves the page when it is scrolled away. If saving fails, the new text stays there.

### Receiving messages live

- **A WebSocket brings new messages and "writing…".** Sending still goes through HTTP, which clearly says whether it worked.
- **The app doesn't depend on it.** If the connection is lost, it connects again by itself, waiting a little longer each time, and the list refreshes every 10 seconds meanwhile. While connected, it only refreshes once a minute, to be safe.
- **"Writing…" is sent at most every 2 seconds**, not for each letter, and disappears after 4 seconds without news.

### Where the data lives

- **Server data is only in TanStack Query's cache**, never copied into another state. A new message updates the list and the open conversation together.
- **The list comes with the last message of each conversation**, so it needs one request, however many rows there are. The messages of a conversation only load when it is opened, then stay in the cache.
- **Pins, nicknames and drafts are saved by the API**, so they follow the user to another device. A pin shows at once, and goes back if it can't be saved.
- **A draft is saved once the user pauses**, or leaves the page.
- **The language, the theme and the account are in cookies**, because the server needs them to send the right page. Everything else is `useState`, next to where it is used.

### The first page

The server sends the page with the first 20 conversations already in it, then the browser loads the rest. On a simulated slow phone, the first name shows after about 0.5 seconds instead of 2.

- **The API can't delay the page for long.** After 300 ms, or if the API is down, the page leaves without the list and the browser loads it as usual.
- **Dates are left to the browser**, which knows the user's time zone. A placeholder keeps their place.
- **The messages of the open conversation are not in the page.** The API returns whole conversations, so they load in the browser.

### Search

- **Users are searched on the server**, with [`/api/users/search`](src/pages/api/users/search.ts): the browser only receives 20 results, however many users match. A request leaves once the user pauses, not for each letter.
- **It also looks in the nicknames** that the user gave.
- **The new conversation page shows recent contacts first**, up to 20. Everyone else is found with the search.
- **Messages are searched in the browser**, because the API already returns the whole conversation.
- **Ctrl+F is replaced on purpose.** Long lists only render what is on screen, so the browser's search would miss most messages.

### When the servers crash

- Loading data is retried twice, because reading is safe to repeat.
- Data already on screen stays there, with a notice that it may be out of date.
- Requests stop after 10 seconds, and refreshes slow from 10 to 30 seconds during an outage, to help the servers recover.
- Offline, a message fails at once and waits on screen until the user sends it again. Deleting a conversation also fails at once, instead of happening much later.

### Safety

- **The app checks each API response before using it**: every field it needs must be there, with the right type. If the API returns 50 conversations and one has no name, the other 49 still show, and the broken one is left out with a warning in the console. Without this check, that single record could crash the whole list. If nothing in the response is usable, the user sees an error, not an empty list.
- `GET /users` returns every user's token. The app calls it from its own server ([`/api/users`](src/pages/api/users.ts)), which removes them.
- Messages are limited to 1,000 characters. Longer text is refused, not silently cut.
- Conversations are private, so search engines are told not to index any page (`X-Robots-Tag`). There is no `robots.txt` on purpose: blocking crawlers would stop them from reading this instruction.
- Security headers, including a Content Security Policy in production.

### Accessibility and speed

- Works with a keyboard. Animations mostly move or fade elements, so they stay smooth, and they are off for people who ask for reduced motion. New messages and errors are announced to screen readers. [axe](https://github.com/dequelabs/axe-core) finds no issue on the main screens and windows, in both themes: this is [checked at each push](e2e/accessibility.spec.ts).
- Long lists only render the rows on screen: conversations, users and messages. A conversation of 50,000 messages opens and scrolls smoothly. The trade-off is that the browser's own search only finds what is displayed, which is why the app has its own.
- Scrolling the list sends no request.
- About 145 kB of JavaScript on first load, most of it React and Next.js.

### Tests

- **Page tests** (`npm test`) go through whole pages against a small in-memory API that can be broken on demand, because that is what users experience: sending, double clicks, outages, retries, drafts and live messages. The mock API has its own tests too, as I changed it.
- **Smoke tests** (`npm run test:e2e`) use the production version in a real browser, with the real mock API: [nine short scenarios](e2e/smoke.spec.ts), such as two people talking live, an outage, or deleting a conversation for one person only.

Both run on GitHub at each push, with the lint.

## Changes to the mock API

**Added**

- **`lastMessage` on each conversation**, so the list doesn't read whole conversations to show one line. The date of the conversation follows it, which keeps the list in the right order.
- **`deletedFor` on each conversation**: the users who deleted it, two at most. The other person keeps the conversation, and a new message brings it back for both.
- **Editing and deleting a message**: `PUT` and `DELETE /message/{messageId}`. The second one was only described in the Swagger file. The old versions are in `history`, on the message.
- **`drafts` on each conversation**, one per user. The API only returns the draft of the person who asks.
- **Pins and private nicknames**, which only their author can see.
- **A WebSocket** at `/live`, for new messages and "writing…". json-server's command line can't have one, so [a small file](src/server/index.js) now starts json-server.
- **Grouped saves.** json-server rewrites its whole file on every change, before answering. The server now answers first, and saves at most once per second.
- **One conversation for two people**: creating it again returns the existing one.
- **Two users**, because the logged user already had a conversation with everyone.

The new routes are in the [Swagger file](docs/api-swagger.yaml).

**Fixed**

- **A new conversation was saved, but only listed after a restart**, because the middleware read `db.json` once, at startup. It now uses live data.

**Differences between the Swagger file and the mock API**

- A message sent without `conversationId` and `authorId` is accepted but never listed. The app sends both.
- The date of a message was described as text, but it is a number. I changed the Swagger file.
