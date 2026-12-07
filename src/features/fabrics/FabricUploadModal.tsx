import { useState, useRef, useCallback } from 'react'
import ReactCrop, { type Crop, type PixelCrop, centerCrop, makeAspectCrop } from 'react-image-crop'
import imageCompression from 'browser-image-compression'
import 'react-image-crop/dist/ReactCrop.css'
import { Camera, Upload, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/app/AuthProvider'
import { cropToBlob, safeFilename } from '@/lib/imageUtils'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog'

type Step = 'pick' | 'crop' | 'details' | 'uploading'

interface FabricUploadModalProps {
  open: boolean
  onClose: () => void
  onUploaded: () => void
}

interface FieldErrors {
  name?: string
}

function centredCrop(width: number, height: number): Crop {
  return centerCrop(
    makeAspectCrop({ unit: '%', width: 90 }, 1, width, height),
    width, height,
  )
}

export default function FabricUploadModal({ open, onClose, onUploaded }: FabricUploadModalProps) {
  const { user } = useAuth()
  const [step, setStep] = useState<Step>('pick')
  const [srcUrl, setSrcUrl] = useState<string | null>(null)
  const [crop, setCrop] = useState<Crop>()
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>()
  // ── THE FIX: store the blob at confirm-crop time, not at upload time ──────
  const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null)
  const [name, setName] = useState('')
  const [repeatW, setRepeatW] = useState('')
  const [repeatH, setRepeatH] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [confirming, setConfirming] = useState(false)
  const [uploading, setUploading] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)

  function reset() {
    setStep('pick')
    setSrcUrl(null)
    setCrop(undefined)
    setCompletedCrop(undefined)
    setCroppedBlob(null)
    setName('')
    setRepeatW('')
    setRepeatH('')
    setFieldErrors({})
    setConfirming(false)
    setUploading(false)
  }

  function handleClose() { reset(); onClose() }

  function onFileSelected(file: File | undefined) {
    if (!file) return
    setSrcUrl(URL.createObjectURL(file))
    setName(file.name.replace(/\.[^.]+$/, ''))
    setStep('crop')
  }

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget
    setCrop(centredCrop(naturalWidth, naturalHeight))
  }, [])

  // Crop the image NOW while imgRef.current is still live, store the blob in state.
  async function handleConfirmCrop() {
    if (!completedCrop || completedCrop.width < 10) {
      toast.error('Please drag to select a crop area first.')
      return
    }
    if (!imgRef.current) {
      toast.error('Image not ready — please try again.')
      return
    }
    setConfirming(true)
    try {
      const blob = await cropToBlob(imgRef.current, completedCrop)
      setCroppedBlob(blob)
      setStep('details')
    } catch {
      toast.error('Could not process the image. Please try again.')
    } finally {
      setConfirming(false)
    }
  }

  function validate(): boolean {
    const errors: FieldErrors = {}
    if (!name.trim()) errors.name = 'Please enter a name for this fabric.'
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  async function handleUpload() {
    if (!validate()) return
    // croppedBlob is always set by handleConfirmCrop before we reach this step
    if (!user || !croppedBlob) {
      toast.error('Something went wrong — please close and try again.')
      return
    }

    setUploading(true)
    setStep('uploading')
    try {
      const compressed = await imageCompression(
        new File([croppedBlob], 'fabric.jpg', { type: 'image/jpeg' }),
        { maxSizeMB: 0.3, maxWidthOrHeight: 1200, useWebWorker: true },
      )

      const filename = `${Date.now()}-${safeFilename(name)}.jpg`
      const storagePath = `${user.id}/${filename}`

      const { error: uploadError } = await supabase.storage
        .from('fabrics')
        .upload(storagePath, compressed, { contentType: 'image/jpeg', upsert: false })
      if (uploadError) throw uploadError

      const { error: dbError } = await supabase.from('fabrics').insert({
        user_id: user.id,
        name: name.trim(),
        storage_path: storagePath,
        repeat_width_cm: repeatW ? parseFloat(repeatW) : null,
        repeat_height_cm: repeatH ? parseFloat(repeatH) : null,
      } as Record<string, unknown>)
      if (dbError) throw dbError

      toast.success('Fabric saved!')
      onUploaded()
      handleClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed. Please try again.'
      toast.error(msg)
      setStep('details')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={isOpen => { if (!isOpen) handleClose() }}>
      <DialogContent className="sm:max-w-md">

        {/* ── Step: pick ──────────────────────────────────────────────── */}
        {step === 'pick' && (
          <>
            <DialogHeader>
              <DialogTitle>Upload a fabric</DialogTitle>
              <DialogDescription>
                Take a photo of your fabric swatch or choose a file from your device.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <PickButton icon={<Camera size={22} style={{ color: 'var(--color-accent)' }} />}
                title="Take a photo" subtitle="Use your camera (best on phone)"
                onClick={() => cameraInputRef.current?.click()} />
              <PickButton icon={<Upload size={22} style={{ color: 'var(--color-accent)' }} />}
                title="Choose from files" subtitle="JPG, PNG, WEBP"
                onClick={() => fileInputRef.current?.click()} />
            </div>
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={e => onFileSelected(e.target.files?.[0])} />
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
              onChange={e => onFileSelected(e.target.files?.[0])} />
          </>
        )}

        {/* ── Step: crop ──────────────────────────────────────────────── */}
        {step === 'crop' && srcUrl && (
          <>
            <DialogHeader>
              <DialogTitle>Crop the swatch</DialogTitle>
              <DialogDescription>
                Drag to select just the fabric pattern. Trim out any background or edges.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-xl overflow-hidden border" style={{ borderColor: 'var(--color-border)' }}>
              <ReactCrop crop={crop} onChange={c => setCrop(c)}
                onComplete={c => setCompletedCrop(c)} minWidth={40}>
                <img ref={imgRef} src={srcUrl} alt="Fabric preview"
                  onLoad={onImageLoad} className="max-h-[50vh] w-full object-contain" />
              </ReactCrop>
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="outline" size="sm" type="button" onClick={() => setStep('pick')}>
                Back
              </Button>
              <Button size="sm" type="button" className="flex-1 gap-2"
                onClick={handleConfirmCrop} disabled={confirming}>
                {confirming ? <><Loader2 size={15} className="animate-spin" /> Processing…</> : 'Confirm crop'}
              </Button>
            </div>
          </>
        )}

        {/* ── Step: details ───────────────────────────────────────────── */}
        {step === 'details' && (
          <>
            <DialogHeader>
              <DialogTitle>Fabric details</DialogTitle>
              <DialogDescription>
                Give the fabric a name and measure how many centimetres until the pattern repeats.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <Field label="Fabric name" required error={fieldErrors.name}>
                <input
                  type="text" value={name}
                  onChange={e => { setName(e.target.value); setFieldErrors(p => ({ ...p, name: undefined })) }}
                  placeholder="e.g. Blue check cotton"
                  className="w-full h-11 px-3 rounded-xl border outline-none"
                  style={{ ...inputStyle, ...(fieldErrors.name ? { borderColor: 'var(--color-danger)' } : {}) }}
                  onFocus={e => { if (!fieldErrors.name) e.currentTarget.style.borderColor = 'var(--color-accent)' }}
                  onBlur={e => { if (!fieldErrors.name) e.currentTarget.style.borderColor = 'var(--color-border)' }}
                />
              </Field>
              <div className="flex gap-3">
                <Field label="Repeat width (cm)">
                  <input type="number" min="0.1" step="0.1" value={repeatW}
                    onChange={e => setRepeatW(e.target.value)} placeholder="e.g. 8.5"
                    className="w-full h-11 px-3 rounded-xl border outline-none" style={inputStyle}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')} />
                </Field>
                <Field label="Repeat height (cm)">
                  <input type="number" min="0.1" step="0.1" value={repeatH}
                    onChange={e => setRepeatH(e.target.value)} placeholder="e.g. 8.5"
                    className="w-full h-11 px-3 rounded-xl border outline-none" style={inputStyle}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')} />
                </Field>
              </div>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }}>
                Measure one tile of the pattern on your fabric swatch. Leave blank if the fabric has no repeat.
              </p>
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="outline" size="sm" type="button"
                onClick={() => { setCroppedBlob(null); setStep('crop') }}>
                Back
              </Button>
              <Button size="sm" type="button" className="flex-1 gap-2"
                onClick={handleUpload} disabled={uploading}>
                {uploading
                  ? <><Loader2 size={15} className="animate-spin" /> Saving…</>
                  : 'Save fabric'}
              </Button>
            </div>
          </>
        )}

        {/* ── Step: uploading ─────────────────────────────────────────── */}
        {step === 'uploading' && (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin"
              style={{ borderColor: 'var(--color-accent)' }} />
            <p style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }} className="text-sm">
              Compressing and uploading…
            </p>
          </div>
        )}

      </DialogContent>
    </Dialog>
  )
}

