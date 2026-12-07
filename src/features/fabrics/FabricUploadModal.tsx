import { useState, useRef, useCallback } from 'react'
import ReactCrop, { type Crop, type PixelCrop, centerCrop, makeAspectCrop } from 'react-image-crop'
import imageCompression from 'browser-image-compression'
import 'react-image-crop/dist/ReactCrop.css'
import { Camera, Upload } from 'lucide-react'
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
  const [name, setName] = useState('')
  const [repeatW, setRepeatW] = useState('')
  const [repeatH, setRepeatH] = useState('')
  const imgRef = useRef<HTMLImageElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)

  function reset() {
    setStep('pick')
    setSrcUrl(null)
    setCrop(undefined)
    setCompletedCrop(undefined)
    setName('')
    setRepeatW('')
    setRepeatH('')
  }

  function handleClose() { reset(); onClose() }

  function onFileSelected(file: File | undefined) {
    if (!file) return
    const url = URL.createObjectURL(file)
    setSrcUrl(url)
    setName(file.name.replace(/\.[^.]+$/, ''))
    setStep('crop')
  }

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget
    setCrop(centredCrop(naturalWidth, naturalHeight))
  }, [])

  async function handleConfirmCrop() {
    if (!completedCrop || completedCrop.width < 10) {
      toast.error('Please draw a crop area first.')
      return
    }
    setStep('details')
  }

  async function handleUpload() {
    if (!user || !imgRef.current || !completedCrop || !srcUrl) return
    if (!name.trim()) { toast.error('Please enter a name for this fabric.'); return }

    setStep('uploading')
    try {
      // 1. Crop
      const cropped = await cropToBlob(imgRef.current, completedCrop)

      // 2. Compress
      const compressed = await imageCompression(
        new File([cropped], 'fabric.jpg', { type: 'image/jpeg' }),
        { maxSizeMB: 0.3, maxWidthOrHeight: 1200, useWebWorker: true },
      )

      // 3. Upload to Supabase Storage
      const filename = `${Date.now()}-${safeFilename(name)}.jpg`
      const storagePath = `${user.id}/${filename}`

      const { error: uploadError } = await supabase.storage
        .from('fabrics')
        .upload(storagePath, compressed, { contentType: 'image/jpeg', upsert: false })
      if (uploadError) throw uploadError

      // 4. Save record
      const { error: dbError } = await supabase.from('fabrics').insert({
        user_id: user.id,
        name: name.trim(),
        storage_path: storagePath,
        repeat_width_cm: repeatW ? parseFloat(repeatW) : null,
        repeat_height_cm: repeatH ? parseFloat(repeatH) : null,
      } as Record<string, unknown>)
      if (dbError) throw dbError

      toast.success('Fabric uploaded!')
      onUploaded()
      handleClose()
    } catch (err) {
      console.error(err)
      toast.error('Upload failed. Please try again.')
      setStep('details')
    }
  }

  return (
    <Dialog open={open} onOpenChange={open => { if (!open) handleClose() }}>
      <DialogContent className="sm:max-w-md">
        {step === 'pick' && (
          <>
            <DialogHeader>
              <DialogTitle>Upload a fabric</DialogTitle>
              <DialogDescription>
                Take a photo of your fabric swatch or choose a file from your device.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex items-center gap-3 p-4 rounded-xl border transition-colors cursor-pointer text-left"
                style={{ borderColor: 'var(--color-border)', fontFamily: 'var(--font-sans)' }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-surface-muted)')}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = '')}
              >
                <Camera size={22} style={{ color: 'var(--color-accent)' }} />
                <div>
                  <p className="font-medium text-sm" style={{ color: 'var(--color-text)' }}>Take a photo</p>
                  <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Use your camera (best on phone)</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-3 p-4 rounded-xl border transition-colors cursor-pointer text-left"
                style={{ borderColor: 'var(--color-border)', fontFamily: 'var(--font-sans)' }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-surface-muted)')}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = '')}
              >
                <Upload size={22} style={{ color: 'var(--color-accent)' }} />
                <div>
                  <p className="font-medium text-sm" style={{ color: 'var(--color-text)' }}>Choose from files</p>
                  <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>JPG, PNG, WEBP</p>
                </div>
              </button>
            </div>
            {/* Hidden inputs */}
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={e => onFileSelected(e.target.files?.[0])} />
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
              onChange={e => onFileSelected(e.target.files?.[0])} />
          </>
        )}

        {step === 'crop' && srcUrl && (
          <>
            <DialogHeader>
              <DialogTitle>Crop the swatch</DialogTitle>
              <DialogDescription>
                Drag to select just the fabric pattern. Trim out any background or edges.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-xl overflow-hidden border" style={{ borderColor: 'var(--color-border)' }}>
              <ReactCrop
                crop={crop}
                onChange={c => setCrop(c)}
                onComplete={c => setCompletedCrop(c)}
                aspect={undefined}
                minWidth={40}
              >
                <img
                  ref={imgRef}
                  src={srcUrl}
                  alt="Fabric preview"
                  onLoad={onImageLoad}
                  className="max-h-[50vh] w-full object-contain"
                />
              </ReactCrop>
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="outline" size="sm" onClick={() => setStep('pick')} type="button">Back</Button>
              <Button size="sm" onClick={handleConfirmCrop} type="button" className="flex-1">
                Confirm crop
              </Button>
            </div>
          </>
        )}

        {step === 'details' && (
          <>
            <DialogHeader>
              <DialogTitle>Fabric details</DialogTitle>
              <DialogDescription>
                Give the fabric a name and measure how many centimetres until the pattern repeats.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <Field label="Fabric name" required>
                <input
                  type="text" value={name} onChange={e => setName(e.target.value)}
                  placeholder="e.g. Blue check cotton"
                  className="w-full h-11 px-3 rounded-xl border outline-none"
                  style={inputStyle}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                />
              </Field>
              <div className="flex gap-3">
                <Field label="Repeat width (cm)">
                  <input
                    type="number" min="0.1" step="0.1" value={repeatW}
                    onChange={e => setRepeatW(e.target.value)}
                    placeholder="e.g. 8.5"
                    className="w-full h-11 px-3 rounded-xl border outline-none"
                    style={inputStyle}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                  />
                </Field>
                <Field label="Repeat height (cm)">
                  <input
                    type="number" min="0.1" step="0.1" value={repeatH}
                    onChange={e => setRepeatH(e.target.value)}
                    placeholder="e.g. 8.5"
                    className="w-full h-11 px-3 rounded-xl border outline-none"
                    style={inputStyle}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                  />
                </Field>
              </div>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }}>
                Measure one tile of the pattern on your fabric swatch. Leave blank if the fabric has no repeat.
              </p>
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="outline" size="sm" onClick={() => setStep('crop')} type="button">Back</Button>
              <Button size="sm" onClick={handleUpload} type="button" className="flex-1">
                Save fabric
              </Button>
            </div>
          </>
        )}

        {step === 'uploading' && (
          <div className="flex flex-col items-center gap-4 py-8">
            <div
              className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin"
              style={{ borderColor: 'var(--color-accent)' }}
            />
            <p style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }} className="text-sm">
              Compressing and uploading…
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 flex-1">
      <label style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)', fontSize: '0.875rem', fontWeight: 500 }}>
        {label}{required && <span style={{ color: 'var(--color-accent)' }}> *</span>}
      </label>
      {children}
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
