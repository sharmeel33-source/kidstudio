import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Camera, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DETAIL_FIELDS, detailsSchema, type FabricDetails } from '../schema'
import { Field, Hint, StepButtons, inputClass, inputStyle } from './controls'

interface Props {
  defaults: FabricDetails
  label: File | null
  hasSavedLabel: boolean
  removeLabel: boolean
  onLabel: (file: File | null, removeSaved: boolean) => void
  saving: boolean
  /** keeps typed values when the user steps back */
  onBack: (values: FabricDetails) => void
  onSave: (values: FabricDetails) => void
}

export default function DetailsStep(props: Props) {
  const { defaults, label, hasSavedLabel, removeLabel, onLabel, saving, onBack, onSave } = props
  const { register, handleSubmit, getValues, setError, formState: { errors } } =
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

  const savedKept = hasSavedLabel && !removeLabel && !label

  return (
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

      <div className="grid grid-cols-2 gap-3">
        {DETAIL_FIELDS.map(field => (
          <Field key={field.key} label={field.label} error={errors[field.key]?.message}>
            <input className={inputClass} style={inputStyle} {...register(field.key)} />
          </Field>
        ))}
      </div>

      <StepButtons onBack={() => onBack(getValues())} nextLabel={saving ? 'Saving…' : 'Save fabric'} disabled={saving} />
    </form>
  )
}
