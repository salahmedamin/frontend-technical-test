import type { NextApiRequest, NextApiResponse } from 'next'
import { fetchUsersFromApi } from '../../api/users'
import type { PublicUser } from '../../types/user'
import { reportError } from '../../utils/reportError'

/** The API returns every user's token: this route keeps them out of the browser. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<PublicUser[] | { error: string }>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  res.setHeader('Cache-Control', 'no-store')
  try {
    const users = await fetchUsersFromApi()
    res.status(200).json(users)
  } catch (error) {
    reportError(error, '/api/users')
    res.status(503).json({ error: 'Unavailable' })
  }
}
