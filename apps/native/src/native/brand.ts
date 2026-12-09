/**
 * The app's mark (crescent moon above two waves), shared by the animated splash (Splash.tsx) and the generated
 * native icons and launch screens (scripts/generate-assets.mjs). Coordinates are in the 512×512 space of the web
 * app's icon (../../web/public/icon.svg).
 *
 * Plain TypeScript without imports, so Node can run it directly (type stripping) from the asset script.
 */

export const COLORS = {
  /** Icon gradient. */
  roseLight: '#fb7185',
  roseDark: '#be123c',
  /** Splash background, light and dark appearance. */
  splashLight: '#e11d48',
  splashDark: '#4c0519',
  /** App background (index.css), shown behind the web view on Android. */
  bgLight: '#fbf7f5',
  bgDark: '#151217',
}

/** The crescent: circle `outer` minus circle `cut`. */
const outer = { cx: 250, cy: 190, r: 78 }
const cut = { cx: 292, cy: 160, r: 66 }

const round = (n: number) => Math.round(n * 100) / 100

/** Crescent outline as two arcs, since Android vector drawables have no masks. */
export function crescentPath(): string {
  const dx = cut.cx - outer.cx
  const dy = cut.cy - outer.cy
  const d = Math.hypot(dx, dy)
  const a = (outer.r ** 2 - cut.r ** 2 + d ** 2) / (2 * d)
  const h = Math.sqrt(outer.r ** 2 - a ** 2)
  const [ux, uy] = [dx / d, dy / d]
  const [mx, my] = [outer.cx + a * ux, outer.cy + a * uy]
  // Intersections of the two circles; p1 lies clockwise of the cut, p2 counter-clockwise.
  const p1 = [round(mx - h * uy), round(my + h * ux)]
  const p2 = [round(mx + h * uy), round(my - h * ux)]
  // Long way around the outer circle (away from the cut), then back along the cut inside it.
  return `M${p1[0]} ${p1[1]}A${outer.r} ${outer.r} 0 1 1 ${p2[0]} ${p2[1]}A${cut.r} ${cut.r} 0 0 0 ${p1[0]} ${p1[1]}Z`
}

export const WAVE_WIDTH = 26

/** The two waves, each with an alternative shape (crest and trough swapped) for the splash animation. */
export const WAVES = [
  { d: 'M76 334c40-36 80-36 120 0s80 36 120 0 80-36 120 0', flipped: 'M76 334c40 36 80 36 120 0s80-36 120 0 80 36 120 0', opacity: 1 },
  { d: 'M136 404c40-30 80-30 120 0s80 30 120 0', flipped: 'M136 404c40 30 80 30 120 0s80-30 120 0', opacity: 0.6 },
]

/**
 * Square around the mark (moon and waves, including the round line caps) with a little margin. Launch screens and
 * the splash size this square, so they line up exactly.
 */
export const GLYPH_BOX = { x: 56, y: 76, size: 400 }

/** Size of GLYPH_BOX on the launch screens, in points (iOS) or dp (Android). */
export const SPLASH_GLYPH_SIZE = 160

/**
 * iOS shows the launch image aspect-filled, so its size scales with the screen. The image is drawn so that the mark
 * is SPLASH_GLYPH_SIZE points on a 852 pt tall iPhone (6.1", e.g. iPhone 15/16 Pro).
 */
export const IOS_SPLASH_IMAGE = 2732
export const IOS_SPLASH_GLYPH_FRACTION = SPLASH_GLYPH_SIZE / 852
