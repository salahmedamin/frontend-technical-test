import type { NextApiRequest, NextApiResponse } from 'next'
import { fetchNicknames, type Nicknames } from '../../../api/nicknames'
import { fetchUsersFromApi, type UserSearchResult } from '../../../api/users'
import { getLoggedUserId } from '../../../utils/getLoggedUserId'
import { fold, matchesWords } from '../../../utils/searchText'
import { reportError } from '../../../utils/reportError'

const MAX_RESULTS = 20
const MAX_QUERY_LENGTH = 100

/** GET /api/users/search?q=zoe looks in the names, and in the user's own nicknames. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<UserSearchResult | { error: string }>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const { q } = req.query
  const search = typeof q === 'string' ? q.trim() : ''
  if (search === '' || search.length > MAX_QUERY_LENGTH) {
    res.status(400).json({ error: 'Invalid search' })
    return
  }

  res.setHeader('Cache-Control', 'no-store')
  try {
    const userId = getLoggedUserId(req.headers.cookie)
    const [users, nicknames] = await Promise.all([
      fetchUsersFromApi(),
      // Searching in the real names only is better than no search at all
      fetchNicknames(userId).catch((): Nicknames => ({})),
    ])
    const hasMatchingNickname = (id: number) => matchesWords(nicknames[id] ?? '', search)
    const matches = users.filter(
      ({ id, nickname }) =>
        id !== userId && (hasMatchingNickname(id) || matchesWords(nickname, search))
    )

    // Best results first: nicknames, then names that start with the search
    const start = fold(search)
    const rank = ({ id, nickname }: (typeof matches)[number]) =>
      hasMatchingNickname(id) ? 0 : fold(nickname).startsWith(start) ? 1 : 2
    matches.sort((a, b) => rank(a) - rank(b))

    res.status(200).json({
      users: matches.slice(0, MAX_RESULTS),
      hasMore: matches.length > MAX_RESULTS,
    })
  } catch (error) {
    reportError(error, '/api/users/search')
    res.status(503).json({ error: 'Unavailable' })
  }
}
