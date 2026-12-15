import { Sparkles } from 'lucide-react'
import { useAiUsage } from './aiUsage'

/** "12 AI requests left today". Saved answers cost nothing. */
export default function AiLeft() {
  const usage = useAiUsage()
  if (!usage) return null
  return (
    <p className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs text-text">
      <Sparkles size={12} /> {usage.remaining} of {usage.limit} AI requests left today
    </p>
  )
}
