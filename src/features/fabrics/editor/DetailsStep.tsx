import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Camera, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DETAIL_FIELDS, detailsSchema, type FabricDetails } from '../schema'
import { downloadFabricFile } from '../fabricStore'
import { loadPhoto } from '../imageIO'
import { fillEmpty } from '../label/label'
import { ReadButton, ReadPicture, Suggestion } from '../label/LabelParts'
import { useLabelReader } from '../label/useLabelReader'
import { Field, Hint, StepButtons, inputClass, inputStyle } from './controls'

interface Props {
  defaults: FabricDetails
  label: File | null
  /** the label photo already saved with this fabric */
  savedLabelPath: string | null
  removeLabel: boolean
  onLabel: (file: File | null, removeSaved: boolean) => void
  saving: boolean
  /** keeps typed values when the user steps back */
  onBack: (values: FabricDetails) => void
  onSave: (values: FabricDetails) => void
}

export default function DetailsStep(props: Props) {
  const { defaults, label, savedLabelPath, removeLabel, onLabel, saving, onBack, onSave } = props
  const { register, handleSubmit, getValues, setValue, setError, control, formState: { errors } } =
    useForm<FabricDetails>({ defaultValues: defaults })
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!label) { setPreview(null); return }
    const url = URL.createObjectURL(label)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [label])

  const submit = handleSubmit(values => {
    const parsed = detailsSchema.safeParse(values)
    if (parsed.success) { onSave(parsed.data); return }
    for (const issue of parsed.error.issues) {
      setError(issue.path[0] as keyof FabricDetails, { message: issue.message })
    }
  })

  const savedKept = !!savedLabelPath && !removeLabel && !label

  const reader = useLabelReader(
    label ? `${label.name} ${label.size} ${label.lastModified}` : savedKept ? savedLabelPath : '',
    async () => (await loadPhoto(label ?? await downloadFabricFile(savedLabelPath!), true)).canvas,
  )
  const typed = useWatch({ control }) as FabricDetails
  const use = (key: keyof FabricDetails, value: string) => setValue(key, value, { shouldDirty: true })
  const toFill = reader.read ? fillEmpty(typed, reader.read) : {}

  return (
    <>
      {reader.dialog}
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Fabric name" error={errors.name?.message}>
          <input className={inputClass} style={inputStyle} placeholder="e.g. Green gingham" {...register('name')} />
        </Field>

        <Hint>Everything below is optional. Add a photo of the supplier label, type the details, both, or neither.</Hint>

        <div className="flex items-center gap-3">
          <label className="flex-1 flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full border text-sm cursor-pointer"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)', fontFamily: 'var(--font-sans)' }}>
            <Camera size={16} />
            {label || savedKept ? 'Change label photo' : 'Add label photo'}
            <input type="file" accept="image/*" className="sr-only"
              onChange={e => onLabel(e.target.files?.[0] ?? null, false)} />
          </label>
          {(label || savedKept) && (
            <Button type="button" variant="outline" size="icon" aria-label="Remove label photo"
              onClick={() => onLabel(null, true)}>
              <X size={16} />
            </Button>
          )}
        </div>
        {preview && <img src={preview} alt="Supplier label" className="max-h-32 self-center rounded-lg" />}
        {savedKept && <Hint>The saved label photo will be kept.</Hint>}

        {(label || savedKept) && <ReadButton busy={reader.busy} again={!!reader.read} onClick={reader.start} />}
        {reader.message && <Hint>{reader.message}</Hint>}
        {reader.read && <ReadPicture src={reader.read.picture} found={Object.keys(reader.read.values).length} />}
        {Object.keys(toFill).length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => Object.entries(toFill).forEach(([key, value]) => use(key as keyof FabricDetails, value))}
          >
            Fill all empty fields
          </Button>
        )}

        <div className="grid grid-cols-2 items-start gap-3">
          {DETAIL_FIELDS.map(field => {
            const suggested = reader.read?.values[field.key]
            return (
              <div key={field.key} className="flex min-w-0 flex-col gap-1.5">
                <Field label={field.label} error={errors[field.key]?.message}>
                  <input className={inputClass} style={inputStyle} {...register(field.key)} />
                </Field>
                {suggested && (
                  <Suggestion
                    key={suggested}
                    current={typed[field.key] ?? ''}
                    suggested={suggested}
                    needsUnit={field.key === 'fabric_width' && reader.read!.widthNeedsUnit}
                    onUse={value => use(field.key, value)}
                  />
                )}
              </div>
            )
          })}
        </div>

        <StepButtons onBack={() => onBack(getValues())} nextLabel={saving ? 'Saving…' : 'Save fabric'} disabled={saving} />
      </form>
    </>
  )
}
