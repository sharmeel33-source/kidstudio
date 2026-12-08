/** "Read details from label" on a saved fabric: a value is saved only when tapped. */
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { FabricWithUrl } from '@/types/database'
import { downloadFabricFile, saveErrorMessage, saveFabricDetails } from '../fabricStore'
import { loadPhoto } from '../imageIO'
import { DETAIL_FIELDS } from '../schema'
import { fillEmpty, type Details } from './label'
import { ReadButton, ReadPicture, Suggestion } from './LabelParts'
import { useLabelReader } from './useLabelReader'

interface Props {
  fabric: FabricWithUrl
  labelPath: string
  onSaved: (changes: Partial<Details>) => void
}

export default function DialogLabelReader({ fabric, labelPath, onSaved }: Props) {
  const reader = useLabelReader(
    labelPath,
    async () => (await loadPhoto(await downloadFabricFile(labelPath), true)).canvas,
  )
  const [saving, setSaving] = useState(false)
  const current = Object.fromEntries(DETAIL_FIELDS.map(f => [f.key, fabric[f.key] ?? ''])) as Details
  const toFill = reader.read ? fillEmpty(current, reader.read) : {}

  async function save(changes: Partial<Details>) {
    if (saving) return
    setSaving(true)
    try {
      await saveFabricDetails(fabric.id, changes)
      onSaved(changes)
      toast.success('Saved to this fabric.')
    } catch (error) {
      toast.error(saveErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {reader.dialog}
      <ReadButton busy={reader.busy} again={!!reader.read} onClick={reader.start} />
      {reader.message && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">{reader.message}</p>}
      {reader.read && (
        <>
          <ReadPicture src={reader.read.picture} found={Object.keys(reader.read.values).length} />
          {Object.keys(toFill).length > 0 && (
            <Button type="button" disabled={saving} onClick={() => save(toFill)}>Fill all empty fields</Button>
          )}
          {DETAIL_FIELDS.map(field => {
            const suggested = reader.read!.values[field.key]
            if (!suggested) return null
            return (
              <div key={field.key} className="flex flex-col gap-1">
                <p className="break-words text-sm font-medium text-text">
                  {field.label}
                  <span className="font-normal text-text-muted"> · now: {current[field.key] || 'empty'}</span>
                </p>
                <Suggestion
                  key={suggested}
                  editable
                  current={current[field.key]}
                  suggested={suggested}
                  needsUnit={field.key === 'fabric_width' && reader.read!.widthNeedsUnit}
                  onUse={value => save({ [field.key]: value })}
                />
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
