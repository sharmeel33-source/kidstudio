/** A short, editable product description for an online store or Instagram. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'
import type { Trims } from '@/features/garments/boys-shirt/trims'
import type { Placement } from '@/features/designs/placement/schema'
import { Pill, SectionTitle } from '@/features/designs/studio/controls'
import { useProfile } from '@/features/settings/profile'
import type { FabricWithUrl } from '@/types/database'
import { askAdvisor, hasAiConsent } from './ai'
import AiConsentDialog from './AiConsentDialog'
import PatternWordsField from './PatternWordsField'
import { colourName, colourNames, fromHex } from './colour'
import {
  builtInDescription, builtInHashtags, checkedAnswer, descriptionAnswerSchema, descriptionFacts,
  MAX_DESCRIPTION, TONE_LABELS, TONES, withHashtags, type Tone,
} from './description'
import { patternWords, savedPattern } from './patternWords'
import { fabricColoursOf } from './pictures'

interface Props {
  shirt: ShirtSelection
  trims: Trims
  fabric: FabricWithUrl | null
  placements: Placement[]
  description: string
  tone: Tone | null
  onChange: (description: string, tone: Tone | null) => void
}

interface Suggestion {
  texts: Record<Tone, string>
  hashtags: string[]
  fromAi: boolean
}

export default function DescriptionTab({ shirt, trims, fabric, placements, description, tone, onChange }: Props) {
  const { brandName, loading: profileLoading } = useProfile()
  const [shownTone, setShownTone] = useState<Tone>(tone ?? 'simple')
  const [hashtagsOn, setHashtagsOn] = useState(true)
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const [thinking, setThinking] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)

  /** fresh: skip the saved answer ("Write again") */
  async function write(useAi: boolean, fresh = false) {
    setAsking(false)
    setMessage(null)
    setThinking(true)
    try {
      const colours = fabric?.imageUrl
        ? await fabricColoursOf(fabric.storage_path, fabric.imageUrl).catch(() => [])
        : []
      const pattern = fabric
        ? useAi ? await patternWords(fabric).catch(() => null) : savedPattern(fabric)
        : null
      const facts = descriptionFacts({
        brand: brandName,
        shirt,
        trims,
        fabric,
        pattern,
        colours: colourNames(colours.map(c => c.rgb)),
        buttonColour: trims.buttonColour && colourName(fromHex(trims.buttonColour)),
        placements,
      })
      const builtIn = { texts: builtInDescription(facts), hashtags: builtInHashtags(facts), fromAi: false }
      if (!useAi) { setSuggestion(builtIn); return }

      const reply = await askAdvisor('description', facts, [], descriptionAnswerSchema, { fresh })
      if (!reply.ok) {
        setSuggestion(builtIn)
        setMessage(reply.message.replace('suggestions come from the built-in checks', 'words are the built-in description'))
        return
      }
      const checked = checkedAnswer(reply.result, facts)
      setSuggestion({ texts: { simple: checked.simple, premium: checked.premium }, hashtags: checked.hashtags, fromAi: true })
      if (checked.fallback.length) {
        setMessage('Part of the AI’s answer made unsupported claims, read like a list, or left out your brand, so the built-in description is shown for that tone.')
      }
    } finally {
      setThinking(false)
    }
  }

  const proposed = suggestion && withHashtags(suggestion.texts[shownTone], suggestion.hashtags, hashtagsOn)

  async function copy() {
    try {
      await navigator.clipboard.writeText(description)
      toast.success('Copied.')
    } catch {
      toast.error('Could not copy. Select the text and copy it instead.')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionTitle>Product description</SectionTitle>

      <p className="text-sm text-text-muted">
        {profileLoading ? 'Loading your brand…' : brandName
          ? <>Brand: <span className="font-medium text-text">{brandName}</span>. </>
          : 'No brand name set, so the brand is left out. '}
        <Link to="/settings" className="text-accent underline">{brandName ? 'Change' : 'Add one'}</Link>
      </p>

      {fabric && <PatternWordsField key={fabric.id} fabric={fabric} />}

      <div className="flex flex-wrap items-center gap-2">
        {TONES.map(t => (
          <Pill key={t} active={t === shownTone} onClick={() => setShownTone(t)}>{TONE_LABELS[t]}</Pill>
        ))}
        <label className="ml-auto flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-text">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--color-accent)]"
            checked={hashtagsOn}
            onChange={e => setHashtagsOn(e.target.checked)}
          />
          Hashtags
        </label>
      </div>

      <Button
        type="button"
        disabled={thinking || profileLoading}
        onClick={() => (hasAiConsent() ? write(true, !!suggestion?.fromAi) : setAsking(true))}
      >
        <Sparkles size={16} />
        {thinking ? 'Writing…' : suggestion ? 'Write again' : 'Write a description'}
      </Button>

      {message && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">{message}</p>}

      {thinking && !suggestion && <div className="h-28 animate-pulse rounded-xl bg-surface-muted" />}

      {suggestion && proposed && (
        <div className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-text-muted">
            Suggestion · {TONE_LABELS[shownTone]}{suggestion.fromAi ? '' : ' · built-in'}
          </p>
          <p className="whitespace-pre-wrap text-sm text-text">{proposed}</p>
          <Button
            variant="outline"
            type="button"
            onClick={() => {
              onChange(proposed.slice(0, MAX_DESCRIPTION), shownTone)
              toast.success('Added below. Remember to save the design.')
            }}
          >
            {description.trim() ? 'Replace my text' : 'Use this'}
          </Button>
        </div>
      )}

      <label className="flex flex-col gap-1.5 text-sm font-medium text-text">
        Your description
        <textarea
          className="min-h-40 w-full rounded-xl border border-border bg-surface p-3 text-base text-text"
          value={description}
          maxLength={MAX_DESCRIPTION}
          placeholder="Write your own, or use a suggestion above."
          onChange={e => onChange(e.target.value, tone)}
        />
      </label>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-text-muted">{description.length} / {MAX_DESCRIPTION}</span>
        <Button variant="outline" type="button" disabled={!description.trim()} onClick={copy}>
          <Copy size={16} /> Copy
        </Button>
      </div>

      <p className="text-xs text-text-muted">
        Written only from this design’s details: no sizes, prices or fabric claims that are not in your
        fabric details. Check it before posting. English only for now. The design’s details and, once per
        fabric, a small fabric picture are sent to Google’s or Cloudflare’s AI.
      </p>

      <AiConsentDialog open={asking} onOpenChange={setAsking} onChoose={write} />
    </div>
  )
}
