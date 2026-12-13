import { useEffect, useState } from 'react'
import NextApp, { type AppContext, type AppProps } from 'next/app'
import localFont from 'next/font/local'
import Head from 'next/head'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { fetchInitialData } from '../api/fetchInitialData'
import { LiveProvider } from '../api/live'
import { InitialDataContext, type InitialData } from '../api/initialData'
import { createQueryClient } from '../api/queryClient'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { I18nProvider } from '../i18n'
import { getRequestLocale, type Locale } from '../i18n/locale'
import type { PageWithLayout } from '../types/page'
import { getLoggedUserId } from '../utils/getLoggedUserId'
import { reportUncaughtErrors } from '../utils/reportError'
import { readTheme, type Theme } from '../utils/theme'
import { LoggedUserContext } from '../utils/useLoggedUserId'
import '../styles/globals.css'

// The font of leboncoin's design system. Part of the project, so that nothing is asked to Google
const nunitoSans = localFont({ src: '../styles/fonts/NunitoSans.woff2', weight: '200 1000' })

type AppPropsWithLayout = AppProps & {
  Component: PageWithLayout
  userId?: number
  locale?: Locale
  /** Used by _document. */
  theme?: Theme
  initialData?: InitialData
}

export default function App({
  Component,
  pageProps,
  userId,
  locale,
  initialData,
}: AppPropsWithLayout) {
  // One client per app instance, so the server never shares a cache between users
  const [queryClient] = useState(createQueryClient)
  // These are only sent with the first page
  const [loggedUserId] = useState(userId ?? getLoggedUserId())
  // Useful until the browser has loaded the rest
  const [firstData] = useState<InitialData>(initialData ?? { pinnedIds: [] })
  useEffect(reportUncaughtErrors, [])
  const getLayout = Component.getLayout ?? (page => page)

  return (
    <QueryClientProvider client={queryClient}>
      <Head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {/* Used by globals.css. The constant above is the only thing it contains */}
        <style dangerouslySetInnerHTML={{ __html: `:root{--font:${nunitoSans.style.fontFamily}}` }} />
      </Head>
      <I18nProvider initialLocale={locale}>
        <LoggedUserContext.Provider value={loggedUserId}>
          <InitialDataContext.Provider value={firstData}>
            <LiveProvider userId={loggedUserId}>
              <ErrorBoundary>{getLayout(<Component {...pageProps} />)}</ErrorBoundary>
            </LiveProvider>
          </InitialDataContext.Provider>
        </LoggedUserContext.Provider>
      </I18nProvider>
      {/* Development only: left out of production builds */}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  )
}

/**
 * Makes the server render each page on request instead of at build time, so the
 * first HTML is already in the right language and shows the conversations.
 */
App.getInitialProps = async (context: AppContext) => {
  const { req } = context.ctx
  const appProps = await NextApp.getInitialProps(context)
  // Between pages, the browser already has the language and the data
  if (!req) return appProps

  const hasList = (context.Component as PageWithLayout).getLayout !== undefined
  const userId = getLoggedUserId(req.headers.cookie)
  return {
    ...appProps,
    userId,
    locale: getRequestLocale(req.headers),
    theme: readTheme(req.headers.cookie),
    initialData: hasList ? await fetchInitialData(userId) : undefined,
  }
}
