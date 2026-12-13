/** Replaces next/router in tests: set `pathname` or `query` as needed. */
export const mockRouter = {
  pathname: '/',
  asPath: '/',
  query: {} as Record<string, string>,
  isReady: true,
  push: jest.fn(),
}

export const goTo = (pathname: string, id?: string) =>
  Object.assign(mockRouter, {
    pathname,
    asPath: id ? pathname.replace('[id]', id) : pathname,
    query: id ? { id } : {},
  })
