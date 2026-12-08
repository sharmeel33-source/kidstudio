/** Logo advisor: checked options to preview on the shirt, then Apply. */
import { useState } from 'react'
import { z } from 'zod'
import { Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { abovePocket, startingPlace, type ShirtFrames } from '@/features/garments/boys-shirt/placement'
import { pocketSummary, type Trims } from '@/features/garments/boys-shirt/trims'
import { COLLAR_OPTIONS, SLEEVE_OPTIONS, type ShirtSelection } from '@/features/garments/boys-shirt/config'
import { fit, placeFromStandard } from '@/features/designs/placement/measure'
import { METHOD_LABELS, type Placement } from '@/features/designs/placement/schema'
import { Pill, SectionTitle } from '@/features/designs/studio/controls'
import { hasFineDetail } from '@/features/logos/effects/analyse'
import { getEffectMaps } from '@/features/logos/effects/maps'
import { artPath, type LogoArt } from '@/features/logos/logoArt'
import { sizeLabels } from '@/features/logos/standards/schema'
import { useStandards } from '@/features/logos/standards/useStandards'
import type { FabricWithUrl, LogoWithUrl } from '@/types/database'
import { aiImage, askAdvisor, giveAiConsent, hasAiConsent, withoutMeasurements } from './ai'
import { colourName, fromHex } from './colour'
import { buildOptions, optionTitle, type LogoOption, type OptionChanges } from './options'
import { logoColours, useFabricColours } from './pictures'

interface Props {
  placement: Placement
  logo: LogoWithUrl
  /** the logo in its own colours */
  art: LogoArt
  fabric: FabricWithUrl | null
  shirt: ShirtSelection
  trims: Trims
  frames: ShirtFrames
  previewId: string | null
  onPreview: (option: { id: string; changes: OptionChanges } | null) => void
  onApply: (changes: OptionChanges) => void
}

const answerSchema = z.object({
  picks: z.array(z.object({ id: z.string(), reason: z.string() })),
})

interface Shown { option: LogoOption; reason: string | null }

async function loadImage(url: string) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = url
  await image.decode()
  return image
}

