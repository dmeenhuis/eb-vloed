import { useEffect, useRef, useState } from 'react'
import { SplashScreen } from '@capacitor/splash-screen'
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { i18n, initialLanguage } from '@eb-en-vloed/app'
import '../platform/i18n'
import { firstLoad } from '../platform/storage'
import { crescentPath, GLYPH_BOX, WAVE_WIDTH, WAVES } from './brand'

/** Android only (MainActivity.java): the window around the web view switches from the splash color to the app's. */
const AppWindow = registerPlugin<{ useAppBackground(): Promise<void> }>('AppWindow')

/** Long enough to see the tide come in, short enough not to be in the way. */
const MIN_VISIBLE_MS = 1300
const EXIT_MS = 450

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

/**
 * Animated continuation of the native launch screen. Its first frame looks exactly like the launch screen (same
 * color, the mark at the same size and place), so hiding the native one is invisible. Then the tide ("vloed") rises,
 * the waves in the mark rock and the name appears, until the diary has loaded and the splash fades into the app.
 */
export function Splash() {
  const [phase, setPhase] = useState<'cover' | 'play' | 'exit' | 'done'>('cover')
  const started = useRef(false)
  const waves = useRef<SVGAnimateElement[]>([])

  useEffect(() => {
    if (phase === 'play') waves.current.forEach((wave, i) => wave.beginElementAt(0.1 + i * 0.3))
  }, [phase])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      await nextPaint()
      await SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {})
      setPhase('play')
      await Promise.all([Promise.race([firstLoad, wait(5000)]), wait(reducedMotion() ? 400 : MIN_VISIBLE_MS)])
      await nextPaint()
      setPhase('exit')
      await SystemBars.setStyle({ style: SystemBarsStyle.Default }).catch(() => {})
      if (Capacitor.getPlatform() === 'android') await AppWindow.useAppBackground().catch(() => {})
      await wait(EXIT_MS)
      setPhase('done')
    })()
  }, [])

  if (phase === 'done') return null
  const animate = !reducedMotion()
  return (
    <div className={`splash splash-${phase}`} aria-hidden>
      <div className="splash-sea">
        {[0, 1, 2].map((i) => (
          <svg key={i} className={`splash-wave splash-wave-${i}`} viewBox="0 0 1440 120" preserveAspectRatio="none">
            <path d="M0 60C120 20 240 20 360 60S600 100 720 60 960 20 1080 60 1320 100 1440 60V120H0Z" />
          </svg>
        ))}
      </div>
      <div className="splash-mark">
        <div className="splash-glow" />
        <svg viewBox={`${GLYPH_BOX.x} ${GLYPH_BOX.y} ${GLYPH_BOX.size} ${GLYPH_BOX.size}`}>
          <path className="splash-moon" d={crescentPath()} fill="#fff" />
          <g fill="none" stroke="#fff" strokeWidth={WAVE_WIDTH} strokeLinecap="round">
            {WAVES.map((w, i) => (
              <path key={i} d={w.d} strokeOpacity={w.opacity}>
                {animate && (
                  <animate
                    ref={(el: SVGElement | null) => {
                      if (el) waves.current[i] = el as SVGAnimateElement
                    }}
                    attributeName="d"
                    values={`${w.d};${w.flipped};${w.d}`}
                    dur="3.2s"
                    begin="indefinite"
                    repeatCount="indefinite"
                    calcMode="spline"
                    keySplines=".45 0 .55 1;.45 0 .55 1"
                  />
                )}
              </path>
            ))}
          </g>
        </svg>
      </div>
      <div className="splash-title">
        <p>Eb &amp; Vloed</p>
        <p>{i18n.getFixedT(initialLanguage(), 'native')('splash.tagline')}</p>
      </div>
    </div>
  )
}
