import { withMessagingLayout } from '../../components/MessagingLayout'
import { PageTitle } from '../../components/PageTitle'
import { PaneHeader } from '../../components/PaneHeader'
import { RecipientPicker } from '../../components/RecipientPicker'
import { useI18n } from '../../i18n'
import type { PageWithLayout } from '../../types/page'
import { useLoggedUserId } from '../../utils/useLoggedUserId'

const NewConversationPage: PageWithLayout = () => {
  const { t } = useI18n()
  const userId = useLoggedUserId()

  return (
    <>
      <PageTitle title={t.newConversation} />
      <PaneHeader title={t.newConversation} />
      <RecipientPicker userId={userId} />
    </>
  )
}

NewConversationPage.getLayout = withMessagingLayout

export default NewConversationPage
