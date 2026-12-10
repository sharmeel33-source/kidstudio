/** Button and colour advisor: looks to preview on the shirt, then Apply. */
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { SectionTitle } from '@/features/designs/studio/controls'
import { COLLAR_OPTIONS, SLEEVE_OPTIONS, type ShirtSelection } from '@/features/garments/boys-shirt/config'
import { FINISH_LABELS, FINISHES, pocketSummary, type Trims } from '@/features/garments/boys-shirt/trims'
import { artPath, getLogoArt } from '@/features/logos/logoArt'
import type { FabricWithUrl, LogoWithUrl } from '@/types/database'
import { aiImage, askAdvisor, hasAiConsent, withoutMeasurements } from './ai'
import AiConsentDialog from './AiConsentDialog'
import { colourName, colourNames, fromHex } from './colour'
import { colourChoices, ruleLooks, sameLook, type Look } from './looks'
import { fabricColoursOf, loadImage, logoColours } from './pictures'

interface Props {
  fabric: FabricWithUrl
  /** the design's first logo, if it has one */
  logo: LogoWithUrl | null
  shirt: ShirtSelection
  trims: Trims
  changeLogo: boolean
  onChangeLogo: (change: boolean) => void
  previewing: Look | null
  onPreview: (look: Look | null) => void
  onApply: (look: Look) => void
  /** opened by the shortcut on the Shirt tab: scroll here and ask at once */
  autoStart: boolean
  onStarted: () => void
}

const answerSchema = z.object({
  looks: z.array(z.object({
    button: z.string(), finish: z.enum(FINISHES), thread: z.string(), logo: z.string(), reason: z.string(),
  })),
})

type Shown = Look & { reason: string }

const Colour = ({ label, hex, extra }: { label: string; hex: string; extra?: string }) => (
  <li className="flex items-center gap-2">
    <span className="h-6 w-6 shrink-0 rounded-full border border-border" style={{ backgroundColor: hex }} />
    <span>
      <span className="text-text-muted">{label}:</span> {colourName(fromHex(hex))}{extra && `, ${extra}`}
    </span>
  </li>
)

