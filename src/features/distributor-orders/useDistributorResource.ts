import { useEffect, useState } from 'react'
import { getAuthErrorMessage } from '@/services/authService'
import { useBackgroundRefresh } from '@/hooks/useBackgroundRefresh'

export function useDistributorResource<T>(load: (signal: AbortSignal) => Promise<T>, { refreshOnFocus = true, retainData = false, live = refreshOnFocus }: { refreshOnFocus?: boolean; retainData?: boolean; live?: boolean } = {}) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  useBackgroundRefresh(async signal => {
    const result = await load(signal)
    if (!signal.aborted) setData(result)
  }, live && !loading, load)
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      if (!retainData) setData(null)
      setError(null)
      try { const result = await load(controller.signal); if (!controller.signal.aborted) setData(result) }
      catch (cause) { if (!controller.signal.aborted) setError(getAuthErrorMessage(cause, 'Không thể tải dữ liệu. Vui lòng thử lại.')) }
      finally { if (!controller.signal.aborted) setLoading(false) }
    }, 0)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [load, retainData, version])
  useEffect(() => {
    if (!refreshOnFocus) return
    const refresh = () => setVersion(v => v + 1)
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refreshOnFocus])
  return { data, loading, error, reload: () => setVersion(v => v + 1) }
}
