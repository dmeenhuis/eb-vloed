import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { cx, useTranslation } from '@eb-en-vloed/app'
import { whenIdle } from './storage'

/** While the app is open (browsers only check by themselves on a fresh page load). */
const CHECK_INTERVAL_MS = 15 * 60_000
/** Returning to the app checks too, but not more often than this. */
const MIN_CHECK_GAP_MS = 30_000

/**
 * Registers the service worker and offers a reload when a new version has been downloaded.
 * The new version only takes over after confirmation, so it never reloads in the middle of typing.
 */
export function UpdatePrompt() {
  const lastCheck = useRef(Date.now())
  const [hidden, setHidden] = useState(false)
  const [updating, setUpdating] = useState(false)
  const { t } = useTranslation('web')

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (document.visibilityState !== 'visible' || !navigator.onLine || registration.installing) return
        if (Date.now() - lastCheck.current < MIN_CHECK_GAP_MS) return
        lastCheck.current = Date.now()
        registration.update().catch(() => {})
      }
      window.setInterval(check, CHECK_INTERVAL_MS)
      document.addEventListener('visibilitychange', check)
      window.addEventListener('online', check)
    },
  })

  // "Later" hides the bar until the app is opened again.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && setHidden(false)
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  async function reload() {
    setUpdating(true)
    // Make sure fields that save on blur (notes, weight) are written before the page reloads.
    ;(document.activeElement as HTMLElement | null)?.blur()
    await whenIdle()
    await updateServiceWorker(true)
  }

  if (!needRefresh || hidden) return null
  return (
    <div
      role="status"
      className="animate-slide-up fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[45] mx-auto flex max-w-md justify-center px-4"
    >
      <div className="w-full rounded-3xl bg-ink p-4 text-bg shadow-xl">
        <div className="flex items-start gap-3">
          <Sparkles size={20} className="mt-0.5 shrink-0 text-rose-400" />
          <div className="min-w-0 flex-1 text-sm leading-snug">
            <p className="font-semibold">{t('update.title')}</p>
            <p className="text-xs opacity-75">{t('update.body')}</p>
          </div>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => setHidden(true)} className="rounded-2xl px-4 py-2 text-sm font-semibold opacity-75">
            {t('update.later')}
          </button>
          <button
            type="button"
            onClick={() => void reload()}
            disabled={updating}
            className={cx('rounded-2xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white', updating && 'opacity-60')}
          >
            {updating ? t('update.busy') : t('update.reload')}
          </button>
        </div>
      </div>
    </div>
  )
}
