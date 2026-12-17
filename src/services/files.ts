/**
 * Getting a file off the phone and back on. Nothing here uses the network.
 * On a phone the share sheet is used (AirDrop, Messages, Files, e-mail); where it is missing
 * (most computers) the file is downloaded instead.
 */

export type SendResult = 'shared' | 'downloaded' | 'cancelled'

export async function sendJsonFile(filename: string, text: string): Promise<SendResult> {
  const file = new File([text], filename, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean }
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename })
      return 'shared'
    } catch (error) {
      // Closing the share sheet is not a failure; anything else falls back to a download.
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}

export const todayStamp = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
