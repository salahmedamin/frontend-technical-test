import type { NextApiRequest, NextApiResponse } from 'next'
import { fetchUsersFromApi } from '../../api/users'
import type { PublicUser } from '../../types/user'
import { getLoggedUserId } from '../../utils/getLoggedUserId'
import { reportError } from '../../utils/reportError'

/** The logged user, without their token. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<PublicUser | { error: string }>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  res.setHeader('Cache-Control', 'no-store')
  try {
    const userId = getLoggedUserId(req.headers.cookie)
    const users = await fetchUsersFromApi()
    const user = users.find(({ id }) => id === userId)
    if (user) res.status(200).json(user)
    else res.status(404).json({ error: 'Unknown user' })
  } catch (error) {
    reportError(error, '/api/me')
    res.status(503).json({ error: 'Unavailable' })
  }
}
