/** The saved words for how a fabric's pattern looks: refresh them with the AI, or type them. */
import { useState } from 'react'
import { Pencil, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { FabricWithUrl } from '@/types/database'
import { hasAiConsent } from './ai'
import AiConsentDialog from './AiConsentDialog'
import { refreshPattern, savedPattern, setPatternByHand } from './patternWords'

export default function PatternWordsField({ fabric }: { fabric: FabricWithUrl }) {
  const [words, setWords] = useState(() => savedPattern(fabric))
  const [editing, setEditing] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)

  if (fabric.is_plain) return null

  async function refresh(useAi: boolean) {
    setAsking(false)
    if (!useAi) return
    setBusy(true)
    setProblem(null)
    try {
      const result = await refreshPattern(fabric)
      if ('words' in result) {
        setWords(result.words)
        toast.success('Pattern words updated.')
      } else {
        setProblem(result.message)
      }
    } catch {
      setProblem('The new words could not be saved. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    setProblem(null)
    try {
      if (await setPatternByHand(fabric, typed)) {
        setWords(savedPattern(fabric))
        setEditing(false)
        toast.success('Pattern words saved.')
      } else {
        setProblem('Describe only the look, in up to 10 words: colours, motif and layout. No numbers, fibres or feel words.')
      }
    } catch {
      setProblem('Could not save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
      <p className="text-xs font-semibold uppercase tracking-widest text-text-muted">Pattern words</p>
      {editing ? (
        <>
          <input
            className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-base text-text"
            value={typed}
            maxLength={80}
            placeholder="e.g. beige-and-grey abstract line print"
            onChange={e => setTyped(e.target.value)}
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="button" disabled={busy || !typed.trim()} onClick={save}>Save</Button>
            <Button variant="outline" type="button" disabled={busy} onClick={() => { setEditing(false); setProblem(null) }}>
              Cancel
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-text">{words ?? <span className="text-text-muted">None yet: they are found when you first ask for advice or a description.</span>}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              type="button"
              disabled={busy || !fabric.imageUrl}
              onClick={() => (hasAiConsent() ? refresh(true) : setAsking(true))}
            >
              <RefreshCw size={16} className={busy ? 'animate-spin' : undefined} />
              {busy ? 'Looking…' : 'Refresh with AI'}
            </Button>
            <Button variant="outline" type="button" disabled={busy} onClick={() => { setTyped(words ?? ''); setEditing(true) }}>
              <Pencil size={16} /> Edit
            </Button>
          </div>
        </>
      )}
      {problem && <p className="text-xs text-danger">{problem}</p>}
      <p className="text-xs text-text-muted">Used in product descriptions. Refreshing uses one AI request.</p>
      <AiConsentDialog open={asking} onOpenChange={setAsking} onChoose={refresh} />
    </div>
  )
}
