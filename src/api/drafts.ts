import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import type { Conversation } from '../types/conversation'
import { request } from './client'
import { updateCache } from './updateCache'

const SAVE_DELAY_MS = 800

/**
 * Saves what is being written once the user pauses, or leaves. If it fails, the draft
 * stays in this tab: that is not worth an error message in the middle of a sentence.
 */
export function useSaveDraft(conversationId: number, userId: number) {
  const queryClient = useQueryClient()
  const keep = (draft: string) =>
    updateCache<Conversation[]>(queryClient, ['conversations', userId], conversations =>
      conversations.map(item => (item.id === conversationId ? { ...item, draft } : item))
    )

  const { mutate } = useMutation({
    // One at a time, so an old draft can't replace a new one
    scope: { id: `draft-${conversationId}` },
    mutationFn: (body: string) =>
      request(`/drafts/${conversationId}/${userId}`, {
        method: 'PUT',
        body: { body },
        parse: () => undefined,
        // Survives the page being closed
        keepalive: true,
      }),
    onMutate: keep,
    // Again, as the list may have been refreshed with the old one meanwhile
    onSuccess: (_data, body) => keep(body),
  })

  const waitingRef = useRef<{ body: string; timer: ReturnType<typeof setTimeout> }>(undefined)
  const saveNow = useCallback(() => {
    const waiting = waitingRef.current
    if (!waiting) return
    clearTimeout(waiting.timer)
    waitingRef.current = undefined
    mutate(waiting.body)
  }, [mutate])

  useEffect(() => {
    window.addEventListener('pagehide', saveNow)
    return () => {
      window.removeEventListener('pagehide', saveNow)
      saveNow()
    }
  }, [saveNow])

  return useCallback(
    (body: string) => {
      clearTimeout(waitingRef.current?.timer)
      waitingRef.current = { body, timer: setTimeout(saveNow, SAVE_DELAY_MS) }
      // Once sent, it must not come back as a draft
      if (body === '') saveNow()
    },
    [saveNow]
  )
}
