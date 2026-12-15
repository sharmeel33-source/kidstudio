import { Button } from '@/components/ui/button'
import type { QualityNote } from '../processing/quality'

interface Props {
  notes: QualityNote[]
  onRetake: () => void
  onCarryOn: () => void
}

/** Photo warnings. Never blocks: "Carry on anyway" just hides it. */
export default function QualityNotice({ notes, onRetake, onCarryOn }: Props) {
  if (!notes.length) return null
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-xl bg-accent-soft px-3 py-3 text-sm text-text">
      <p className="font-medium">Photo check (warnings only)</p>
      <ul className="flex flex-col gap-1.5">
        {notes.map(note => <li key={note.id}>⚠️ {note.text}</li>)}
      </ul>
      <div className="flex gap-2 pt-1">
        <Button type="button" variant="outline" className="flex-1" onClick={onRetake}>Retake</Button>
        <Button type="button" variant="ghost" className="flex-1" onClick={onCarryOn}>Carry on anyway</Button>
      </div>
    </div>
  )
}
