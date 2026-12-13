import Head from 'next/head'
import { withMessagingLayout } from '../components/MessagingLayout'
import { PageTitle } from '../components/PageTitle'
import { StatusMessage } from '../components/StatusMessage'
import { useI18n } from '../i18n'
import type { PageWithLayout } from '../types/page'

const HomePage: PageWithLayout = () => {
  const { t } = useI18n()

  return (
    <>
      <PageTitle title={t.messages} />
      <Head>
        <meta name="description" content={t.homeDescription} />
      </Head>
      {/* The list itself is in the layout: this only shows on desktop */}
      <StatusMessage title={t.selectConversation}>{t.selectConversationHint}</StatusMessage>
    </>
  )
}

HomePage.getLayout = withMessagingLayout

export default HomePage
