import { useState, useEffect, useRef, useCallback } from 'react'
import { Loader2, Pipette } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/app/AuthProvider'
import {
  removeBackground, canvasToBlob, safeFilename,
  detectBgColor, sampleColorAt, objectContainNormCoords,
  type BgColor,
} from '@/lib/imageUtils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import type { LogoWithUrl } from '@/types/database'

interface LogoBgRemoverProps {
  logo: LogoWithUrl | null
  open: boolean
  onClose: () => void
  onSaved: (id: string, processedPath: string) => void
}

type View = 'after' | 'before'

const PREVIEW_MAX_WIDTH = 600
const DEBOUNCE_MS = 80

export default function LogoBgRemover({ logo, open, onClose, onSaved }: LogoBgRemoverProps) {
  const { user } = useAuth()
  const [tolerance, setTolerance] = useState(30)
  const [bgColor, setBgColor] = useState<BgColor | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [originalDataUrl, setOriginalDataUrl] = useState<string | null>(null)
  const [view, setView] = useState<View>('after')
  const [processing, setProcessing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pickMode, setPickMode] = useState(false)
  const sourceImgRef = useRef<HTMLImageElement | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Load source image on open
  useEffect(() => {
    if (!logo?.original_path || !open) return
    let cancelled = false

    setPreviewUrl(null)
    setOriginalDataUrl(null)
    setBgColor(null)
    setProcessing(true)

    supabase.storage
      .from('logos')
      .download(logo.original_path)
      .then(({ data }) => {
        if (!data || cancelled) return
        const objectUrl = URL.createObjectURL(data)
        const img = new Image()
        img.onload = () => {
          if (cancelled) { URL.revokeObjectURL(objectUrl); return }
          sourceImgRef.current = img

          // Auto-detect bg colour from perimeter
          const detected = detectBgColor(img)
          setBgColor(detected)

          // Capture original as data URL for Before view
          const origCanvas = document.createElement('canvas')
          origCanvas.width = img.naturalWidth
          origCanvas.height = img.naturalHeight
          origCanvas.getContext('2d')!.drawImage(img, 0, 0)
          setOriginalDataUrl(origCanvas.toDataURL('image/png'))

          runRemoval(img, detected, tolerance)
        }
        img.src = objectUrl
      })

    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logo?.original_path, open])

  const runRemoval = useCallback((
    img: HTMLImageElement,
    bg: BgColor | null,
    tol: number,
  ) => {
    setProcessing(true)
    // Yield to browser paint before heavy BFS
    setTimeout(() => {
      const canvas = removeBackground(img, bg, tol, PREVIEW_MAX_WIDTH)
      setPreviewUrl(canvas.toDataURL('image/png'))
      setProcessing(false)
    }, 0)
  }, [])

  function scheduleRemoval(tol: number, bg: BgColor | null) {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      if (sourceImgRef.current) runRemoval(sourceImgRef.current, bg, tol)
    }, DEBOUNCE_MS)
  }

  function handleToleranceChange(val: number) {
    setTolerance(val)
    scheduleRemoval(val, bgColor)
  }

  function handleImgClick(e: React.MouseEvent<HTMLImageElement>) {
    if (!pickMode || !sourceImgRef.current) return
    const coords = objectContainNormCoords(e)
    if (!coords) return
    const sampled = sampleColorAt(sourceImgRef.current, coords.normX, coords.normY)
    setBgColor(sampled)
    setPickMode(false)
    scheduleRemoval(tolerance, sampled)
  }

  async function handleSave() {
    if (!user || !logo || !sourceImgRef.current) return
    setSaving(true)
    try {
      // Full-resolution removal (no maxWidth)
      const canvas = removeBackground(sourceImgRef.current, bgColor, tolerance)
      const blob = await canvasToBlob(canvas)

      const filename = `${Date.now()}-${safeFilename(logo.name)}-processed.png`
      const processedPath = `${user.id}/processed/${filename}`

      const { error } = await supabase.storage
        .from('logos')
        .upload(processedPath, blob, { contentType: 'image/png', upsert: false })
      if (error) throw error

      onSaved(logo.id, processedPath)
      toast.success('Background removed and saved.')
      handleClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  function handleClose() {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setPreviewUrl(null)
    setOriginalDataUrl(null)
    setBgColor(null)
    setTolerance(30)
    setView('after')
    setPickMode(false)
    setProcessing(false)
    setSaving(false)
    sourceImgRef.current = null
    onClose()
  }

  const displayUrl = view === 'after' ? previewUrl : originalDataUrl

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) handleClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Remove background</DialogTitle>
          <DialogDescription>
            Adjust the tolerance until the background disappears cleanly, then tap Save.
          </DialogDescription>
        </DialogHeader>

        {/* ── Preview area ─────────────────────────────────────────────── */}
        <div className="relative rounded-xl overflow-hidden flex items-center justify-center"
          style={{
            backgroundImage: 'repeating-conic-gradient(#e9dfd0 0% 25%, #f4eee5 0% 50%)',
            backgroundSize: '20px 20px',
            minHeight: '10rem',
          }}>

          {/* Loading / processing overlay */}
          {(!displayUrl || processing) && (
            <div className="absolute inset-0 flex items-center justify-center gap-2"
              style={{ backgroundColor: 'rgba(250,247,242,0.75)' }}>
              <Loader2 size={18} className="animate-spin" style={{ color: 'var(--color-accent)' }} />
              <span className="text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
                {processing && displayUrl ? 'Updating…' : 'Loading…'}
              </span>
            </div>
          )}

          {displayUrl && (
            <img
              src={displayUrl}
              alt={view === 'after' ? 'Background removed preview' : 'Original logo'}
              className="max-h-64 max-w-full object-contain p-4"
              style={{ cursor: pickMode ? 'crosshair' : 'default' }}
              onClick={view === 'after' ? handleImgClick : undefined}
            />
          )}

          {/* Pick-mode hint */}
          {pickMode && (
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-xs"
              style={{
                backgroundColor: 'var(--color-text)',
                color: '#fff',
                fontFamily: 'var(--font-sans)',
              }}>
              Tap the background colour to sample it
            </div>
          )}
        </div>

        {/* ── Before / After toggle ─────────────────────────────────────── */}
        <div className="flex gap-1 p-1 rounded-full self-start mx-auto"
          style={{ backgroundColor: 'var(--color-surface-muted)' }}>
          {(['after', 'before'] as View[]).map(v => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className="px-4 py-1 rounded-full text-sm font-medium transition-colors"
              style={{
                fontFamily: 'var(--font-sans)',
                backgroundColor: view === v ? 'var(--color-surface)' : 'transparent',
                color: view === v ? 'var(--color-text)' : 'var(--color-text-muted)',
                boxShadow: view === v ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}>
              {v === 'after' ? 'After' : 'Before'}
            </button>
          ))}
        </div>

        {/* ── Tolerance slider ─────────────────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor="tolerance" className="text-sm font-medium"
              style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}>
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
            className="w-full cursor-pointer"
            style={{ accentColor: 'var(--color-accent)' }}
          />
          <div className="flex justify-between text-xs"
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
            <span>Precise</span>
            <span>Aggressive</span>
          </div>
        </div>

        {/* ── Detected BG colour + pick button ────────────────────────── */}
        <div className="flex items-center gap-3">
          {bgColor && (
            <div className="flex items-center gap-2 text-sm"
              style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
              <span
                className="inline-block w-5 h-5 rounded-full border"
                style={{
                  backgroundColor: `rgb(${bgColor.r},${bgColor.g},${bgColor.b})`,
                  borderColor: 'var(--color-border)',
                }}
              />
              Background colour
            </div>
          )}
          <button
            type="button"
            onClick={() => { setPickMode(p => !p); setView('after') }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ml-auto"
            style={{
              fontFamily: 'var(--font-sans)',
              borderColor: pickMode ? 'var(--color-accent)' : 'var(--color-border)',
              color: pickMode ? 'var(--color-accent)' : 'var(--color-text-muted)',
              backgroundColor: pickMode ? 'var(--color-accent-soft)' : 'transparent',
            }}>
            <Pipette size={13} />
            {pickMode ? 'Picking…' : 'Pick colour'}
          </button>
        </div>

        {/* ── Actions ─────────────────────────────────────────────────── */}
        <div className="flex gap-3 mt-1">
          <Button variant="outline" size="sm" onClick={handleClose} type="button" disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} type="button" className="flex-1 gap-2"
            disabled={saving || !previewUrl || processing}>
            {saving
              ? <><Loader2 size={15} className="animate-spin" /> Saving…</>
              : 'Save with background removed'}
          </Button>
        </div>

      </DialogContent>
    </Dialog>
  )
}
