/** Asked once, before any picture goes to an AI service. */
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { giveAiConsent } from './ai'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** true = use the AI, false = built-in checks only */
  onChoose: (useAi: boolean) => void
}

export default function AiConsentDialog({ open, onOpenChange, onChoose }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Send pictures to an AI service?</DialogTitle>
          <DialogDescription>
            To make suggestions, your fabric and logo pictures and some details about them are sent to Google’s
            AI (Gemini), or to Cloudflare’s AI if Google’s is busy. On the free service Google may use them to
            improve its products, and people there may see them. Cloudflare says it does not use them to train
            AI. AI suggestions can be wrong.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Button type="button" onClick={() => { giveAiConsent(); onChoose(true) }}>OK, use the AI</Button>
          <Button variant="outline" type="button" onClick={() => onChoose(false)}>No, built-in checks only</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
