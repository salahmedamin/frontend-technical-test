import type { NextApiRequest, NextApiResponse } from 'next'
import handler from '../../pages/api/users/search'

const users = [
  { id: 1, nickname: 'Thibaut', token: 'secret' },
  { id: 2, nickname: 'Jean-Zoé', token: 'secret' },
  { id: 3, nickname: 'Zoé Martin', token: 'secret' },
  { id: 4, nickname: 'Elodie', token: 'secret' },
]
const reply = (data: unknown, nicknames: unknown = []) =>
  (global.fetch = jest.fn(async (url: string) => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(url.includes('/nicknames/') ? nicknames : data),
  })) as unknown as typeof fetch)

const call = async (query: NextApiRequest['query'], method = 'GET', headers = {}) => {
  const res = { setHeader: jest.fn(), status: jest.fn(), json: jest.fn() }
  res.status.mockReturnValue(res)
  await handler({ method, query, headers } as NextApiRequest, res as unknown as NextApiResponse)
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] }
}

describe('/api/users/search', () => {
  it('ignores case and accents, best matches first, without tokens', async () => {
    reply(users)
    expect(await call({ q: 'zoe' })).toEqual({
      status: 200,
      body: {
        users: [
          { id: 3, nickname: 'Zoé Martin' },
          { id: 2, nickname: 'Jean-Zoé' },
        ],
        hasMore: false,
      },
    })
  })

  it('accepts words in any order', async () => {
    reply(users)
    expect((await call({ q: 'martin zoe' })).body.users).toEqual([{ id: 3, nickname: 'Zoé Martin' }])
  })

  it('puts people found by their nickname first', async () => {
    reply(users, [{ contactId: 4, nickname: 'Zoé bis' }])
    const { body } = await call({ q: 'zoe' })
    expect(body.users.map(({ id }: { id: number }) => id)).toEqual([4, 3, 2])
  })

  it('still searches in the real names when the nicknames are unavailable', async () => {
    reply(users, 'broken')
    expect((await call({ q: 'elodie' })).body.users).toEqual([{ id: 4, nickname: 'Elodie' }])
  })

  it('never returns the logged user', async () => {
    reply(users)
    expect((await call({ q: 'thibaut' })).body.users).toEqual([])
    // Nor when they use another account
    expect((await call({ q: 'elodie' }, 'GET', { cookie: 'user=4' })).body.users).toEqual([])
    expect((await call({ q: 'thibaut' }, 'GET', { cookie: 'user=4' })).body.users).toHaveLength(1)
  })

  it('limits the number of results', async () => {
    reply(Array.from({ length: 50 }, (_, i) => ({ id: i + 10, nickname: `Zoé ${i}` })))
    const { body } = await call({ q: 'zoe' })
    expect(body.users).toHaveLength(20)
    expect(body.hasMore).toBe(true)
  })

  it.each([
    ['nothing', {}],
    ['blank', { q: '  ' }],
    ['too long', { q: 'a'.repeat(101) }],
    ['repeated', { q: ['a', 'b'] }],
  ])('refuses an invalid search: %s', async (_name, query) => {
    const fetchMock = reply(users)
    expect((await call(query)).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports an outage, and only accepts GET', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    global.fetch = jest.fn().mockRejectedValue(new TypeError('ECONNREFUSED'))
    expect(await call({ q: 'zoe' })).toEqual({ status: 503, body: { error: 'Unavailable' } })
    expect((await call({ q: 'zoe' }, 'POST')).status).toBe(405)
  })
})
