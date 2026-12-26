/** Marketing: a picture and a caption for each design, ready to share. Nothing is posted by the app. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Copy, Download, Eye, Loader2, Share2, Megaphone, X } from 'lucide-react'
import { toast } from 'sonner'
import LoadError from '@/components/LoadError'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Link } from 'react-router-dom'
import { useDesigns } from '@/features/designs/designStore'
import { isSmallPicture } from '@/features/designs/pictureSize'
import { useProfile } from '@/features/settings/profile'
import { buildCaption } from './caption'
import { AI_BACKGROUND_ENABLED, requestBackground, SCENES, type SceneId } from './aiBackground'
import { saveImageFile, fileFromDataUrl, SAVE_MESSAGES } from '@/lib/saveFile'
import { AI_MODEL_ENABLED, MODELS, modelInputs, requestModelPicture, type ModelId } from './aiModel'
import { useFabrics } from '@/features/fabrics/useFabrics'
import { BACKGROUNDS, composePhoto, composePicture, FORMATS, NO_CUTOUT, type Background, type Format } from './compose'

type ModelBackground = 'original' | Background

/** How strictly the AI picture's flat backdrop is matched when it is cut away (the backdrop is asked to be one flat colour). */
const MODEL_CUTOUT_TOLERANCE = 22

interface Choices {
  thumbnail: string | null
  photo: string | null
  photoAi: boolean
  modelBg: ModelBackground
  background: Background
  format: Format
  brand: string | null
  sceneUrl: string | null
}

/** The picture for the current choices. `uncut`: the AI picture's backdrop could not be switched, so it is used as it is. */
async function renderChoice(c: Choices): Promise<{ blob: Blob; uncut: boolean }> {
  if (c.photo) {
    if (c.photoAi && c.modelBg !== 'original') {
      try {
        return { blob: await composePicture(c.photo, c.format, c.brand, c.modelBg, null, { tolerance: MODEL_CUTOUT_TOLERANCE }), uncut: false }
      } catch (e) {
        if ((e as Error).message !== NO_CUTOUT) throw e
        return { blob: await composePhoto(c.photo, c.format, c.brand), uncut: true }
      }
    }
    return { blob: await composePhoto(c.photo, c.format, c.brand), uncut: false }
  }
  return { blob: await composePicture(c.thumbnail!, c.format, c.brand, c.background, c.sceneUrl), uncut: false }
}

const UNCUT_MESSAGE = 'The AI picture\'s backdrop could not be separated from the child, so the picture is used as it is.'