export default function ColourAdvisor({
  fabric, logo, shirt, trims, changeLogo, onChangeLogo, previewing, onPreview, onApply, autoStart, onStarted,
}: Props) {
  const [shown, setShown] = useState<Shown[] | null>(null)
  const [thinking, setThinking] = useState(false)
  const [slow, setSlow] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const card = useRef<HTMLElement>(null)
  const started = useRef(false)

  const start = () => (hasAiConsent() ? suggest(true) : setAsking(true))

  useEffect(() => {
    if (!autoStart || started.current) return
    started.current = true
    card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    onStarted()
    start()
  })

  async function suggest(useAi: boolean) {
    setAsking(false)
    setMessage(null)
    onPreview(null)
    setThinking(true)
    const slowTimer = setTimeout(() => setSlow(true), 4000)
    try {
      if (!fabric.imageUrl) throw new Error('no picture')
      const colours = await fabricColoursOf(fabric.storage_path, fabric.imageUrl)
      const byRules = ruleLooks(colours)
      setShown(byRules)
      if (!useAi) return

      const picture = await loadImage(fabric.imageUrl)
      // a logo that will not load is simply not shown to the AI
      const art = logo ? await getLogoArt(logo).catch(() => null) : null
      const choices = colourChoices(colours)
      const facts = {
        fabric: {
          picture: fabric.storage_path.split('/').pop(),
          name: fabric.name,
          plain: fabric.is_plain,
          main_colours: colourNames(colours.map(c => c.rgb))
            .map((name, i) => ({ name, percent: Math.round(colours[i].share * 100) })),
        },
        garment: `boys' shirt, ${SLEEVE_OPTIONS[shirt.sleeve].label} sleeves, ${COLLAR_OPTIONS[shirt.collar].label} collar, ${pocketSummary(trims)}`,
        logo: art && logo
          ? { picture: artPath(logo).split('/').pop(), colours: logoColours(art).colours.map(c => colourName(c.rgb)) }
          : null,
        colours: choices.map(c => ({ id: c.id, label: c.fromFabric ? `${c.name} (from the fabric)` : c.name, hex: c.hex })),
        finishes: FINISHES.map(id => ({ id, label: FINISH_LABELS[id] })),
      }
      const reply = await askAdvisor('colours', facts, [
        aiImage(picture, picture.naturalWidth, picture.naturalHeight),
        ...(art ? [aiImage(art.canvas, art.canvas.width, art.canvas.height, 384)] : []),
      ], answerSchema)
      if (!reply.ok) { setMessage(reply.message); return }

      const hexOf = (id: string) => choices.find(c => c.id === id)?.hex
      const picked: Shown[] = reply.result.looks.flatMap(look => {
        const [button, thread, logoHex] = [look.button, look.thread, look.logo].map(hexOf)
        if (!button || !thread || !logoHex) return []
        return [{ button, finish: look.finish, thread, logo: logoHex, reason: withoutMeasurements(look.reason) }]
      }).slice(0, 3)
      // always offer a choice, even if the AI gave only one
      for (const extra of byRules) {
        if (picked.length >= 2) break
        if (!picked.some(p => sameLook(p, extra))) picked.push(extra)
      }
      setShown(picked)
    } catch {
      setMessage('The fabric picture could not be read. Check your connection and try again.')
    } finally {
      clearTimeout(slowTimer)
      setSlow(false)
      setThinking(false)
    }
  }

  return (
    // the margin keeps the heading below the shirt, which stays on screen on phones
    <section ref={card} className="flex scroll-mt-[48dvh] flex-col gap-3 rounded-[14px] border border-border bg-surface p-4 lg:scroll-mt-0">
      <SectionTitle>Button and colour advisor</SectionTitle>
      <Button type="button" disabled={thinking || !fabric.imageUrl} onClick={start}>
        <Sparkles size={16} />
        {thinking ? (slow ? 'Still thinking…' : 'Matching colours…') : shown ? 'Suggest again' : 'Suggest colour looks'}
      </Button>

      {message && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">{message}</p>}

      {shown && logo && (
        <label className="flex min-h-[44px] items-center gap-3 text-sm text-text">
          <input
            type="checkbox"
            className="h-5 w-5 accent-accent"
            checked={changeLogo}
            onChange={e => onChangeLogo(e.target.checked)}
          />
          Also change logo colour (its main colour only)
        </label>
      )}

      {shown?.map((look, i) => {
        const on = sameLook(previewing, look)
        return (
          <article
            key={i}
            className={cn('flex flex-col gap-2 rounded-xl border p-3', on ? 'border-accent bg-accent-soft' : 'border-border')}
          >
            <h3 className="font-sans text-sm font-semibold text-text">Look {i + 1}</h3>
            {look.reason && <p className="text-sm text-text">{look.reason}</p>}
            <ul className="flex flex-col gap-1.5 text-sm text-text">
              <Colour label="Buttons" hex={look.button} extra={FINISH_LABELS[look.finish].toLowerCase()} />
              <Colour label="Thread" hex={look.thread} />
              <Colour
                label="Logo"
                hex={look.logo}
                extra={!logo ? 'if you add one' : changeLogo ? undefined : 'not changed unless ticked'}
              />
            </ul>
            <div className="flex gap-2">
              <Button variant="outline" type="button" onClick={() => onPreview(on ? null : look)}>
                {on ? 'Stop preview' : 'Preview'}
              </Button>
              <Button type="button" className="flex-1" onClick={() => onApply(look)}>Apply</Button>
            </div>
          </article>
        )
      })}

      <p className="text-xs text-text-muted">
        Suggestions only, and they can be wrong. Your fabric{logo ? ' and logo pictures are' : ' picture is'} sent
        to Google’s or Cloudflare’s AI. These are screen colours, not button, thread or ink codes: match them
        against real samples.
      </p>

      <AiConsentDialog open={asking} onOpenChange={setAsking} onChoose={suggest} />
    </section>
  )
}
