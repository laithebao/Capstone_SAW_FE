import { useEffect, useRef } from 'react'
import { NOTIFICATIONS_CHANGED_EVENT } from '@/services/notificationEvents'

// Poll visible pages without resetting loading state, filters or a user's draft.
export function useBackgroundRefresh(refresh: (signal: AbortSignal) => Promise<unknown>, enabled = true, key?: unknown) {
  const callback = useRef(refresh); callback.current = refresh
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let pending = false
    const update = async () => {
      if (pending || controller.signal.aborted || document.visibilityState === 'hidden') return
      pending = true
      try { await callback.current(controller.signal) } catch { /* Retain the last successful view on transient network errors. */ }
      finally { pending = false }
    }
    const timer = window.setInterval(() => void update(), 5000)
    const mutation = () => void update()
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, mutation)
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, mutation) }
  }, [enabled, key])
}