export default function LogoAdvisor({
  placement, logo, art, fabric, shirt, trims, frames, previewId, onPreview, onApply,
}: Props) {
  const { standards, loading, error } = useStandards()
  const [chosenSize, setChosenSize] = useState<string | null>(null)
  const [shown, setShown] = useState<Shown[] | null>(null)
  const [thinking, setThinking] = useState(false)
  const [slow, setSlow] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const fabricColours = useFabricColours(fabric?.storage_path ?? null, fabric?.imageUrl ?? null)

  const sizes = sizeLabels(standards)
  const size = chosenSize && sizes.includes(chosenSize) ? chosenSize : sizes[0] ?? null
  const ready = !loading && !error && !!fabric && Array.isArray(fabricColours)

  function options(): LogoOption[] {
    if (!Array.isArray(fabricColours)) return []
    const { colours, shaded } = logoColours(art)
    return buildOptions({
      current: placement,
      aspect: art.aspect,
      reach: art.reach,
      logo: colours,
      shaded,
      fineDetail: width => {
        const maps = getEffectMaps(art, placement.colour_count)
        return hasFineDetail(maps.labels, maps.width, width / maps.artPx[0])
      },
      fabric: fabricColours,
      standards,
      size,
      geometry: {
        start: position => startingPlace(position, frames),
        fit: (area, box) => fit(frames[area], box),
        above: position => abovePocket(position, frames),
        fromStandard: (position, standard, box) =>
          placeFromStandard(frames[startingPlace(position, frames).area], position, standard, box),
      },
    })
  }

  async function suggest(useAi: boolean) {
    setAsking(false)
    onPreview(null)
    const all = options()
    const byRules = all.slice(0, 3).map(option => ({ option, reason: null }))
    setShown(byRules)
    setMessage(null)
    if (!useAi || !all.length || !fabric?.imageUrl || !Array.isArray(fabricColours)) return

    setThinking(true)
    const slowTimer = setTimeout(() => setSlow(true), 4000)
    try {
      const picture = await loadImage(fabric.imageUrl)
      const { colours, shaded } = logoColours(art)
      // no sizes or distances are sent, so there is nothing to repeat or alter
      const facts = {
        logo_file: artPath(logo),
        fabric_file: fabric.storage_path,
        garment: `boys' shirt, ${SLEEVE_OPTIONS[shirt.sleeve].label} sleeves, ${COLLAR_OPTIONS[shirt.collar].label} collar, ${pocketSummary(trims)}`,
        fabric: {
          name: fabric.name,
          plain: fabric.is_plain,
          colours: fabricColours.map(c => ({ name: colourName(c.rgb), percent: Math.round(c.share * 100) })),
        },
        logo: { name: logo.name, colours: colours.map(c => colourName(c.rgb)), has_shading: shaded },
        // a steady order, so the same question finds the saved answer
        options: [...all].sort((a, b) => a.id.localeCompare(b.id)).map(o => ({
          id: o.id,
          position: optionTitle(o),
          method: METHOD_LABELS[o.method],
          colours: o.colours.map(hex => colourName(fromHex(hex))),
          colour_change: o.colourNote,
          concerns: o.concerns,
          from_business_standard: !!o.standard,
        })),
      }
      const reply = await askAdvisor('logo', facts, [
        aiImage(art.canvas, art.canvas.width, art.canvas.height, 384),
        aiImage(picture, picture.naturalWidth, picture.naturalHeight),
      ], answerSchema)

      if (!reply.ok) { setMessage(reply.message); return }
      const picked = reply.result.picks.flatMap(pick => {
        const option = all.find(o => o.id === pick.id)
        return option ? [{ option, reason: withoutMeasurements(pick.reason) || null }] : []
      }).slice(0, 3)
      // always offer a choice, even if the AI picked only one
      for (const extra of byRules) {
        if (picked.length >= 2) break
        if (!picked.some(p => p.option.id === extra.option.id)) picked.push(extra)
      }
      setShown(picked)
    } catch {
      setMessage('The AI could not be asked. These suggestions come from the built-in checks.')
    } finally {
      clearTimeout(slowTimer)
      setSlow(false)
      setThinking(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
      <SectionTitle>Logo advisor</SectionTitle>

      {sizes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-text-muted">For size</span>
          {sizes.map(label => (
            <Pill
              key={label}
              active={label === size}
              onClick={() => { setChosenSize(label); setShown(null); onPreview(null) }}
            >
              {label}
            </Pill>
          ))}
        </div>
      )}
      {!loading && !error && sizes.length === 0 && (
        <p className="text-sm text-text-muted">No placement standards set, so your logo keeps its current size.</p>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {!fabric && <p className="text-sm text-text-muted">Choose a fabric first.</p>}
      {fabricColours === 'error' && fabric && (
        <p className="text-sm text-text-muted">The fabric picture could not be read.</p>
      )}

      <Button
        type="button"
        disabled={!ready || thinking}
        onClick={() => (hasAiConsent() ? suggest(true) : setAsking(true))}
      >
        <Sparkles size={16} /> {thinking ? (slow ? 'Still thinking…' : 'Asking the AI…') : shown ? 'Suggest again' : 'Suggest options'}
      </Button>

      {message && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">{message}</p>}
      {shown?.length === 0 && (
        <p className="text-sm text-text-muted">No option fits at this logo size. Make the logo smaller and try again.</p>
      )}

      {shown?.map(({ option, reason }) => (
        <article
          key={option.id}
          className={cn(
            'flex flex-col gap-2 rounded-xl border p-3',
            previewId === option.id ? 'border-accent bg-accent-soft' : 'border-border',
          )}
        >
          <h3 className="font-sans text-sm font-semibold text-text">{optionTitle(option)}</h3>
          <p className="text-sm text-text">
            {reason ?? (option.concerns.length ? 'Check the notes below.' : 'Passes the built-in checks.')}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
            {option.colours.map(hex => (
              <span key={hex} className="flex items-center gap-1">
                <span className="h-4 w-4 rounded-full border border-border" style={{ backgroundColor: hex }} />
                {colourName(fromHex(hex))}
              </span>
            ))}
          </div>
          <ul className="text-xs text-text-muted">
            {option.colourNote && <li>{option.colourNote}</li>}
            <li>{option.sizeNote}</li>
            <li>{option.placeNote}</li>
            {option.concerns.map(concern => <li key={concern} className="text-text">⚠ {concern}</li>)}
          </ul>
          <div className="flex gap-2">
            <Button
              variant="outline"
              type="button"
              onClick={() => onPreview(previewId === option.id ? null : { id: option.id, changes: option.changes })}
            >
              {previewId === option.id ? 'Stop preview' : 'Preview'}
            </Button>
            <Button
              type="button"
              className="flex-1"
              onClick={() => { onApply(option.changes); toast.success('Applied. Remember to save the design.') }}
            >
              Apply
            </Button>
          </div>
        </article>
      ))}

      <p className="text-xs text-text-muted">
        AI suggestions can be wrong. Your logo and fabric pictures are sent to Google’s or Cloudflare’s AI to
        make them.
        Thread and ink colours are screen colours, not codes.
      </p>

      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Send pictures to an AI service?</DialogTitle>
            <DialogDescription>
              To make suggestions, your logo and fabric pictures and some design details are sent to Google’s AI
              (Gemini), or to Cloudflare’s AI if Google’s is busy. On the free service Google may use them to
              improve its products, and people there may see them. Cloudflare says it does not use them to train
              AI. AI suggestions can be wrong.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button type="button" onClick={() => { giveAiConsent(); suggest(true) }}>OK, use the AI</Button>
            <Button variant="outline" type="button" onClick={() => suggest(false)}>No, built-in checks only</Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
