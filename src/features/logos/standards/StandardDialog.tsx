import { useEffect, type ReactNode } from 'react'
import { useForm, type UseFormRegisterReturn } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { POSITION_LABELS } from '@/features/garments/boys-shirt/placement'
import { ACROSS_LABELS, DOWN_LABELS, type References } from '@/features/designs/placement/measure'
import { METHODS, METHOD_LABELS } from '@/features/designs/placement/schema'
import {
  STANDARD_POSITIONS, STATUSES, standardFormSchema, type Standard, type StandardForm,
} from './schema'

interface Props {
  /** null = closed, 'new' = adding */
  editing: Standard | 'new' | null
  references: References
  onClose: () => void
  onSave: (id: string | null, values: Omit<Standard, 'id'>) => Promise<void>
}

const FIELD = 'h-11 w-full rounded-xl border border-border bg-surface px-3 text-base text-text outline-none focus:border-accent'

const text = (value: number | null) => (value === null ? '' : String(value))

function formValues(editing: Standard | 'new' | null): StandardForm {
  const row = editing === 'new' ? null : editing
  return {
    size_label: row?.size_label ?? '',
    position: row?.position ?? 'left_chest',
    method: row?.method ?? '',
    logo_width_cm: text(row?.logo_width_cm ?? null),
    logo_height_cm: text(row?.logo_height_cm ?? null),
    down_cm: text(row?.down_cm ?? null),
    across_cm: text(row?.across_cm ?? null),
    status: row?.status ?? 'draft',
  }
}

export default function StandardDialog({ editing, references, onClose, onSave }: Props) {
  const { register, handleSubmit, reset, setError, watch, formState: { errors, isSubmitting } } =
    useForm<StandardForm>({ defaultValues: formValues(editing) })

  useEffect(() => { reset(formValues(editing)) }, [editing, reset])

  // an existing row keeps the reference points its numbers were entered with
  const row = editing === 'new' ? null : editing
  const down = row?.down_from ?? references.down
  const across = row?.across_from ?? references.across
  const sleeve = watch('position').endsWith('sleeve')

  const submit = handleSubmit(async form => {
    const parsed = standardFormSchema.safeParse(form)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        setError(issue.path[0] as keyof StandardForm, { message: issue.message })
      }
      return
    }
    try {
      await onSave(row?.id ?? null, { ...parsed.data, down_from: down, across_from: across })
      toast.success('Standard saved.')
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the standard.')
    }
  })

  const number = (label: string, field: UseFormRegisterReturn, error?: string) => (
    <Field label={label} error={error}>
      <input {...field} inputMode="decimal" placeholder="cm" className={FIELD} />
    </Field>
  )

  return (
    <Dialog open={editing !== null} onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{row ? 'Edit standard' : 'Add a standard'}</DialogTitle>
          <DialogDescription>
            Enter only values your business or factory really uses. Leave unknown ones empty.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Garment size" error={errors.size_label?.message}>
            <input {...register('size_label')} className={FIELD} />
          </Field>
          <Field label="Position">
            <select {...register('position')} className={FIELD}>
              {STANDARD_POSITIONS.map(p => <option key={p} value={p}>{POSITION_LABELS[p]}</option>)}
            </select>
          </Field>
          <Field label="Production method">
            <select {...register('method')} className={FIELD}>
              <option value="">Any / not decided</option>
              {METHODS.map(m => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {number('Logo width', register('logo_width_cm'), errors.logo_width_cm?.message)}
            {number('Logo height', register('logo_height_cm'), errors.logo_height_cm?.message)}
          </div>
          {number(
            `Down from ${sleeve ? 'shoulder seam' : DOWN_LABELS[down].toLowerCase()}, to top of logo`,
            register('down_cm'), errors.down_cm?.message,
          )}
          {number(
            `Across from ${sleeve ? 'sleeve centre line' : ACROSS_LABELS[across].toLowerCase()}, to middle of logo`,
            register('across_cm'), errors.across_cm?.message,
          )}
          <Field label="Status">
            <select {...register('status')} className={`${FIELD} capitalize`}>
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>

          <div className="flex gap-3">
            <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" className="flex-1" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save standard'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-text">{label}</span>
      {children}
      {error && <span className="text-xs text-danger">{error}</span>}
    </label>
  )
}
