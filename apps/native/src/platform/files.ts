import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
const EXPORT_DIR = 'exports'

/**
 * Saves a file via the native share sheet ("Bewaar in Bestanden", Google Drive, mail, …). The file is written to the
 * app's cache first; the previous export is cleaned up then, since receiving apps may still be reading it after the
 * sheet closes. Resolves to false when the user cancels.
 */
export async function saveFile(blob: Blob, filename: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return download(blob, filename)

  try {
    await Filesystem.rmdir({ path: EXPORT_DIR, directory: Directory.Cache, recursive: true }).catch(() => {})
    const { uri } = await Filesystem.writeFile({
      path: `${EXPORT_DIR}/${filename}`,
      directory: Directory.Cache,
      data: await blob.text(),
      encoding: Encoding.UTF8,
      recursive: true,
    })
    await Share.share({ title: filename, files: [uri] })
    return true
  } catch (e) {
    // Cancelling the share sheet also ends up here. Like the web version, callers don't expect errors.
    if (!/cancel/i.test(String((e as Error)?.message ?? e))) console.error('saveFile', e)
    return false
  }
}

/** Plain browser (`pnpm dev`). */
function download(blob: Blob, filename: string): boolean {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  return true
}
