import { useEffect, useLayoutEffect, useRef } from 'react'

/** Movement before deciding between a horizontal swipe and a vertical scroll. */
const LOCK_PX = 10
/** Fraction of the width that commits the swipe on release. */
const COMMIT_FRACTION = 0.25
const FLICK_VELOCITY = 0.4 // px per ms
const FLICK_MIN_PX = 30
/** Drag factor when there is nothing to swipe to (e.g. the future). */
const EDGE_RESISTANCE = 0.25
const OUT_MS = 150
const IN_MS = 220
const SNAP_MS = 200

const IGNORE = 'input, textarea, select, [role=dialog]'

/**
 * Chromium (seen in Android WebView 133) can leave stale pixels of descendants with a large box-shadow after their
 * ancestor was transformed. Briefly creating a stacking context forces a clean repaint; it has no visual effect.
 */
function repaint(el: HTMLElement) {
  requestAnimationFrame(() => {
    el.style.isolation = 'isolate'
    requestAnimationFrame(() => requestAnimationFrame(() => (el.style.isolation = '')))
  })
}

/**
 * Horizontal swipe between pages (days, months) where the content follows the finger. Swiping right goes to the
 * previous page, left to the next one. Pass `undefined` when there is nothing in that direction.
 * `page` identifies the current page, so the new content can slide in after a swipe.
 */
export function useSwipe<T extends HTMLElement>({ onPrev, onNext, page }: { onPrev?: () => void; onNext?: () => void; page: string }) {
  const ref = useRef<T>(null)
  const handlers = useRef({ onPrev, onNext })
  handlers.current = { onPrev, onNext }
  /** Direction of the swipe that led to the current page change: 1 = to previous, -1 = to next. */
  const entering = useRef(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    let start: { x: number; y: number } | null = null
    let horizontal = false
    let dx = 0
    let last = { x: 0, t: 0, v: 0 }

    const target = () => (dx > 0 ? handlers.current.onPrev : handlers.current.onNext)
    const offset = () => (target() ? dx : dx * EDGE_RESISTANCE)
    const animate = (from: number, to: number, ms: number, easing: string) => {
      el.style.transform = ''
      return el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: ms, easing, fill: 'forwards' })
    }

    const onStart = (e: TouchEvent) => {
      start = null
      // Fields and sheets inside the swipe area keep their own gestures (a sheet around the area doesn't count).
      const ignored = (e.target as Element).closest(IGNORE)
      if (e.touches.length !== 1 || (ignored && ignored !== el && el.contains(ignored))) return
      const t = e.touches[0]
      start = { x: t.clientX, y: t.clientY }
      horizontal = false
      dx = 0
      last = { x: t.clientX, t: e.timeStamp, v: 0 }
    }

    const onMove = (e: TouchEvent) => {
      if (!start) return
      const t = e.touches[0]
      const mx = t.clientX - start.x
      const my = t.clientY - start.y
      if (!horizontal) {
        if (Math.abs(mx) < LOCK_PX && Math.abs(my) < LOCK_PX) return
        if (Math.abs(mx) <= Math.abs(my) * 1.2) {
          start = null // vertical: let the page scroll
          return
        }
        horizontal = true
      }
      e.preventDefault()
      dx = mx
      const dt = e.timeStamp - last.t
      if (dt > 0) last = { x: t.clientX, t: e.timeStamp, v: (t.clientX - last.x) / dt }
      el.style.transform = `translateX(${offset()}px)`
    }

    const onEnd = () => {
      if (!start) return
      start = null
      if (!horizontal) return
      const go = target()
      const width = el.offsetWidth
      const flick = Math.abs(last.v) > FLICK_VELOCITY && Math.sign(last.v) === Math.sign(dx) && Math.abs(dx) > FLICK_MIN_PX
      if (!go || (Math.abs(dx) < width * COMMIT_FRACTION && !flick)) {
        const snap = animate(offset(), 0, SNAP_MS, 'cubic-bezier(0.2, 0.8, 0.2, 1)')
        // A lingering transform would make the element the containing block of fixed children (sheets).
        snap.onfinish = () => {
          snap.cancel()
          repaint(el)
        }
        return
      }
      const direction = Math.sign(dx)
      if (reducedMotion.matches) {
        el.style.transform = ''
        repaint(el)
        go()
        return
      }
      const out = animate(dx, direction * width, OUT_MS, 'ease-in')
      out.onfinish = () => {
        entering.current = direction
        go()
        // Normally replaced by the slide-in once the new page renders; this is the fallback.
        window.setTimeout(() => {
          if (out.playState === 'idle') return
          out.cancel()
          repaint(el)
        }, 400)
      }
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  // Slide the new page in from the side the finger came from.
  useLayoutEffect(() => {
    const el = ref.current
    const direction = entering.current
    entering.current = 0
    if (!el || !direction) return
    el.getAnimations().forEach((a) => a.cancel())
    const slide = el.animate(
      [
        { transform: `translateX(${-direction * el.offsetWidth * 0.35}px)`, opacity: 0 },
        { transform: 'translateX(0)', opacity: 1 },
      ],
      { duration: IN_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    )
    slide.onfinish = () => repaint(el)
  }, [page])

  return ref
}
