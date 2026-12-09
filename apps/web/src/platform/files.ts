import { isIOS } from './device'

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Saves a file. On iOS downloads from a home screen app are unreliable, so the share sheet is used
 * ("Bewaar in Bestanden", iCloud, mail, …). Resolves to false when the user cancels.
 */
export async function saveFile(blob: Blob, filename: string): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type })
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
      // Sharing not allowed (e.g. no user activation): fall back to a download.
    }
  }
  download(blob, filename)
  return true
}
