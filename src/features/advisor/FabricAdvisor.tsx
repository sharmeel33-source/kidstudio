/** Fabric advisor: garment ideas, a shirt style and partner fabrics. */
import { useState, type ReactNode } from 'react'
import { z } from 'zod'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SectionTitle } from '@/features/designs/studio/controls'
import { COLLAR_OPTIONS, SLEEVE_OPTIONS } from '@/features/garments/boys-shirt/config'
import type { FabricWithUrl } from '@/types/database'
import { aiImage, aiSheet, askAdvisor, hasAiConsent, withoutMeasurements } from './ai'
import AiConsentDialog from './AiConsentDialog'
import { rememberPattern } from './patternWords'
import { colourNames, type ColourShare } from './colour'
import {
  GARMENT_IDEAS, PAIRING_USES, POCKET_CHOICES, pairingUseSchema, patternSize, ruleStyle, shirtStyleSchema,
  SHORTLIST, shortlist, styleLabel, type PairingUse, type ShirtStyle,
} from './fabric'
import { fabricColoursOf, loadImage } from './pictures'

interface Props {
  fabric: FabricWithUrl
  /** the whole library, to find partners */
  fabrics: FabricWithUrl[]
  /** the buttons under the suggested style */
  styleActions: (style: ShirtStyle) => ReactNode
  /** makes partner fabrics tappable */
  onOpenFabric?: (fabric: FabricWithUrl) => void
}

const pick = z.object({ id: z.string(), reason: z.string() })

const answerSchema = z.object({
  /** how the pattern looks, kept for product descriptions */
  pattern: z.string().nullable().default(null),
  garments: z.array(pick),
  style: shirtStyleSchema.extend({ reason: z.string() }),
  // only the fabrics the AI rated a good match
  partners: z.array(pick.extend({ use: pairingUseSchema })).default([]),
})

interface Shown {
  fromAi: boolean
  garments: { id: string; reason: string }[]
  style: ShirtStyle & { reason: string }
  /** null = the AI has not judged them */
  partners: { id: string; use: PairingUse; reason: string }[] | null
}

/** The most other fabrics whose colours are compared. */
const LIBRARY_LIMIT = 40

const colourFacts = (colours: ColourShare[]) => {
  const names = colourNames(colours.map(c => c.rgb))
  return colours.map((c, i) => ({ name: names[i], percent: Math.round(c.share * 100) }))
}

const choices = (record: Record<string, { label: string }>) =>
  Object.entries(record).map(([id, { label }]) => ({ id, label }))

