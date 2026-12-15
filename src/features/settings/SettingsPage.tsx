import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import PageHeader from '@/components/PageHeader'
import AiLeft from '@/features/advisor/AiLeft'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { dbErrorMessage } from '@/lib/dbErrors'
import { profileFormSchema, useProfile, type ProfileForm } from './profile'

export default function SettingsPage() {
  const { brandName, loading, error, saveBrandName } = useProfile()
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting, isDirty } } =
    useForm<ProfileForm>({ defaultValues: { brand_name: '' } })

  useEffect(() => { reset({ brand_name: brandName ?? '' }) }, [brandName, reset])

  const submit = handleSubmit(async values => {
    const parsed = profileFormSchema.safeParse(values)
    if (!parsed.success) {
      setError('brand_name', { message: parsed.error.issues[0].message })
      return
    }
    try {
      await saveBrandName(parsed.data.brand_name)
      toast.success('Saved.')
    } catch (err) {
      toast.error(dbErrorMessage(err, 'Could not save your settings.'))
    }
  })

  return (
    <>
      <PageHeader title="Settings" subtitle="Details about your business, used across the app." />
      <div className="mb-3"><AiLeft /></div>
      <Card className="max-w-xl p-4 sm:p-6">
        {loading ? (
          <div className="h-24 animate-pulse rounded-xl bg-surface-muted" />
        ) : error ? (
          <p className="text-sm text-text-muted">
            Your settings could not be loaded. Check your connection, or ask for the latest database update to be run.
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-text">
              Brand name
              <input
                className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-base text-text"
                placeholder="As it should appear in descriptions"
                autoComplete="organization"
                {...register('brand_name')}
              />
              {errors.brand_name && <span className="text-xs text-danger">{errors.brand_name.message}</span>}
            </label>
            <p className="text-xs text-text-muted">
              Used in product descriptions, and later in tech packs. Leave it empty to keep the brand out.
            </p>
            <Button type="submit" disabled={isSubmitting || !isDirty} className="self-start">
              {isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          </form>
        )}
      </Card>
    </>
  )
}
