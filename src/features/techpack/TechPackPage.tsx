/** Tech Pack: pick a design, see what is still to be confirmed, download the factory PDF. */
import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, FileText, Loader2, MessageCircle, Plus, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import LoadError from '@/components/LoadError'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { saveColourways, useDesigns } from '@/features/designs/designStore'
import { useFabrics } from '@/features/fabrics/useFabrics'
import { useLogos } from '@/features/logos/useLogos'
import { useStandards } from '@/features/logos/standards/useStandards'
import { useApprovedVersions } from '@/features/sizing/chartStore'
import { useProfile } from '@/features/settings/profile'
import type { Unit } from '@/lib/units'
import { BUTTON_SWATCHES } from '@/features/garments/boys-shirt/trims'
import { buildTechPack } from './build'
import { MAX_EXTRA_COLOURWAYS, toExtra, type SavedColourway } from './colourways'
import { toDataUrl } from './images'

const fileName = (name: string) => `${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'design'}-tech-pack.pdf`

export default function TechPackPage() {
  const { designs, loading, error, refetch } = useDesigns()
  const { fabrics } = useFabrics()
  const { logos } = useLogos()
  const { standards } = useStandards()
  const { versions } = useApprovedVersions()
  const { brandName } = useProfile()
  const [chosen, setChosen] = useState<string | null>(null)
  const [unit, setUnit] = useState<Unit>('cm')
  const [busy, setBusy] = useState(false)
  const [extras, setExtras] = useState<SavedColourway[]>([])
  const [saving, setSaving] = useState(false)
  const FIELD = 'h-11 rounded-xl border border-border bg-surface px-3 text-base text-text'

  const design = designs.find(d => d.id === chosen) ?? null
  const data = useMemo(() => {
    if (!design) return null
    return buildTechPack({
      design,
      fabric: fabrics.find(f => f.id === design.fabric_id) ?? null,
      brand: brandName,
      chart: versions.find(v => v.id === design.size_chart_version_id) ?? null,
      standards,
      logoNames: Object.fromEntries(logos.map(l => [l.id, l.name])),
      unit,
      now: new Date(),
      extraColourways: extras.map(x => toExtra(x, fabrics)),
    })
  }, [design, fabrics, brandName, versions, standards, logos, unit, extras])

  const changed = !!design && JSON.stringify(extras) !== JSON.stringify(design.colourways)

  async function saveExtras() {
    if (!design) return
    setSaving(true)
    try {
      const saved = await saveColourways(design.id, extras)
      if (saved) { toast.success('Colourways saved with this design.'); refetch() }
      else toast.error('Colourways cannot be saved yet: the database needs one small update first. They are still used in the PDF.')
    } catch {
      toast.error('Could not save the colourways. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function download(share = false) {
    if (!design || !data) return
    setBusy(true)
    try {
      const fabric = fabrics.find(f => f.id === design.fabric_id)
      const fabricPictures = Object.fromEntries(await Promise.all(
        [...new Set(extras.map(x => x.fabric_id).filter((id): id is string => !!id))].map(async id => [id, await toDataUrl(fabrics.find(f => f.id === id)?.imageUrl ?? null)] as const),
      ))
      const [thumbnail, fabricPicture, logoPictures] = await Promise.all([
        toDataUrl(design.thumbnail),
        toDataUrl(fabric?.imageUrl ?? null),
        Promise.all(design.placements.map(async p => {
          const logo = logos.find(l => l.id === p.logo_id)
          return [p.logo_id, await toDataUrl(logo?.processedUrl ?? logo?.originalUrl ?? null)] as const
        })),
      ])
      // loaded only now: the PDF library is large and most visits never need it
      const [{ pdf }, { default: TechPackDocument }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('./TechPackDocument'),
      ])
      const blob = await pdf(
        <TechPackDocument data={data} images={{ thumbnail, fabric: fabricPicture, fabrics: { ...fabricPictures, ...(fabric ? { [fabric.id]: fabricPicture } : {}) }, logos: Object.fromEntries(logoPictures) }} />,
      ).toBlob()
      const file = new File([blob], fileName(design.name), { type: 'application/pdf' })
      if (share && navigator.canShare?.({ files: [file] })) {
        // the phone's share sheet lists WhatsApp; the file goes straight into the chat
        await navigator.share({ files: [file], text: `${design.name} tech pack` })
        return
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName(design.name)
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      if (share) {
        // this device cannot share files: the PDF was saved, so open WhatsApp for the message
        window.open(`https://wa.me/?text=${encodeURIComponent(`${design.name} tech pack (PDF attached from my downloads)`)}`, '_blank', 'noopener')
      }
      toast.success(data.open.length
        ? `PDF saved. It still has ${data.open.length} item(s) marked TO BE CONFIRMED.`
        : 'PDF saved.')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast.error('The PDF could not be made. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Tech Pack" subtitle="A factory-ready PDF for each design. Anything not approved is marked TO BE CONFIRMED." />

      {loading && <div className="h-32 animate-pulse rounded-2xl bg-surface-muted" />}
      {error && <LoadError what="your designs" detail={error} onRetry={refetch} />}
      {!loading && !error && designs.length === 0 && (
        <EmptyState icon={FileText} title="No designs yet" description="Save a design in the studio, then come back to make its tech pack." />
      )}

      {designs.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {designs.map(d => (
              <button
                key={d.id}
                type="button"
                onClick={() => { setChosen(d.id); setExtras(d.colourways) }}
                className={`flex min-h-[44px] flex-col gap-2 rounded-2xl border bg-surface p-2 text-left ${d.id === chosen ? 'border-accent' : 'border-border'}`}
              >
                <div className="aspect-square w-full overflow-hidden rounded-xl bg-surface-muted">
                  {d.thumbnail && <img src={d.thumbnail} alt="" className="h-full w-full object-cover" />}
                </div>
                <span className="truncate px-1 text-sm font-medium text-text">{d.name}</span>
              </button>
            ))}
          </div>

          {design && data && (
            <Card className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto font-serif text-lg font-semibold text-text">{design.name}</h2>
                <span className="text-sm text-text-muted">Measurements in</span>
                {(['cm', 'inch'] as const).map(u => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`min-h-[44px] rounded-full border px-4 text-sm ${unit === u ? 'border-accent bg-accent-soft' : 'border-border bg-surface'}`}
                  >
                    {u === 'cm' ? 'cm' : 'inches'}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-text">Colourways</p>
                <p className="text-sm text-text-muted">Colourway 1 is this design as saved. Add more to show the same shirt in another fabric or button colour. Use “Save colourways” to keep them with the design.</p>
                {extras.map((x, i) => (
                  <div key={x.id} className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-text">Colourway {i + 2}</span>
                    <select className={FIELD} aria-label={`Fabric for colourway ${i + 2}`} value={x.fabric_id ?? ''}
                      onChange={e => setExtras(list => list.map(y => (y.id === x.id ? { ...y, fabric_id: e.target.value || null } : y)))}>
                      <option value="">Choose a fabric</option>
                      {fabrics.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                    <select className={FIELD} aria-label={`Buttons for colourway ${i + 2}`} value={x.button_colour ?? ''}
                      onChange={e => setExtras(list => list.map(y => (y.id === x.id ? { ...y, button_colour: e.target.value || null } : y)))}>
                      <option value="">Same buttons as the design</option>
                      {BUTTON_SWATCHES.map(b => <option key={b.hex} value={b.hex}>{b.name} buttons</option>)}
                    </select>
                    <Button type="button" variant="outline" aria-label={`Remove colourway ${i + 2}`}
                      onClick={() => setExtras(list => list.filter(y => y.id !== x.id))}><X size={16} /></Button>
                  </div>
                ))}
                {extras.length < MAX_EXTRA_COLOURWAYS && (
                  <Button type="button" variant="outline" className="self-start"
                    onClick={() => setExtras(list => [...list, { id: crypto.randomUUID(), fabric_id: null, button_colour: null }])}>
                    <Plus size={16} /> Add a colourway
                  </Button>
                )}
                {changed && (
                  <Button type="button" variant="outline" className="self-start" disabled={saving} onClick={saveExtras}>
                    {saving ? 'Saving…' : 'Save colourways'}
                  </Button>
                )}
              </div>

              {data.open.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 size={16} /> Everything in this tech pack is filled in.</p>
              ) : (
                <div className="rounded-xl bg-accent-soft p-3">
                  <p className="flex items-center gap-2 text-sm font-medium text-text">
                    <AlertTriangle size={16} /> {data.open.length} thing(s) are still to be confirmed
                  </p>
                  <ul className="mt-1 list-disc pl-5 text-sm text-text-muted">
                    {data.open.map(item => <li key={item}>{item}</li>)}
                  </ul>
                  <p className="mt-2 text-sm text-text-muted">
                    You can still download the PDF. These items print as TO BE CONFIRMED, never as a guess.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={busy} onClick={() => download()}>
                  {busy ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />}
                  {busy ? 'Making the PDF…' : 'Download tech pack (PDF)'}
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => download(true)}>
                  <MessageCircle size={16} /> Send on WhatsApp
                </Button>
              </div>
              <Link to="/marketing" className="text-sm text-accent underline">Make a picture and caption to share</Link>
            </Card>
          )}
        </div>
      )}
    </>
  )
}
