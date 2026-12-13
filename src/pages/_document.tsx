import { Head, Html, Main, NextScript, type DocumentProps } from 'next/document'
import { DEFAULT_LOCALE } from '../i18n/locale'

export default function Document({ __NEXT_DATA__ }: DocumentProps) {
  return (
    // Both come from getInitialProps in _app
    <Html
      lang={__NEXT_DATA__.props.locale ?? DEFAULT_LOCALE}
      data-theme={__NEXT_DATA__.props.theme}
    >
      <Head />
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