/* ── Small helpers ───────────────────────────────────────────────────────── */

function PickButton({ icon, title, subtitle, onClick }: {
  icon: React.ReactNode; title: string; subtitle: string; onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick}
      className="flex items-center gap-3 p-4 rounded-xl border transition-colors cursor-pointer text-left w-full"
      style={{ borderColor: 'var(--color-border)', fontFamily: 'var(--font-sans)' }}
      onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-surface-muted)')}
      onMouseLeave={e => (e.currentTarget.style.backgroundColor = '')}>
      {icon}
      <div>
        <p className="font-medium text-sm" style={{ color: 'var(--color-text)' }}>{title}</p>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{subtitle}</p>
      </div>
    </button>
  )
}

function Field({ label, required, error, children }: {
  label: string; required?: boolean; error?: string; children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5 flex-1">
      <label style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)', fontSize: '0.875rem', fontWeight: 500 }}>
        {label}{required && <span style={{ color: 'var(--color-accent)' }}> *</span>}
      </label>
      {children}
      {error && (
        <p className="text-xs" style={{ color: 'var(--color-danger)', fontFamily: 'var(--font-sans)' }}>
          {error}
        </p>
      )}
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  fontFamily: 'var(--font-sans)',
  color: 'var(--color-text)',
  backgroundColor: 'var(--color-surface)',
  borderColor: 'var(--color-border)',
  fontSize: '1rem',
}
