/**
 * Saving a picture so it really lands on the person's device.
 * On an iPhone or iPad a "download" link does not save to Photos: the browser shows nothing or only opens the picture.
 * There the phone's share list is used instead (it has "Save Image"), and the app says so honestly.
 */

/** iPhone, iPad and iPod (including iPads that call themselves Macs). */
export function isAppleTouch(userAgent: string, touchPoints: number): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1)
}

export type SaveResult = 'saved' | 'share-list' | 'cancelled' | 'failed'

/** Saves a picture file; the result says what really happened, so the message to the person can be true. */
export async function saveImageFile(file: File): Promise<SaveResult> {
  try {
    if (isAppleTouch(navigator.userAgent, navigator.maxTouchPoints ?? 0) && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] })
      return 'share-list'
    }
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return 'saved'
  } catch (error) {
    return (error as Error).name === 'AbortError' ? 'cancelled' : 'failed'
  }
}

/** A picture held as text (a data address) as a file. */
export async function fileFromDataUrl(dataUrl: string, name: string): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob()
  return new File([blob], name, { type: blob.type || 'image/jpeg' })
}

/** The words to show after saving, true for what happened. */
export const SAVE_MESSAGES: Record<SaveResult, string> = {
  saved: 'Picture saved.',
  'share-list': 'In the list, tap “Save Image” to put it in your Photos.',
  cancelled: 'Not saved.',
  failed: 'Could not save the picture. Press and hold it, then choose Save to Photos.',
}