export default function FabricAdvisor({ fabric, fabrics, styleActions, onOpenFabric }: Props) {
  const [shown, setShown] = useState<Shown | null>(null)
  const [thinking, setThinking] = useState(false)
  const [slow, setSlow] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)

  async function suggest(useAi: boolean) {
    setAsking(false)
    setMessage(null)
    setThinking(true)
    const slowTimer = setTimeout(() => setSlow(true), 4000)
    try {
      if (!fabric.imageUrl) throw new Error('no picture')
      const colours = await fabricColoursOf(fabric.storage_path, fabric.imageUrl)
      const others = await Promise.all(
        fabrics
          .filter(f => f.id !== fabric.id && f.imageUrl)
          .slice(0, LIBRARY_LIMIT)
          // a fabric whose picture will not load is simply left out
          .map(f => fabricColoursOf(f.storage_path, f.imageUrl!)
            .then(found => ({ id: f.id, plain: f.is_plain, colours: found }), () => null)),
      )
      const looks = others.filter(o => o !== null)
      // a steady order, so the same question finds the saved answer
      const candidates = shortlist({ plain: fabric.is_plain, colours }, looks)
        .sort((a, b) => a.localeCompare(b))
        .map(id => ({ fabric: fabrics.find(f => f.id === id)!, colours: looks.find(l => l.id === id)!.colours }))
      setShown({
        fromAi: false,
        garments: [],
        style: ruleStyle(colours, fabric.is_plain),
        partners: null,
      })
      if (!useAi) return

      const picture = await loadImage(fabric.imageUrl)
      const thumbnails = await Promise.all(candidates.map(c => loadImage(c.fabric.imageUrl!)))
      // no names of other fabrics, suppliers, reference numbers or measurements are sent
      const describe = (f: FabricWithUrl, found: ColourShare[]) => ({
        // changes when the fabric picture does
        picture: f.storage_path.split('/').pop()!.split('-')[0],
        plain: f.is_plain,
        pattern_size: patternSize(f),
        colours: colourFacts(found),
        composition: f.composition,
        gsm: f.gsm,
      })
      const facts = {
        fabric: { ...describe(fabric, colours), name: fabric.name, yarn_count: fabric.yarn_count },
        garments: GARMENT_IDEAS.map(({ id, label }) => ({ id, label })),
        sleeves: choices(SLEEVE_OPTIONS),
        collars: choices(COLLAR_OPTIONS),
        pockets: choices(POCKET_CHOICES),
        uses: choices(PAIRING_USES),
        partners: candidates.map((c, i) => ({ id: `p${i + 1}`, ...describe(c.fabric, c.colours) })),
      }
      const reply = await askAdvisor('fabric', facts, [
        aiImage(picture, picture.naturalWidth, picture.naturalHeight),
        ...(thumbnails.length ? [aiSheet(thumbnails)] : []),
      ], answerSchema)
      if (!reply.ok) { setMessage(reply.message); return }

      const { garments, style, partners } = reply.result
      void rememberPattern(fabric, reply.result.pattern)
      setShown({
        fromAi: true,
        garments: garments.map(g => ({ id: g.id, reason: withoutMeasurements(g.reason) })),
        style: { ...style, reason: withoutMeasurements(style.reason) },
        partners: partners.flatMap(p => {
          const candidate = candidates[Number(p.id.slice(1)) - 1]
          return candidate ? [{ id: candidate.fabric.id, use: p.use, reason: withoutMeasurements(p.reason) }] : []
        }),
      })
    } catch {
      setMessage('The fabric picture could not be read. Check your connection and try again.')
    } finally {
      clearTimeout(slowTimer)
      setSlow(false)
      setThinking(false)
    }
  }

  // the shirt always comes first: it is the one that can be made today
  const ideas = shown && GARMENT_IDEAS
    .filter(g => g.available || shown.garments.some(p => p.id === g.id))
    .map(g => ({ ...g, reason: shown.garments.find(p => p.id === g.id)?.reason }))

  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
      <SectionTitle>Fabric advisor</SectionTitle>
      <Button
        type="button"
        disabled={thinking || !fabric.imageUrl}
        onClick={() => (hasAiConsent() ? suggest(true) : setAsking(true))}
      >
        <Sparkles size={16} />
        {thinking ? (slow ? 'Still thinking…' : 'Looking at the fabric…') : shown ? 'Ask again' : 'Get ideas for this fabric'}
      </Button>

      {message && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">{message}</p>}

      {shown && ideas && (
        <>
          <h3 className="font-sans text-sm font-semibold text-text">Looks great as…</h3>
          <ul className="flex flex-col gap-2">
            {ideas.map(idea => (
              <li key={idea.id} className="text-sm text-text">
                <span className="font-medium">{idea.label}</span>
                {!idea.available && (
                  <span className="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-text-muted">
                    Coming soon
                  </span>
                )}
                {idea.reason && <p className="text-xs text-text-muted">{idea.reason}</p>}
              </li>
            ))}
          </ul>
          {!shown.fromAi && !thinking && (
            <p className="text-xs text-text-muted">Ideas for other garments need the AI.</p>
          )}

          <h3 className="font-sans text-sm font-semibold text-text">Suggested shirt style</h3>
          <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
            <p className="text-sm font-medium text-text">{styleLabel(shown.style)}</p>
            {shown.style.reason && <p className="text-sm text-text">{shown.style.reason}</p>}
            {styleActions(shown.style)}
          </div>

          <h3 className="font-sans text-sm font-semibold text-text">Pairs well with</h3>
          {fabrics.length < 2 ? (
            <p className="text-sm text-text-muted">Add more fabrics to your library to see pairings.</p>
          ) : !shown.partners ? (
            <p className="text-sm text-text-muted">
              {thinking ? 'Comparing your fabrics…' : 'Pairing advice needs the AI.'}
            </p>
          ) : shown.partners.length === 0 ? (
            <p className="text-sm text-text-muted">No good match in your library yet.</p>
          ) : (
            <p className="text-xs text-text-muted">
              Ideas only: the app cannot yet show two fabrics together.
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {shown.partners?.map(partner => {
              const other = fabrics.find(f => f.id === partner.id)
              if (!other) return null
              const row = (
                <>
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                    {other.imageUrl && <img src={other.imageUrl} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text">{other.name}</span>
                    <span className="block text-xs font-semibold text-text">{PAIRING_USES[partner.use].label}</span>
                    <span className="block text-xs text-text-muted">{partner.reason}</span>
                  </span>
                </>
              )
              return (
                <li key={partner.id}>
                  {onOpenFabric ? (
                    <button
                      type="button"
                      onClick={() => onOpenFabric(other)}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border p-2 text-left"
                    >
                      {row}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 rounded-xl border border-border p-2">{row}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}

      <p className="text-xs text-text-muted">
        Suggestions only, and they can be wrong. Pictures and some details of this fabric, and of up to
        {' '}{SHORTLIST} others from your library, are sent to Google’s or Cloudflare’s AI.
      </p>

      <AiConsentDialog open={asking} onOpenChange={setAsking} onChoose={suggest} />
    </section>
  )
}
