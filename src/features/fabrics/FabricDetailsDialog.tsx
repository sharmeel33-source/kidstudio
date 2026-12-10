import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import FabricAdvisor from '@/features/advisor/FabricAdvisor'
import PatternWordsField from '@/features/advisor/PatternWordsField'
import { supabase } from '@/lib/supabase'
import type { FabricWithUrl } from '@/types/database'
import { DETAIL_FIELDS } from './schema'
import { describeScale } from './describeScale'
import DialogLabelReader from './label/DialogLabelReader'
import type { Details } from './label/label'

interface Props {
  fabric: FabricWithUrl
  fabrics: FabricWithUrl[]
  onOpenFabric: (fabric: FabricWithUrl) => void
  onDetailsSaved: (changes: Partial<Details>) => void
  onClose: () => void
  onEdit: () => void
}

export default function FabricDetailsDialog({ fabric, fabrics, onOpenFabric, onDetailsSaved, onClose, onEdit }: Props) {
  const navigate = useNavigate()
  const [label, setLabel] = useState<{ url: string | null; failed: boolean }>({ url: null, failed: false })

  useEffect(() => {
    if (!fabric.label_path) return
    let cancelled = false
    supabase.storage.from('fabrics').createSignedUrl(fabric.label_path, 3600).then(({ data }) => {
      if (!cancelled) setLabel({ url: data?.signedUrl ?? null, failed: !data })
    })
    return () => { cancelled = true }
  }, [fabric.label_path])

  const filled = DETAIL_FIELDS.filter(f => fabric[f.key])
  const muted = { color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md flex flex-col gap-4" aria-describedby={undefined}>
        <DialogHeader className="mb-0">
          <DialogTitle>{fabric.name}</DialogTitle>
        </DialogHeader>

        {fabric.imageUrl && (
          <img src={fabric.imageUrl} alt={fabric.name} className="max-h-56 self-center rounded-xl" />
        )}
        <p className="text-sm" style={muted}>{describeScale(fabric)}</p>

        <PatternWordsField fabric={fabric} />

        {filled.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm" style={{ fontFamily: 'var(--font-sans)' }}>
            {filled.map(f => (
              <div key={f.key}>
                <dt style={muted}>{f.label}</dt>
                <dd style={{ color: 'var(--color-text)' }}>{fabric[f.key]}</dd>
              </div>
            ))}
          </dl>
        )}

        {fabric.label_path && (
          <div className="flex flex-col gap-1">
            <p className="text-sm" style={muted}>Supplier label</p>
            {label.url ? (
              <a href={label.url} target="_blank" rel="noreferrer">
                <img src={label.url} alt="Supplier label" className="w-full rounded-xl" />
              </a>
            ) : label.failed ? (
              <p className="text-sm" style={muted}>The label photo could not be loaded.</p>
            ) : (
              <div className="h-32 rounded-xl animate-pulse" style={{ backgroundColor: 'var(--color-surface-muted)' }} />
            )}
          </div>
        )}

        {fabric.label_path && (
          <DialogLabelReader fabric={fabric} labelPath={fabric.label_path} onSaved={onDetailsSaved} />
        )}

        <FabricAdvisor
          fabric={fabric}
          fabrics={fabrics}
          onOpenFabric={onOpenFabric}
          styleActions={style => (
            <Button
              type="button"
              onClick={() => navigate('/designs/new', { state: { fabricId: fabric.id, style } })}
            >
              Try on the shirt
            </Button>
          )}
        />

        <Button variant="outline" type="button" onClick={onEdit}>
          <Pencil size={16} /> Edit fabric
        </Button>
      </DialogContent>
    </Dialog>
  )
}
