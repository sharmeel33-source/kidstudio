import { useState, useEffect, useRef, useCallback } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/app/AuthProvider'
import { removeBackground, canvasToBlob, safeFilename } from '@/lib/imageUtils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import type { LogoWithUrl } from '@/types/database'

interface LogoBgRemoverProps {
  logo: LogoWithUrl | null
  open: boolean
  onClose: () => void
  onSaved: (id: string, processedPath: string) => void
}

export default function LogoBgRemover({ logo, open, onClose, onSaved }: LogoBgRemoverProps) {
  const { user } = useAuth()
  const [tolerance, setTolerance] = useState(20)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const sourceImgRef = useRef<HTMLImageElement | null>(null)

  // Load source image as a blob to avoid canvas CORS tainting
  useEffect(() => {
    if (!logo?.original_path || !open) return
    let revoked = false
    supabase.storage
      .from('logos')
      .download(logo.original_path)
      .then(({ data }) => {
        if (!data || revoked) return
        const url = URL.createObjectURL(data)
        const img = new Image()
        img.onload = () => {
          sourceImgRef.current = img
          applyRemoval(img, tolerance)
        }
        img.src = url
      })
    return () => { revoked = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logo?.original_path, open])

  const applyRemoval = useCallback((img: HTMLImageElement, tol: number) => {
    const canvas = removeBackground(img, tol)
    setPreviewUrl(canvas.toDataURL('image/png'))
  }, [])

  function handleToleranceChange(val: number) {
    setTolerance(val)
    if (sourceImgRef.current) applyRemoval(sourceImgRef.current, val)
  }

  async function handleSave() {
    if (!user || !logo || !sourceImgRef.current) return
    setSaving(true)
    try {
      const canvas = removeBackground(sourceImgRef.current, tolerance)
      const blob = await canvasToBlob(canvas)

      const filename = `${Date.now()}-${safeFilename(logo.name)}-processed.png`
      const processedPath = `${user.id}/processed/${filename}`

      const { error } = await supabase.storage
        .from('logos')
        .upload(processedPath, blob, { contentType: 'image/png', upsert: false })
      if (error) throw error

      onSaved(logo.id, processedPath)
      toast.success('Background removed and saved.')
      onClose()
    } catch (err) {
      console.error(err)
      toast.error('Could not save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  function handleClose() {
    setPreviewUrl(null)
    sourceImgRef.current = null
    setTolerance(20)
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) handleClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Remove background</DialogTitle>
          <DialogDescription>
            Adjust the tolerance until the background disappears cleanly, then tap Save.
          </DialogDescription>
        </DialogHeader>

        {/* Preview */}
        <div
          className="rounded-xl overflow-hidden flex items-center justify-center min-h-48"
          style={{
            backgroundImage: 'repeating-conic-gradient(#e9dfd0 0% 25%, #f4eee5 0% 50%)',
            backgroundSize: '20px 20px',
          }}
        >
          {previewUrl ? (
            <img src={previewUrl} alt="Preview" className="max-h-64 max-w-full object-contain p-4" />
          ) : (
            <div className="flex items-center gap-2 py-12">
              <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--color-accent)' }} />
              <span style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }} className="text-sm">
                Loading image…
              </span>
            </div>
          )}
        </div>

        {/* Tolerance slider */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="tolerance"
              className="text-sm font-medium"
              style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}
            >
              Tolerance
            </label>
            <span className="text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
              {tolerance}%
            </span>
          </div>
          <input
            id="tolerance"
            type="range"
            min={1}
            max={80}
            value={tolerance}
            onChange={e => handleToleranceChange(Number(e.target.value))}
            className="w-full accent-[var(--color-accent)] cursor-pointer"
          />
          <div className="flex justify-between text-xs" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
            <span>Precise</span>
            <span>Aggressive</span>
          </div>
          <p className="text-xs" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
            Works best on logos with a plain white or solid-colour background.
            Raise the tolerance if edges of the background remain.
          </p>
        </div>

        <div className="flex gap-3">
          <Button variant="outline" size="sm" onClick={handleClose} type="button" disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} type="button" className="flex-1" disabled={saving || !previewUrl}>
            {saving ? 'Saving…' : 'Save with background removed'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
