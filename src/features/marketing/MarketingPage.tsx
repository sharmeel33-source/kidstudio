/** Marketing: a picture and a caption for each design, ready to share. Nothing is posted by the app. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Copy, Download, Send, Loader2, Share2, Megaphone, X } from 'lucide-react'
import { toast } from 'sonner'
import LoadError from '@/components/LoadError'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useDesigns } from '@/features/designs/designStore'
import { useProfile } from '@/features/settings/profile'
import { buildCaption } from './caption'
import { AI_BACKGROUND_ENABLED, requestBackground, SCENES, type SceneId } from './aiBackground'
import { INSTAGRAM_ENABLED, instagramStatus, postToInstagram, type InstagramStatus } from './instagram'
import { BACKGROUNDS, composePhoto, composePicture, FORMATS, type Background, type Format } from './compose'

export default function MarketingPage() {
  const { designs, loading, error, refetch } = useDesigns()
  const { brandName } = useProfile()
  const [chosen, setChosen] = useState<string | null>(null)
  const [format, setFormat] = useState<Format>('square')
  const [edited, setEdited] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [background, setBackground] = useState<Background>('studio')
  const [scene, setScene] = useState<SceneId | ''>('')
  // the owner's own photo (for example the real sample shirt worn by a child); it stays on this device
  const [photo, setPhoto] = useState<string | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const [ig, setIg] = useState<InstagramStatus | null>(null)
  const [igChecking, setIgChecking] = useState(false)
  const [igAsk, setIgAsk] = useState(false)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])

  const design = designs.find(d => d.id === chosen) ?? null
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
    if (photo) {
      const blob = await composePhoto(photo, format, brandName)
      return new File([blob], `${design?.name.replace(/[^\p{L}\p{N}]+/gu, '-') || 'photo'}-photo-${format}.jpg`, { type: 'image/jpeg' })
    }
    if (!design?.thumbnail) { toast.error('Save this design in the studio first, so it has a picture.'); return null }
    let sceneUrl: string | null = null
    if (scene) {
      const reply = await requestBackground(scene)
      if (!reply.ok) { toast.error(reply.message); return null }
      sceneUrl = reply.url
    }
    const blob = await composePicture(design.thumbnail, format, brandName, background, sceneUrl)
    return new File([blob], `${design.name.replace(/[^\p{L}\p{N}]+/gu, '-') || 'design'}-${format}.jpg`, { type: 'image/jpeg' })
  }

  async function share(save: boolean) {
    setBusy(true)
    try {
      const file = await make()
      if (!file) return
      if (!save && navigator.canShare?.({ files: [file] })) {
        await navigator.clipboard.writeText(text).catch(() => {})
        await navigator.share({ files: [file], text })
        toast.success('Caption copied. Paste it in Instagram if it was not filled in.')
        return
      }
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      if (!save) toast.message('This device cannot share pictures directly, so the picture was saved. Copy the caption and post it yourself.')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast.error('Could not make the picture. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function checkInstagram() {
    setIgChecking(true)
    const result = await instagramStatus()
    setIgChecking(false)
    if (result.ok) setIg(result.status)
    else { setIg(null); toast.error(result.message) }
  }

  async function postNow() {
    setBusy(true)
    setIgAsk(false)
    try {
      const file = await make()
      if (!file) return
      const result = await postToInstagram(file, text)
      if (result.ok) toast.success('Posted to Instagram.')
      else toast.error(result.message)
    } catch {
      toast.error('Could not make the picture. Nothing was posted.')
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
                {(Object.keys(FORMATS) as Format[]).map(f => (
                  <button key={f} type="button" onClick={() => setFormat(f)}
                    className={`min-h-[44px] rounded-full border px-4 text-sm ${format === f ? 'border-accent bg-accent-soft' : 'border-border bg-surface'}`}>
                    {FORMATS[f].label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-text-muted">Background</span>
                {(Object.keys(BACKGROUNDS) as Background[]).map(b => (
                  <button key={b} type="button" onClick={() => setBackground(b)}
                    className={`min-h-[44px] rounded-full border px-4 text-sm ${background === b ? 'border-accent bg-accent-soft' : 'border-border bg-surface'}`}>
                    {BACKGROUNDS[b].label}
                  </button>
                ))}
              </div>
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
                    if (file) setPhoto(URL.createObjectURL(file))
                  }} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" onClick={() => photoInput.current?.click()}><Camera size={16} /> {photo ? 'Choose another photo' : 'Use my own photo'}</Button>
                  {photo && <Button type="button" variant="ghost" onClick={() => setPhoto(null)}><X size={16} /> Use the design picture instead</Button>}
                </div>
                {photo && <img src={photo} alt="Your chosen photo" className="max-h-48 w-auto self-start rounded-xl border border-border" />}
              </div>
              {AI_BACKGROUND_ENABLED && !photo && (
                <label className="flex flex-col gap-1 text-sm text-text-muted">
                  AI background (the shirt itself is never redrawn; the scene is labelled AI-made)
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
              {!design.thumbnail && !photo && <p className="text-sm text-danger">This design has no picture yet. Open it in the studio and save it.</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={busy || (!design.thumbnail && !photo)} onClick={() => share(false)}>
                  {busy ? <Loader2 className="animate-spin" size={16} /> : <Share2 size={16} />} Share
                </Button>
                <Button type="button" variant="outline" disabled={busy || (!design.thumbnail && !photo)} onClick={() => share(true)}><Download size={16} /> Save picture</Button>
                <Button type="button" variant="outline" onClick={copy}><Copy size={16} /> Copy caption</Button>
              </div>
              {INSTAGRAM_ENABLED && (
                <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
                  <span className="text-sm font-medium text-text">Instagram</span>
                  {!ig?.connected ? (
                    <>
                      <p className="text-sm text-text-muted">
                        Connect your business Instagram once (owner only; the steps are in supabase/INSTAGRAM-SETUP.md), then post straight from here.
                      </p>
                      <div>
                        <Button type="button" variant="outline" disabled={igChecking} onClick={checkInstagram}>
                          {igChecking ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />} Connect / check Instagram
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-text">Connected as <strong>@{ig.username}</strong></p>
                      {format !== 'square' && <p className="text-sm text-text-muted">Instagram posting uses the Square picture. Choose “Square post” above.</p>}
                      {!igAsk ? (
                        <div>
                          <Button type="button" disabled={busy || format !== 'square' || (!design.thumbnail && !photo)} onClick={() => setIgAsk(true)}>
                            <Send size={16} /> Post to Instagram
                          </Button>
                        </div>
                      ) : (
                        <div role="alertdialog" aria-label="Confirm the Instagram post" className="flex flex-col gap-2 rounded-xl bg-accent-soft p-3">
                          <p className="text-sm text-text">Post this picture and caption to <strong>@{ig.username}</strong> now? It will be public.</p>
                          <div className="flex flex-wrap gap-2">
                            <Button type="button" disabled={busy} onClick={postNow}>Yes, post now</Button>
                            <Button type="button" variant="outline" onClick={() => setIgAsk(false)}>Cancel</Button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
              <p className="text-sm text-text-muted">
                {photo ? 'The picture is your own photo, cropped to fit, with your brand name added.' : 'The picture is your design’s saved preview on a plain background. It is a computer preview, not a photo of the real shirt.'}
              </p>
            </Card>
          )}
        </div>
      )}
    </>
  )
}
