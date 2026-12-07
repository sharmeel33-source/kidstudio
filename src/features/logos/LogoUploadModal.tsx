import { useState, useRef } from 'react'
import imageCompression from 'browser-image-compression'
import { Upload } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/app/AuthProvider'
import { safeFilename } from '@/lib/imageUtils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'

type Step = 'pick' | 'details' | 'uploading'

interface LogoUploadModalProps {
  open: boolean
  onClose: () => void
  onUploaded: () => void
}

export default function LogoUploadModal({ open, onClose, onUploaded }: LogoUploadModalProps) {
  const { user } = useAuth()
  const [step, setStep] = useState<Step>('pick')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [name, setName] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  function reset() { setStep('pick'); setFile(null); setPreviewUrl(null); setName('') }
  function handleClose() { reset(); onClose() }

  function onFileSelected(f: File | undefined) {
    if (!f) return
    setFile(f)
    setPreviewUrl(URL.createObjectURL(f))
    setName(f.name.replace(/\.[^.]+$/, ''))
    setStep('details')
  }

  async function handleUpload() {
    if (!user || !file) return
    if (!name.trim()) { toast.error('Please enter a name for this logo.'); return }
    setStep('uploading')
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.3, maxWidthOrHeight: 1200, useWebWorker: true,
      })
      const ext = file.type === 'image/png' ? 'png' : 'jpg'
      const filename = `${Date.now()}-${safeFilename(name)}.${ext}`
      const storagePath = `${user.id}/${filename}`

      const { error: uploadError } = await supabase.storage
        .from('logos')
        .upload(storagePath, compressed, { contentType: file.type, upsert: false })
      if (uploadError) throw uploadError

      const { error: dbError } = await supabase.from('logos').insert({
        user_id: user.id,
        name: name.trim(),
        original_path: storagePath,
        processed_path: null,
      } as Record<string, unknown>)
      if (dbError) throw dbError

      toast.success('Logo uploaded! Use the wand button to remove the background.')
      onUploaded()
      handleClose()
    } catch (err) {
      console.error(err)
      toast.error('Upload failed. Please try again.')
      setStep('details')
    }
  }

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) handleClose() }}>
      <DialogContent className="sm:max-w-sm">
        {step === 'pick' && (
          <>
            <DialogHeader>
              <DialogTitle>Upload a logo</DialogTitle>
              <DialogDescription>
                Upload your brand logo. PNG files are best — we can remove any background after upload.
              </DialogDescription>
            </DialogHeader>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-3 p-8 rounded-xl border-2 border-dashed transition-colors cursor-pointer w-full"
              style={{ borderColor: 'var(--color-beige)', fontFamily: 'var(--font-sans)' }}
              onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-surface-muted)')}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = '')}
            >
              <Upload size={28} style={{ color: 'var(--color-accent)' }} strokeWidth={1.5} />
              <div className="text-center">
                <p className="font-medium text-sm" style={{ color: 'var(--color-text)' }}>Choose a file</p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>PNG, JPG or WEBP</p>
              </div>
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
              onChange={e => onFileSelected(e.target.files?.[0])} />
          </>
        )}

        {step === 'details' && (
          <>
            <DialogHeader>
              <DialogTitle>Name your logo</DialogTitle>
              <DialogDescription>Give this logo a name so you can find it later.</DialogDescription>
            </DialogHeader>

            {previewUrl && (
              <div
                className="rounded-xl flex items-center justify-center p-4 mb-2"
                style={{
                  backgroundImage: 'repeating-conic-gradient(#e9dfd0 0% 25%, #f4eee5 0% 50%)',
                  backgroundSize: '20px 20px',
                  minHeight: '120px',
                }}
              >
                <img src={previewUrl} alt="Logo preview" className="max-h-24 max-w-full object-contain" />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}>
                Logo name <span style={{ color: 'var(--color-accent)' }}>*</span>
              </label>
              <input
                type="text" value={name} onChange={e => setName(e.target.value)}
                placeholder="e.g. Main brand logo"
                className="w-full h-11 px-3 rounded-xl border outline-none"
                style={{
                  fontFamily: 'var(--font-sans)', color: 'var(--color-text)',
                  backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', fontSize: '1rem',
                }}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
              />
            </div>

            <div className="flex gap-3 mt-2">
              <Button variant="outline" size="sm" onClick={() => setStep('pick')} type="button">Back</Button>
              <Button size="sm" onClick={handleUpload} type="button" className="flex-1">Save logo</Button>
            </div>
          </>
        )}

        {step === 'uploading' && (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--color-accent)' }} />
            <p style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }} className="text-sm">
              Uploading…
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
