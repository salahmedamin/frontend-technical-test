import type { NextApiRequest, NextApiResponse } from 'next'
import me from '../../pages/api/me'
import users from '../../pages/api/users'

const call = async (method: string, handler: typeof users | typeof me = users) => {
  const res = { setHeader: jest.fn(), status: jest.fn(), json: jest.fn() }
  res.status.mockReturnValue(res)
  await (handler as typeof users)({ method, headers: {} } as NextApiRequest, res as unknown as NextApiResponse)
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] }
}

describe('/api/users', () => {
  it('never returns the tokens', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify([{ id: 1, nickname: 'Thibaut', token: 'secret' }]),
    })
    expect(await call('GET')).toEqual({ status: 200, body: [{ id: 1, nickname: 'Thibaut' }] })
  })

  it('reports an outage without details', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    global.fetch = jest.fn().mockRejectedValue(new TypeError('ECONNREFUSED 10.0.0.1'))
    expect(await call('GET')).toEqual({ status: 503, body: { error: 'Unavailable' } })
  })

  it('only accepts GET', async () => {
    expect(await call('DELETE')).toMatchObject({ status: 405 })
  })
})

describe('/api/me', () => {
  const reply = (data: unknown) =>
    (global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(data),
    }))

  it('only returns the logged user, without the token', async () => {
    reply([
      { id: 2, nickname: 'Jeremie', token: 'secret' },
      { id: 1, nickname: 'Thibaut', token: 'secret' },
    ])
    expect(await call('GET', me)).toEqual({ status: 200, body: { id: 1, nickname: 'Thibaut' } })
  })

  it('reports an unknown user and an outage, and only accepts GET', async () => {
    reply([])
    expect(await call('GET', me)).toMatchObject({ status: 404 })
    jest.spyOn(console, 'error').mockImplementation(() => {})
    global.fetch = jest.fn().mockRejectedValue(new TypeError('ECONNREFUSED'))
    expect(await call('GET', me)).toMatchObject({ status: 503 })
    expect(await call('POST', me)).toMatchObject({ status: 405 })
  })
})