export default function MarketingPage() {
  const { designs, loading, error, refetch } = useDesigns()
  const { brandName } = useProfile()
  const { fabrics } = useFabrics()
  const [chosen, setChosen] = useState<string | null>(null)
  const [format, setFormat] = useState<Format>('square')
  const [edited, setEdited] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [background, setBackground] = useState<Background>('studio')
  const [scene, setScene] = useState<SceneId | ''>('')
  // the owner's own photo (for example the real sample shirt worn by a child); it stays on this device
  const [photo, setPhoto] = useState<string | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  // true when the picture is AI-drawn (the AI model option), so it is labelled
  const [small, setSmall] = useState<{ id: string; small: boolean } | null>(null)
  const [photoAi, setPhotoAi] = useState(false)
  const [who, setWho] = useState<ModelId>('boy7')
  const aiPicture = photo && photoAi ? photo : null
  const [modelBg, setModelBg] = useState<ModelBackground>('original')
  const [made, setMade] = useState<{ url: string; key: string; uncut: boolean } | null>(null)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])
  // a preview is only true for the choices it was made with: any change hides it
  const choiceKey = [chosen, format, background, modelBg, scene, photo, photoAi, brandName].join('|')
  const preview = made?.key === choiceKey ? made.url : null
  const madeUrl = useRef<string | null>(null)
  useEffect(() => () => { if (madeUrl.current) URL.revokeObjectURL(madeUrl.current) }, [])

  const design = designs.find(d => d.id === chosen) ?? null
  useEffect(() => {
    if (!design) return
    let cancelled = false
    isSmallPicture(design.thumbnail).then(isSmall => { if (!cancelled) setSmall({ id: design.id, small: isSmall }) })
    return () => { cancelled = true }
  }, [design])
  const smallPicture = design && small?.id === design.id && small.small && !!design.thumbnail
  const caption = useMemo(() => (design ? buildCaption(design, brandName) : null), [design, brandName])
  const text = design ? edited[design.id] ?? caption?.text ?? '' : ''

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Caption copied.')
    } catch {
      toast.error('Could not copy. Select the text and copy it yourself.')
    }
  }

  async function make(): Promise<File | null> {
    if (!photo && !design?.thumbnail) { toast.error('Save this design in the studio first, so it has a picture.'); return null }
    let sceneUrl: string | null = null
    if (!photo && scene) {
      const reply = await requestBackground(scene)
      if (!reply.ok) { toast.error(reply.message); return null }
      sceneUrl = reply.url
    }
    const { blob, uncut } = await renderChoice({ thumbnail: design?.thumbnail ?? null, photo, photoAi, modelBg, background, format, brand: brandName, sceneUrl })
    if (uncut) toast.message(UNCUT_MESSAGE)
    const name = design?.name.replace(/[^\p{L}\p{N}]+/gu, '-') || 'design'
    return new File([blob], `${name}-${photo ? (photoAi ? 'ai' : 'photo') : 'design'}-${format}.jpg`, { type: 'image/jpeg' })
  }

  /** One button: the phone's share list (Instagram, WhatsApp, Messages...). The caption is copied to paste. */
  async function shareNow() {
    setBusy(true)
    try {
      const file = await make()
      if (!file) return
      await navigator.clipboard.writeText(text).catch(() => {})
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] })
        toast.success('Caption copied. Paste it where you post (for Instagram, in the caption box).')
        return
      }
      // this device has no share list for pictures: save it, and say so
      const result = await saveImageFile(file)
      toast.message(`${SAVE_MESSAGES[result]} Caption copied: post it yourself.`)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast.error('Could not make the picture. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function savePicture() {
    setBusy(true)
    try {
      const file = await make()
      if (file) {
        const result = await saveImageFile(file)
        if (result === 'failed') toast.error(SAVE_MESSAGES.failed); else toast.success(SAVE_MESSAGES[result])
      }
    } catch {
      toast.error('Could not make the picture. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  // The picture follows every choice at once (built-in backgrounds are made on this device, so it is instant).
  // An AI scene needs the network and one of the free AI requests, so that one waits for the Preview button.
  useEffect(() => {
    if (!design || scene || (!photo && !design.thumbnail)) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const { blob, uncut } = await renderChoice({ thumbnail: design.thumbnail, photo, photoAi, modelBg, background, format, brand: brandName, sceneUrl: null })
        if (cancelled) return
        const url = URL.createObjectURL(blob)
        if (madeUrl.current) URL.revokeObjectURL(madeUrl.current)
        madeUrl.current = url
        setMade({ url, key: choiceKey, uncut })
      } catch { /* the Preview button shows the error */ }
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [design, photo, photoAi, modelBg, format, background, scene, brandName, choiceKey])

  async function showPreview() {
    setBusy(true)
    try {
      const file = await make()
      if (file) {
        if (madeUrl.current) URL.revokeObjectURL(madeUrl.current)
        madeUrl.current = URL.createObjectURL(file)
        setMade({ url: madeUrl.current, key: choiceKey, uncut: false })
      }
    } catch {
      toast.error('Could not make the preview. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  /** Saves the AI picture exactly as the AI made it (full size, no brand name added). On an iPhone this opens the share list, where "Save Image" puts it in Photos. */
  async function downloadAiPicture(picture: string, name: string) {
    const png = picture.startsWith('data:image/png')
    const file = await fileFromDataUrl(picture, `${name.replace(/[^\p{L}\p{N}]+/gu, '-') || 'design'}-ai-model.${png ? 'png' : 'jpg'}`)
    const result = await saveImageFile(file)
    if (result === 'failed') toast.error(SAVE_MESSAGES.failed); else if (result !== 'cancelled') toast.success(SAVE_MESSAGES[result])
  }

  async function makeModelPicture() {
    if (!design?.thumbnail) { toast.error('Save this design in the studio first, so it has a picture.'); return }
    setBusy(true)
    try {
      const fabric = fabrics.find(f => f.id === design.fabric_id)
      const result = await requestModelPicture(await modelInputs(design.thumbnail, fabric?.imageUrl ?? null), who, fabric?.pattern_description ?? null)
      if (!result.ok) { toast.error(result.message); return }
      setPhoto(result.url)
      setPhotoAi(true)
      setModelBg('original')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Marketing" subtitle="A picture and a caption for each design, ready to share. The app never posts for you." />
      {loading && <div className="h-32 animate-pulse rounded-2xl bg-surface-muted" />}
      {error && <LoadError what="your designs" detail={error} onRetry={refetch} />}
      {!loading && !error && designs.length === 0 && (
        <EmptyState icon={Megaphone} title="No designs yet" description="Save a design in the studio, then come back to share it." />
      )}
      {designs.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {designs.map(d => (
              <button key={d.id} type="button" onClick={() => setChosen(d.id)}
                className={`flex min-h-[44px] flex-col gap-2 rounded-2xl border bg-surface p-2 text-left ${d.id === chosen ? 'border-accent' : 'border-border'}`}>
                <div className="aspect-square w-full overflow-hidden rounded-xl bg-surface-muted">
                  {d.thumbnail && <img src={d.thumbnail} alt="" className="h-full w-full object-cover" />}
                </div>
                <span className="truncate px-1 text-sm font-medium text-text">{d.name}</span>
              </button>
            ))}
          </div>

          {design && caption && (
            <Card className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-text-muted">Picture size</span>
                {(Object.keys(FORMATS) as Format[]).map(f => (
                  <button key={f} type="button" onClick={() => setFormat(f)} aria-pressed={format === f}
                    className={`min-h-[44px] rounded-full border px-4 text-sm ${format === f ? 'border-accent bg-accent-soft' : 'border-border bg-surface'}`}>
                    {FORMATS[f].label}
                  </button>
                ))}
              </div>
              {photo && !photoAi ? (
                <p className="rounded-xl bg-surface-muted p-3 text-sm text-text-muted">
                  Your photo is used as it is, with its own background. To choose a background, tap “Use the design picture instead” below.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-text-muted">Background</span>
                  {([...(aiPicture ? [['original', 'Original']] : []), ...(Object.keys(BACKGROUNDS) as Background[]).map(b => [b, BACKGROUNDS[b].label])] as [ModelBackground, string][]).map(([b, label]) => {
                    const active = (aiPicture ? modelBg : background) === b
                    return (
                      <button key={b} type="button" aria-pressed={active}
                        onClick={() => (aiPicture ? setModelBg(b) : setBackground(b as Background))}
                        className={`min-h-[44px] rounded-full border px-4 text-sm ${active ? 'border-accent bg-accent-soft' : 'border-border bg-surface'}`}>
                        {label}
                      </button>
                    )
                  })}
                </div>
              )}
              <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
                <span className="text-sm font-medium text-text">Photo of the real shirt being worn</span>
                <p className="text-sm text-text-muted">
                  Take or choose your own photo, for example your sample shirt on a child. Only use photos you have permission to share
                  (for a child, a parent’s permission). The photo stays on this device and is never changed or redrawn.
                </p>
                <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose a photo"
                  onChange={e => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) { setPhoto(URL.createObjectURL(file)); setPhotoAi(false) }
                  }} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" onClick={() => photoInput.current?.click()}><Camera size={16} /> {photo ? 'Choose another photo' : 'Use my own photo'}</Button>
                  {photo && <Button type="button" variant="ghost" onClick={() => { setPhoto(null); setPhotoAi(false); setModelBg('original') }}><X size={16} /> Use the design picture instead</Button>}
                </div>
                {photo && <img src={photo} alt="Your chosen photo" className="max-h-48 w-auto self-start rounded-xl border border-border" />}
              </div>
              {AI_BACKGROUND_ENABLED && !photo && (
                <label className="flex flex-col gap-1 text-sm text-text-muted">
                  AI background (the shirt itself is never redrawn)
                  <select className="h-11 rounded-xl border border-border bg-surface px-3 text-base text-text" value={scene}
                    onChange={e => setScene(e.target.value as SceneId | '')}>
                    <option value="">None: use the background above</option>
                    {(Object.keys(SCENES) as SceneId[]).map(id => <option key={id} value={id}>{SCENES[id].label}</option>)}
                  </select>
                </label>
              )}
              <label className="flex flex-col gap-1 text-sm text-text-muted">
                Caption {caption.fromDescription ? '(from your Describe tab)' : '(a plain starter: write your own in the studio’s Describe tab)'}
                <textarea className="min-h-36 rounded-xl border border-border bg-surface p-3 text-base text-text"
                  value={text} maxLength={2200} onChange={e => setEdited(prev => ({ ...prev, [design.id]: e.target.value }))} />
              </label>
              {smallPicture && !photo && (
                <p className="rounded-xl bg-accent-soft p-3 text-sm text-text">
                  This design’s saved picture is small, so the shared picture looks soft.{' '}
                  <Link to={`/designs/${design.id}`} className="font-medium text-accent underline">Open it in the studio</Link> and tap
                  “Update picture” once to make it sharp.
                </p>
              )}
              {!design.thumbnail && !photo && <p className="text-sm text-danger">This design has no picture yet. Open it in the studio and save it.</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={busy || (!design.thumbnail && !photo)} onClick={showPreview}><Eye size={16} /> Preview</Button>
                <Button type="button" disabled={busy || (!design.thumbnail && !photo)} onClick={shareNow}>
                  {busy ? <Loader2 className="animate-spin" size={16} /> : <Share2 size={16} />} Share now
                </Button>
                <Button type="button" variant="outline" disabled={busy || (!design.thumbnail && !photo)} onClick={savePicture}><Download size={16} /> Save picture</Button>
                <Button type="button" variant="outline" onClick={copy}><Copy size={16} /> Copy caption</Button>
              </div>
              {AI_MODEL_ENABLED && (
                <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
                  <span className="text-sm font-medium text-text">AI model picture</span>
                  <p className="text-sm text-text-muted">
                    The AI draws a child wearing your design and its fabric (Google first, then Cloudflare if Google has no free allowance left). It is an AI picture, not a photo of the real shirt. The shirt may differ in small details, so look closely before you use it.
                  </p>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex flex-col gap-1 text-sm text-text-muted">
                      Choose age for boys
                      <select className="h-11 rounded-xl border border-border bg-surface px-3 text-base text-text" value={who}
                        onChange={e => setWho(e.target.value as ModelId)}>
                        {(Object.keys(MODELS) as ModelId[]).map(id => <option key={id} value={id}>{MODELS[id].label}</option>)}
                      </select>
                    </label>
                    <Button type="button" variant="outline" disabled={busy || !design.thumbnail} onClick={makeModelPicture}>
                      {busy ? <Loader2 className="animate-spin" size={16} /> : <Camera size={16} />} Make AI model picture
                    </Button>
                  </div>
                  {aiPicture && (
                    <div className="flex flex-col gap-2">
                      <img src={aiPicture} alt="The AI model picture" className="max-h-96 w-auto max-w-full self-start rounded-xl border border-border" />
                      <div>
                        <Button type="button" variant="outline" onClick={() => downloadAiPicture(aiPicture, design.name)}><Download size={16} /> Download AI picture</Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {preview && (
                <div className="flex flex-col gap-2">
                  <img src={preview} alt="Preview of the picture that will be shared" className="w-full max-w-sm self-start rounded-xl border border-border" />
                  <p className="text-sm text-text-muted">Preview: this is exactly the picture that will be shared or saved.</p>
                  {made?.uncut && <p className="text-sm text-danger">{UNCUT_MESSAGE}</p>}
                </div>
              )}
              <p className="text-sm text-text-muted">
                {photo ? (photoAi ? 'The picture is AI-made. It is not a photo of the real shirt.' : 'The picture is your own photo, cropped to fit, with your brand name added.') : 'The picture is your design’s saved preview on a plain background. It is a computer preview, not a photo of the real shirt.'}
              </p>
            </Card>
          )}
        </div>
      )}
    </>
  )
}
