import { pinnedFirst } from '../utils/conversation'
import { fetchConversations, newestFirst } from './conversations'
import type { InitialData } from './initialData'
import { fetchNicknames } from './nicknames'
import { fetchPins } from './pins'

/** A slow API must not delay the page: after this, the browser loads the list itself. */
const TIMEOUT_MS = 300
/** Enough to fill a screen. The browser then loads the others. */
const ROWS = 20

/** Server side only. Never fails: what can't be loaded is left out. */
export async function fetchInitialData(userId: number): Promise<InitialData> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  const [conversations, nicknames, pinnedIds = []] = await Promise.all([
    fetchConversations(userId, controller.signal).catch(leaveOut),
    fetchNicknames(userId, controller.signal).catch(leaveOut),
    fetchPins(userId, controller.signal).catch(leaveOut),
  ])
  clearTimeout(timer)

  return {
    conversations:
      conversations && pinnedFirst(newestFirst(conversations), new Set(pinnedIds)).slice(0, ROWS),
    nicknames,
    pinnedIds,
  }
}

function leaveOut(error: unknown) {
  console.warn('Page sent without all its data:', error instanceof Error ? error.message : error)
  return undefined
}
