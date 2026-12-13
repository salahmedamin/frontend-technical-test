import Head from 'next/head'
import Link from 'next/link'
import { StatusMessage } from '../components/StatusMessage'
import { useI18n } from '../i18n'

export default function NotFoundPage() {
  const { t } = useI18n()

  return (
    <main>
      <Head>
        <title>{`${t.pageNotFound} - leboncoin`}</title>
      </Head>
      <StatusMessage title={t.pageNotFound} titleAs="h1">
        <Link href="/" style={{ textDecoration: 'underline' }}>
          {t.backToHome}
        </Link>
      </StatusMessage>
    </main>
  )
}
