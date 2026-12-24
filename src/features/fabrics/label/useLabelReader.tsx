/** Reading a supplier label: crop, ask permission, ask the AI. */
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { aiImage, askAdvisor, giveLabelConsent, hasLabelConsent } from '@/features/advisor/ai'
import CropStage from './CropStage'
import { findLabelArea, labelAnswerSchema, toSuggestions, type Area, type Suggestions } from './label'

const MESSAGES: Record<string, string> = {
  not_set_up: 'The AI is not set up yet. Type the details from the label.',
  limit: 'Today’s free AI limit is used up. Type the details from the label, or try again tomorrow.',
  busy: 'The AI is busy right now. Try again in a minute, or type the details.',
  signed_out: 'Please sign in again to use the AI.',
  failed: 'The label could not be read. Try a closer, sharper crop, or type the details.',
}

/** Longest side of the picture sent: big enough for small print. */
const SEND_SIDE = 1600
const SEARCH_SIDE = 200

export function copyOf(source: HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number, side: number) {
  const scale = Math.min(1, side / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sw * scale))
  canvas.height = Math.max(1, Math.round(sh * scale))
  canvas.getContext('2d', { willReadFrequently: true })!
    .drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  return canvas
}

interface Read extends Suggestions {
  /** which photo these came from */
  from: string
  /** the cropped picture that was read, to compare with */
  picture: string
}

/**
 * @param photoKey identifies the label photo, so that suggestions from another
 * photo are never shown
 */
export function useLabelReader(photoKey: string, openPhoto: () => Promise<HTMLCanvasElement>) {
  const [cropping, setCropping] = useState<{ image: HTMLCanvasElement; area: Area } | null>(null)
  const [consenting, setConsenting] = useState(false)
  const [busy, setBusy] = useState<'opening' | 'reading' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [read, setRead] = useState<Read | null>(null)

  const close = () => { setCropping(null); setConsenting(false) }

  async function start() {
    setMessage(null)
    setBusy('opening')
    try {
      const image = await openPhoto()
      const small = copyOf(image, 0, 0, image.width, image.height, SEARCH_SIDE)
      const pixels = small.getContext('2d')!.getImageData(0, 0, small.width, small.height)
      setCropping({ image, area: findLabelArea(pixels) })
    } catch {
      setMessage('The label photo could not be opened.')
    } finally {
      setBusy(null)
    }
  }

  async function send({ image, area }: { image: HTMLCanvasElement; area: Area }) {
    close()
    setBusy('reading')
    try {
      const cropped = copyOf(
        image,
        area.left * image.width, area.top * image.height,
        (area.right - area.left) * image.width, (area.bottom - area.top) * image.height,
        SEND_SIDE,
      )
      const picture = aiImage(cropped, cropped.width, cropped.height, SEND_SIDE)
      const reply = await askAdvisor('label', { read: 'supplier label' }, [picture], labelAnswerSchema)
      if (!reply.ok) { setMessage(MESSAGES[reply.code] ?? MESSAGES.failed); return }
      setRead({
        ...toSuggestions(reply.result),
        from: photoKey,
        picture: `data:${picture.mime_type};base64,${picture.data}`,
      })
    } catch {
      setMessage(MESSAGES.failed)
    } finally {
      setBusy(null)
    }
  }

  const dialog = (
    <Dialog open={!!cropping} onOpenChange={open => { if (!open) close() }}>
      <DialogContent className="flex w-[calc(100%-1rem)] flex-col gap-3 p-4 sm:max-w-md">
        {cropping && consenting && (
          <>
            <DialogHeader className="mb-0">
              <DialogTitle>Send this label to an AI service?</DialogTitle>
              <DialogDescription>
                Everything inside your crop is sent to Google’s AI (Gemini), or to Cloudflare’s AI if Google’s is
                busy. That can include your supplier’s name, reference numbers, prices or phone numbers. On the
                free service Google may use it to improve its products, and people there may see it. Cloudflare
                says it does not use it to train AI.
              </DialogDescription>
            </DialogHeader>
            <Button type="button" onClick={() => { giveLabelConsent(); send(cropping) }}>OK, read the label</Button>
            <Button variant="outline" type="button" onClick={() => setConsenting(false)}>Back to the crop</Button>
          </>
        )}
        {cropping && !consenting && (
          <>
            <DialogHeader className="mb-0">
              <DialogTitle>Crop to the label</DialogTitle>
              <DialogDescription>
                Only what is inside the box is sent. Leave out prices and phone numbers.
              </DialogDescription>
            </DialogHeader>
            <CropStage image={cropping.image} area={cropping.area} onChange={area => setCropping({ ...cropping, area })} />
            <Button type="button" onClick={() => (hasLabelConsent() ? send(cropping) : setConsenting(true))}>
              Read this area
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={() => setCropping({ ...cropping, area: { left: 0, top: 0, right: 1, bottom: 1 } })}
            >
              Select the whole photo
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  )

  return { start, busy, message, read: read?.from === photoKey ? read : null, dialog }
}
