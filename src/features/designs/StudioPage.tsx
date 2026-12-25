/** The design studio: build a shirt, place logos on it, save it. */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Download, Plus, Save, Shirt, ZoomIn, ZoomOut } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAuth } from '@/app/AuthProvider'
import { cn } from '@/lib/utils'
import { dbErrorMessage } from '@/lib/dbErrors'
import { locate, surfaceAt } from '@/features/garments/surface'
import { DEFAULT_PATCH, patchBox } from '@/features/logos/effects/patch'
import { useFineDetail } from '@/features/logos/effects/useFineDetail'
import { VIEW_SCALE } from '@/features/viewer3d/ShirtModel'
import { DEFAULT_TRIMS, type Trims } from '@/features/garments/boys-shirt/trims'
import { DEFAULT_SELECTION, type ShirtSelection } from '@/features/garments/boys-shirt/config'
import { POSITION_LABELS, abovePocket, pocketAt, startingPlace, type Area, type Position } from '@/features/garments/boys-shirt/placement'
import { useFabrics } from '@/features/fabrics/useFabrics'
import { useLogos } from '@/features/logos/useLogos'
import { getLogoArt, useLogoArt, type LogoArt } from '@/features/logos/logoArt'
import { useReferences } from '@/features/logos/standards/useStandards'
import ShirtViewer from '@/features/viewer3d/ShirtViewer'
import ViewerErrorBoundary from '@/features/viewer3d/ViewerErrorBoundary'
import { useShirtMeshes } from '@/features/viewer3d/useShirtMeshes'
import type { ViewFocus } from '@/features/viewer3d/ShirtScene'
import { HD_SIZE, type CaptureFn } from '@/features/viewer3d/ThumbnailCapture'
import type { ViewerLogo } from '@/features/viewer3d/LogoLayer'
import type { LogoWithUrl } from '@/types/database'
import { loadDesign, saveDesign, type DesignInput } from './designStore'
import { isSmallPicture } from './pictureSize'
import { fileFromDataUrl, saveImageFile, SAVE_MESSAGES } from '@/lib/saveFile'
import { trimColumns, trimsOf } from './placement/schema'
import { fit, offsets, type Box } from './placement/measure'
import {
  DEFAULT_COLOURS, MAX_WIDTH_MM, MIN_WIDTH_MM, type DesignRow, type Placement,
} from './placement/schema'
import ShirtTab from './studio/ShirtTab'
import PlacementEditor from './studio/PlacementEditor'
import LogoPickerDialog from './studio/LogoPickerDialog'
import AdviceTab from '@/features/advisor/AdviceTab'
import DescriptionTab from '@/features/advisor/DescriptionTab'
import type { Tone } from '@/features/advisor/description'
import ColourAdvisor from '@/features/advisor/ColourAdvisor'
import FabricAdvisor from '@/features/advisor/FabricAdvisor'
import { sameLook, withLook, withMainColour, type Look } from '@/features/advisor/looks'
import { logoColours } from '@/features/advisor/pictures'
import type { PocketChart } from '@/features/advisor/rules'
import { useApprovedVersions } from '@/features/sizing/chartStore'
import { linkStatus, pocketPointsMissing, versionLabel } from '@/features/sizing/link'
import { shirtStyleSchema, withStyle, type ShirtStyle } from '@/features/advisor/fabric'
import LogoAdvisor from '@/features/advisor/LogoAdvisor'
import type { OptionChanges } from '@/features/advisor/options'
import { recolour } from '@/features/logos/recolour'

interface Draft {
  name: string
  /** undefined = new design, nothing chosen yet */
  fabricId: string | null | undefined
  shirt: ShirtSelection
  placements: Placement[]
  trims: Trims
  /** the product description, as edited ('' = none) */
  description: string
  descriptionTone: Tone | null
  /** the approved size chart version this design uses */
  sizeChartVersionId: string | null
}

const NEW_DRAFT: Draft = {
  name: '', fabricId: undefined, shirt: DEFAULT_SELECTION, placements: [], trims: DEFAULT_TRIMS,
  description: '', descriptionTone: null, sizeChartVersionId: null,
}

const toDraft = (row: DesignRow): Draft => ({
  name: row.name,
  fabricId: row.fabric_id,
  shirt: { sleeve: row.sleeve, collar: row.collar },
  placements: row.placements,
  trims: trimsOf(row),
  description: row.description ?? '',
  descriptionTone: row.description_tone,
  sizeChartVersionId: row.size_chart_version_id,
})

/** sent by the fabric advisor's "Try on the shirt" */
const suggestedSchema = z.object({ fabricId: z.string(), style: shirtStyleSchema })

function newDraft(state: unknown): Draft {
  const suggested = suggestedSchema.safeParse(state)
  if (!suggested.success) return NEW_DRAFT
  const { fabricId, style } = suggested.data
  return { ...NEW_DRAFT, fabricId, ...withStyle(NEW_DRAFT.trims, style) }
}

const Skeleton = () => <div className="h-[60vh] animate-pulse rounded-2xl bg-surface-muted" />

export default function StudioPage() {
  const { id } = useParams()
  // The studio stays open when a new design gets its id on first save,
  // so only the id it was opened with decides what to load.
  const [openedId] = useState(id === 'new' ? null : id!)
  const { state } = useLocation()
  const [initial, setInitial] = useState<Draft | null>(() => (openedId ? null : newDraft(state)))
  const [failure, setFailure] = useState<string | null>(null)
  // an older design whose saved picture is small: Save stays available so the picture can be refreshed
  const [oldPicture, setOldPicture] = useState(false)

  useEffect(() => {
    if (!openedId) return
    let cancelled = false
    loadDesign(openedId).then(
      row => {
        if (cancelled) return
        if (row) { setInitial(toDraft(row)); isSmallPicture(row.thumbnail).then(small => { if (!cancelled) setOldPicture(small) }) }
        else setFailure('This design no longer exists.')
      },
      err => { if (!cancelled) setFailure(dbErrorMessage(err, 'Could not open this design.')) },
    )
    return () => { cancelled = true }
  }, [openedId])

  if (failure) {
    return (
      <EmptyState
        icon={Shirt}
        title="Could not open the design"
        description={failure}
        action={<Button asChild><Link to="/designs">Back to My Designs</Link></Button>}
      />
    )
  }
  if (!initial) return <Skeleton />

  return (
    <div className="relative min-h-[60vh]">
      <ViewerErrorBoundary>
        <Suspense fallback={<Skeleton />}>
          <Studio initialId={openedId} initial={initial} oldPicture={oldPicture} />
        </Suspense>
      </ViewerErrorBoundary>
    </div>
  )
}

function Studio({ initialId, initial, oldPicture }: { initialId: string | null; initial: Draft; oldPicture: boolean }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { fabrics, loading: fabricsLoading } = useFabrics()
  const { logos, loading: logosLoading } = useLogos()
  const { references } = useReferences()

  const [designId, setDesignId] = useState(initialId)
  const [draft, setDraft] = useState(initial)
  const [saved, setSaved] = useState(() => JSON.stringify(initial))
  const countOnFile = useRef(initial.trims.buttonCount !== null)
  const [saving, setSaving] = useState(false)
  const [refreshed, setRefreshed] = useState(false)
  const pictureOld = oldPicture && !refreshed
  const [tab, setTab] = useState<'shirt' | 'logos' | 'advice' | 'describe'>('shirt')
  const [selectedId, setSelectedId] = useState<string | null>(initial.placements[0]?.id ?? null)
  const [picking, setPicking] = useState(false)
  const [focus, setFocus] = useState<ViewFocus | null>(null)
  const captureRef = useRef<CaptureFn | null>(null)
  const [closeUp, setCloseUp] = useState(false)
  /** an advisor option shown on the shirt but not applied */
  const [preview, setPreview] = useState<{ placementId: string; id: string; changes: OptionChanges } | null>(null)
  /** a suggested shirt style or colour look shown but not applied, for one fabric */
  const [trial, setTrial] = useState<{ fabricId: string; style?: ShirtStyle; look?: Look } | null>(null)
  /** whether a colour look may repaint the logos: off unless ticked */
  const [changeLogo, setChangeLogo] = useState(false)
  const [askColours, setAskColours] = useState(false)

  const { frames } = useShirtMeshes(draft.shirt.sleeve, draft.trims)
  const art = useLogoArt(logos, draft.placements.map(p => p.logo_id))
  const approved = useApprovedVersions()
  const chartLink = linkStatus(draft.sizeChartVersionId, approved.versions)
  const linkedChart = approved.versions.find(v => v.id === draft.sizeChartVersionId) ?? null
  const pocketChart: PocketChart = linkedChart
    ? { linked: true, label: versionLabel(linkedChart), missing: pocketPointsMissing(linkedChart) }
    : { linked: false }
  const chartLoading = approved.loading
  const chooseChart = (id: string | null) => setDraft(d => ({ ...d, sizeChartVersionId: id }))

  const fabricId = draft.fabricId === undefined ? fabrics[0]?.id ?? null : draft.fabricId
  const fabric = fabrics.find(f => f.id === fabricId) ?? null
  const selected = draft.placements.find(p => p.id === selectedId) ?? null
  /** the logo as it will be made, with any colour changes */
  const artOf = (p: Placement) => {
    const loaded = art.get(p.logo_id)
    return loaded && loaded !== 'error' ? recolour(loaded, p.colour_swaps) : loaded
  }
  const selectedArt = selected ? artOf(selected) : undefined
  const originalArt = selected ? art.get(selected.logo_id) : undefined
  // leaving the Logos tab or picking another logo ends the preview
  const showing = tab === 'logos' && preview?.placementId === selectedId ? preview : null
  const showingTrial = tab === 'advice' && trial?.fabricId === fabricId ? trial : null
  const showingStyle = showingTrial?.style ?? null
  const showingLook = showingTrial?.look ?? null
  const previewing = !!showing || !!showingTrial
  const onShirt = showingStyle ? withStyle(draft.trims, showingStyle)
    : showingLook ? { shirt: draft.shirt, trims: withLook(draft.trims, showingLook) }
      : draft
  const logoTint = changeLogo ? showingLook?.logo ?? null : null

  /** the logo placement with its main colour changed */
  const tinted = (p: Placement, hex: string): Placement => {
    const original = art.get(p.logo_id)
    return original && original !== 'error'
      ? { ...p, colour_swaps: withMainColour(p.colour_swaps, logoColours(original).colours, hex) }
      : p
  }
  const selectedInLibrary = !!selected && logos.some(l => l.id === selected.logo_id)

  const dirty = JSON.stringify(draft) !== saved
  const dirtyRef = useRef(dirty)
  useEffect(() => { dirtyRef.current = dirty }, [dirty])

  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirtyRef.current && currentLocation.pathname !== nextLocation.pathname)

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const aspectOf = (p: Placement) => {
    const loaded = art.get(p.logo_id)
    return loaded && loaded !== 'error' ? loaded.aspect : p.aspect
  }
  const boxOf = (p: Placement): Box => ({
    x_mm: p.x_mm,
    y_mm: p.y_mm,
    width_mm: p.width_mm,
    height_mm: p.width_mm / aspectOf(p),
    rotation_deg: p.rotation_deg,
  })

  /** what is actually on the shirt: the patch around the logo, or the logo */
  const outerOf = (p: Placement): Box => {
    if (p.method !== 'woven_patch') return boxOf(p)
    const loaded = art.get(p.logo_id)
    const reach = loaded && loaded !== 'error' ? loaded.reach : Math.hypot(1, 1 / p.aspect) / 2
    return patchBox(boxOf(p), p.patch, reach)
  }

  const viewerLogos = useMemo<ViewerLogo[]>(
    () => draft.placements.flatMap(placed => {
      let p = showing?.placementId === placed.id ? { ...placed, ...showing.changes } : placed
      const original = art.get(p.logo_id)
      if (logoTint && original && original !== 'error') {
        p = { ...p, colour_swaps: withMainColour(p.colour_swaps, logoColours(original).colours, logoTint) }
      }
      const loaded = original && original !== 'error' ? recolour(original, p.colour_swaps) : original
      // a logo removed from the library is no longer drawn
      if (!loaded || loaded === 'error' || !logos.some(l => l.id === p.logo_id)) return []
      const box = {
        x_mm: p.x_mm, y_mm: p.y_mm, rotation_deg: p.rotation_deg,
        width_mm: p.width_mm, height_mm: p.width_mm / loaded.aspect,
      }
      const outer = p.method === 'woven_patch' ? patchBox(box, p.patch, loaded.reach) : box
      return [{
        id: p.id, area: p.area, box, outer, art: loaded,
        method: p.method, colourCount: p.colour_count, patch: p.patch,
      }]
    }),
    [draft.placements, art, logos, showing, logoTint],
  )

  const fineDetail = useFineDetail(
    selected?.method === 'embroidery' && selectedArt && selectedArt !== 'error' ? selectedArt : null,
    selected?.colour_count ?? DEFAULT_COLOURS,
    selected?.width_mm ?? 0,
  )

  const patch = (id: string, changes: Partial<Placement>) =>
    setDraft(d => ({ ...d, placements: d.placements.map(p => (p.id === id ? { ...p, ...changes } : p)) }))

  /** Turns the shirt so the given spot faces the viewer, or zooms right onto it. */
  function lookAt(area: Area, x: number, y: number, zoomMm?: number) {
    const { pieces } = frames[area]
    const piece = pieces.find(candidate => locate(candidate, x, y)) ?? pieces[0]
    const { position, normal } = surfaceAt(piece, x, y)
    const [nx, , nz] = normal
    const facing = area === 'front' ? { x: x / 400, z: 1 }
      : area === 'back' ? { x: 0, z: -1 }
        : { x: nx, z: nz }
    const close = zoomMm === undefined ? undefined : {
      target: position.map(v => v * VIEW_SCALE) as [number, number, number],
      normal,
      size: (zoomMm / 1000) * VIEW_SCALE,
    }
    setFocus(f => ({ ...facing, close, key: (f?.key ?? 0) + 1 }))
  }

  /** the longest side of what is on the shirt */
  const spanOf = (p: Placement) => Math.max(outerOf(p).width_mm, outerOf(p).height_mm)

  function toggleCloseUp() {
    if (!selected) return
    setCloseUp(!closeUp)
    lookAt(selected.area, selected.x_mm, selected.y_mm, closeUp ? undefined : spanOf(selected))
  }

  function choosePosition(placement: Placement, position: Position) {
    if (position === 'custom') { patch(placement.id, { position }); return }
    const place = startingPlace(position, frames)
    patch(placement.id, { position, area: place.area, x_mm: place.x, y_mm: place.y })
    lookAt(place.area, place.x, place.y, closeUp ? spanOf(placement) : undefined)
  }

  /** moves a chest logo onto its pocket or just above it; its size stays */
  function choosePocketSpot(placement: Placement, where: 'on' | 'above') {
    if (placement.position === 'custom') return
    const place = where === 'on' ? startingPlace(placement.position, frames) : abovePocket(placement.position, frames)
    if (!place) return
    patch(placement.id, { area: place.area, x_mm: place.x, y_mm: place.y })
    lookAt(place.area, place.x, place.y, closeUp ? spanOf(placement) : undefined)
  }

  function lookAtTrim(what: 'buttons' | 'pocket') {
    setCloseUp(false)
    if (what === 'buttons') {
      lookAt('front', 0, frames.front.highPointY(1) + 260, 90)
      return
    }
    const pocket = startingPlace('left_chest', frames)
    lookAt('front', pocket.x, pocket.y - 20, 170)
  }

  function select(id: string) {
    setSelectedId(id)
    setTab('logos')
  }

  async function addLogo(logo: LogoWithUrl) {
    setPicking(false)
    let loaded: LogoArt
    try {
      loaded = await getLogoArt(logo)
    } catch {
      toast.error('Could not open this logo. Please try again.')
      return
    }
    const order = ['left_chest', 'back_yoke', 'right_chest', 'left_sleeve', 'right_sleeve', 'centre_chest'] as const
    const position = order.find(o => !draft.placements.some(p => p.position === o)) ?? 'left_chest'
    const place = startingPlace(position, frames)
    // the starting size is the logo's longest side
    const width = Math.round(loaded.aspect >= 1 ? place.sizeMm : place.sizeMm * loaded.aspect)
    const placement: Placement = {
      // not crypto.randomUUID: it is missing when a phone opens the app over plain http
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      logo_id: logo.id,
      position,
      area: place.area,
      x_mm: place.x,
      y_mm: place.y,
      width_mm: Math.min(MAX_WIDTH_MM, Math.max(MIN_WIDTH_MM, width)),
      aspect: loaded.aspect,
      rotation_deg: 0,
      method: null,
      colour_swaps: [],
      colour_count: DEFAULT_COLOURS,
      patch: DEFAULT_PATCH,
      model_version: 1,
    }
    setDraft(d => ({ ...d, placements: [...d.placements, placement] }))
    setSelectedId(placement.id)
    setCloseUp(false)
    lookAt(place.area, place.x, place.y)
  }

  function remove(id: string) {
    const rest = draft.placements.filter(p => p.id !== id)
    setDraft(d => ({ ...d, placements: rest }))
    setSelectedId(rest[0]?.id ?? null)
    if (closeUp) {
      setCloseUp(false)
      setFocus(f => ({ x: 0, z: 1, key: (f?.key ?? 0) + 1 }))
    }
  }

  /** A sharp picture of the shirt as designed (2048 px), saved to the phone or computer. */
  async function saveHdPicture() {
    const picture = captureRef.current?.(HD_SIZE)
    if (!picture) { toast.error('The shirt is not ready yet. Try again in a moment.'); return }
    const file = await fileFromDataUrl(picture, `${(draft.name.trim() || 'design').replace(/[^\w-]+/g, '-')}-HD.jpg`)
    const result = await saveImageFile(file)
    if (result === 'failed') toast.error(SAVE_MESSAGES.failed); else if (result !== 'cancelled') toast.success(SAVE_MESSAGES[result].replace('Picture saved.', 'HD picture saved.'))
  }

  async function save() {
    if (!user) return
    setSaving(true)
    const next: Draft = {
      ...draft,
      name: draft.name.trim() || 'Untitled design',
      fabricId,
      placements: draft.placements.map(p => ({ ...p, aspect: aspectOf(p) })),
    }
    try {
      const input: DesignInput = {
        name: next.name,
        fabric_id: fabricId,
        sleeve: next.shirt.sleeve,
        collar: next.shirt.collar,
        placements: next.placements,
        ...trimColumns(next.trims, countOnFile.current),
        description: next.description.trim() || null,
        description_tone: next.description.trim() ? next.descriptionTone : null,
        size_chart_version_id: next.sizeChartVersionId,
        thumbnail: captureRef.current?.() ?? null,
      }
      const row = await saveDesign(user.id, designId, input)
      countOnFile.current = row.button_count !== null && row.button_count !== undefined
      // keep anything edited while the save was on its way
      setDraft(current => (current === draft ? next : current))
      setSaved(JSON.stringify(next))
      setRefreshed(true)
      toast.success('Design saved.')
      if (!designId) {
        setDesignId(row.id)
        dirtyRef.current = false
        navigate(`/designs/${row.id}`, { replace: true })
      }
    } catch (err) {
      toast.error(dbErrorMessage(err, 'Could not save the design.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="-mx-4 -mt-8 flex flex-col gap-3 sm:-mx-8">
      <div className="flex items-center gap-2 px-4 pt-3 sm:px-8">
        <Link
          to="/designs"
          aria-label="Back to My Designs"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface"
        >
          <ArrowLeft size={18} />
        </Link>
        <input
          value={draft.name}
          onChange={e => setDraft(d => ({ ...d, name: e.target.value }))}
          placeholder="Name this design"
          aria-label="Design name"
          maxLength={120}
          className="h-11 min-w-0 flex-1 rounded-xl border border-transparent bg-transparent px-3 font-heading text-lg font-semibold text-text outline-none hover:border-border focus:border-accent"
        />
        <Button type="button" variant="outline" className="px-3" onClick={saveHdPicture} aria-label="Save HD picture of the shirt" title="Save HD picture">
          <Download size={16} /> <span className="hidden sm:inline">HD picture</span>
        </Button>
        <Button type="button" onClick={save} disabled={saving || fabricsLoading || previewing || (!dirty && designId !== null && !pictureOld)}>
          <Save size={16} /> {saving ? 'Saving…' : previewing ? 'Previewing' : dirty || !designId ? 'Save' : pictureOld ? 'Update picture' : 'Saved'}
        </Button>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row">
        {/* on phones the shirt stays in view while the controls scroll under it */}
        <div className="sticky top-0 z-20 bg-background lg:static lg:min-w-0 lg:flex-1">
          <ShirtViewer
            onFullView={() => setCloseUp(false)}
            fabric={fabric}
            selection={onShirt.shirt}
            trims={onShirt.trims}
            focus={focus}
            captureRef={captureRef}
            logos={{
              items: viewerLogos,
              selectedId: tab === 'logos' ? selectedId : null,
              onSelect: select,
              onMove: (id, area, x, y) => {
                setPreview(null)
                patch(id, { area, x_mm: x, y_mm: y, position: 'custom' })
              },
            }}
            className="h-[52dvh] w-full rounded-none lg:h-[calc(100dvh-6rem)] lg:rounded-r-2xl"
            overlay={({ fullscreen }) => (
              <>
                {previewing && (
                  <p className="pointer-events-none absolute left-3 top-16 z-10 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold text-text">
                    Preview — not applied
                  </p>
                )}
                {selected && selectedInLibrary && (
                  // small, in the top corner under the full-screen button, so it never sits on the shirt
                  <button
                    type="button"
                    onClick={toggleCloseUp}
                    aria-label={closeUp ? 'Back to the full shirt' : 'Close-up of the selected logo'}
                    style={{
                      top: `calc(${fullscreen ? '4.25rem' : '4rem'} + env(safe-area-inset-top))`,
                      right: 'max(0.75rem, env(safe-area-inset-right))',
                    }}
                    className="absolute z-20 flex w-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-border bg-surface/90 py-1.5 text-[10px] font-medium leading-tight text-text shadow-sm"
                  >
                    {closeUp ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
                    {closeUp ? 'Full shirt' : 'Close-up'}
                  </button>
                )}
              </>
            )}
          />
        </div>

        <div className="flex flex-col gap-4 px-4 pb-6 sm:px-8 lg:h-[calc(100dvh-6rem)] lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:px-0 lg:pr-4">
          <div className="flex shrink-0 gap-1 rounded-full bg-surface-muted p-1" role="tablist">
            {(['shirt', 'logos', 'advice', 'describe'] as const).map(t => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  'min-h-[44px] flex-1 rounded-full text-sm font-medium transition-colors',
                  tab === t ? 'bg-surface text-text shadow-sm' : 'text-text-muted',
                )}
              >
                {t === 'shirt' ? 'Shirt' : t === 'advice' ? 'Advice' : t === 'describe' ? 'Describe'
                  : `Logos${draft.placements.length ? ` (${draft.placements.length})` : ''}`}
              </button>
            ))}
          </div>

          {tab === 'shirt' ? (
            <ShirtTab
              shirt={draft.shirt}
              onShirt={shirt => setDraft(d => ({ ...d, shirt }))}
              fabrics={fabrics}
              fabricsLoading={fabricsLoading}
              fabricId={fabricId}
              onFabric={next => setDraft(d => ({ ...d, fabricId: next }))}
              trims={draft.trims}
              onTrims={trims => setDraft(d => ({ ...d, trims }))}
              onLook={lookAtTrim}
              onSuggestColours={() => { setAskColours(true); setTab('advice') }}
              charts={{
                versions: approved.versions, loading: approved.loading, error: approved.error,
                linkedId: draft.sizeChartVersionId, link: chartLink, onChoose: chooseChart,
              }}
            />
          ) : tab === 'describe' ? (
            <DescriptionTab
              shirt={draft.shirt}
              trims={draft.trims}
              fabric={fabric}
              placements={draft.placements}
              description={draft.description}
              tone={draft.descriptionTone}
              onChange={(description, descriptionTone) => setDraft(d => ({ ...d, description, descriptionTone }))}
            />
          ) : tab === 'advice' ? (
            <div className="flex flex-col gap-4">
              {fabric && (
                <FabricAdvisor
                  key={`fabric-${fabric.id}`}
                  fabric={fabric}
                  fabrics={fabrics}
                  styleActions={style => {
                    const suggested = shirtStyleSchema.parse(style) // without the reason
                    const on = JSON.stringify(showingStyle) === JSON.stringify(suggested)
                    return (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          type="button"
                          onClick={() => {
                            setTrial(on ? null : { fabricId: fabric.id, style: suggested })
                            setCloseUp(false)
                            setFocus(f => ({ x: 0, z: 1, key: (f?.key ?? 0) + 1 }))
                          }}
                        >
                          {on ? 'Stop preview' : 'Preview'}
                        </Button>
                        <Button
                          type="button"
                          className="flex-1"
                          onClick={() => {
                            setTrial(null)
                            setDraft(d => ({ ...d, ...withStyle(d.trims, style) }))
                            toast.success('Applied. Remember to save the design.')
                          }}
                        >
                          Apply
                        </Button>
                      </div>
                    )
                  }}
                />
              )}
              {fabric && (
                <ColourAdvisor
                  key={`colours-${fabric.id}`}
                  fabric={fabric}
                  logo={logos.find(l => draft.placements.some(p => p.logo_id === l.id)) ?? null}
                  shirt={draft.shirt}
                  trims={draft.trims}
                  changeLogo={changeLogo}
                  onChangeLogo={setChangeLogo}
                  previewing={showingLook}
                  onPreview={look => {
                    setTrial(look && { fabricId: fabric.id, look })
                    setCloseUp(false)
                    // close on the buttons, unless the logo is changing too
                    if (look && !(changeLogo && draft.placements.length)) lookAtTrim('buttons')
                    else setFocus(f => ({ x: 0, z: 1, key: (f?.key ?? 0) + 1 }))
                  }}
                  onApply={look => {
                    if (sameLook(showingLook, look)) setFocus(f => ({ x: 0, z: 1, key: (f?.key ?? 0) + 1 }))
                    setTrial(null)
                    setDraft(d => ({
                      ...d,
                      trims: withLook(d.trims, look),
                      placements: changeLogo ? d.placements.map(p => tinted(p, look.logo)) : d.placements,
                    }))
                    toast.success('Applied. Remember to save the design.')
                  }}
                  autoStart={askColours}
                  onStarted={() => setAskColours(false)}
                />
              )}
              <AdviceTab
                designName={draft.name}
                fabric={fabric}
                placements={draft.placements}
                trims={draft.trims}
                chartLink={chartLoading ? null : chartLink}
                pocketChart={chartLoading ? null : pocketChart}
                onChooseChart={() => { setTab('shirt'); requestAnimationFrame(() => document.getElementById('size-chart-picker')?.scrollIntoView({ block: 'center' })) }}
                onSwitchChart={() => {
                  if (chartLink.state !== 'newer') return
                  chooseChart(chartLink.newestId)
                  toast.success(`Switched to ${chartLink.newestLabel}. Remember to save the design.`)
                }}
                logos={logos}
                artOf={artOf}
                frames={frames}
                outerOf={outerOf}
                onWidth={(placementId, width_mm) => patch(placementId, {
                  width_mm: Math.min(MAX_WIDTH_MM, Math.max(MIN_WIDTH_MM, width_mm)),
                })}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                {draft.placements.map(p => {
                  const logo = logos.find(l => l.id === p.logo_id)
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={p.id === selectedId}
                      onClick={() => {
                        setSelectedId(p.id)
                        lookAt(p.area, p.x_mm, p.y_mm, closeUp ? spanOf(p) : undefined)
                      }}
                      className={cn(
                        'flex min-h-[44px] items-center gap-2 rounded-xl border px-2 py-1 text-left',
                        p.id === selectedId ? 'border-accent bg-accent-soft' : 'border-border bg-surface',
                      )}
                    >
                      {logo && (
                        <img src={logo.processedUrl ?? logo.originalUrl ?? ''} alt="" className="h-8 w-8 object-contain" />
                      )}
                      <span className="text-xs">
                        <span className="block font-semibold">
                          {logo?.name ?? (logosLoading ? 'Loading…' : 'Deleted logo')}
                        </span>
                        <span className="block text-text-muted">{POSITION_LABELS[p.position]}</span>
                      </span>
                    </button>
                  )
                })}
                <Button variant="outline" type="button" onClick={() => setPicking(true)}>
                  <Plus size={16} /> Add logo
                </Button>
              </div>

              {!selected && <p className="text-sm text-text-muted">Add a logo to place it on the shirt.</p>}

              {selected && !logosLoading && !selectedInLibrary && (
                <div className="flex flex-col gap-3 rounded-xl bg-accent-soft p-4 text-sm">
                  This logo is not in your library (deleted, or it could not be loaded), so it cannot be shown.
                  <Button variant="outline" type="button" onClick={() => remove(selected.id)}>Remove it</Button>
                </div>
              )}

              {selected && selectedArt === 'error' && (
                <p className="rounded-xl bg-accent-soft p-4 text-sm">
                  The logo picture could not be loaded. Check your connection and reopen the design.
                </p>
              )}

              {selected && selectedInLibrary && originalArt && originalArt !== 'error' && (
                <LogoAdvisor
                  key={selected.id}
                  placement={selected}
                  logo={logos.find(l => l.id === selected.logo_id)!}
                  art={originalArt}
                  fabric={fabric}
                  shirt={draft.shirt}
                  trims={draft.trims}
                  frames={frames}
                  previewId={showing?.id ?? null}
                  onPreview={option => {
                    setPreview(option && { placementId: selected.id, ...option })
                    if (!option) return
                    const { area, x_mm, y_mm } = option.changes
                    setCloseUp(false)
                    lookAt(area, x_mm, y_mm)
                  }}
                  onApply={changes => {
                    setPreview(null)
                    patch(selected.id, changes)
                    lookAt(changes.area, changes.x_mm, changes.y_mm)
                  }}
                />
              )}

              {selected && selectedInLibrary && selectedArt !== 'error' && (
                <PlacementEditor
                  placement={selected}
                  heightMm={boxOf(selected).height_mm}
                  outer={outerOf(selected)}
                  art={selectedArt ?? null}
                  fineDetail={fineDetail}
                  offsets={offsets(frames[selected.area], outerOf(selected), references)}
                  fit={fit(frames[selected.area], outerOf(selected))}
                  hasBackground={!!selectedArt && selectedArt.opaque}
                  onPosition={position => choosePosition(selected, position)}
                  onPocketSpot={pocketAt(selected.position, frames)
                    ? where => choosePocketSpot(selected, where)
                    : null}
                  onChange={changes => patch(selected.id, changes)}
                  onRemove={() => remove(selected.id)}
                />
              )}
            </div>
          )}
        </div>
      </div>

      <LogoPickerDialog
        open={picking}
        logos={logos}
        loading={logosLoading}
        onClose={() => setPicking(false)}
        onPick={addLogo}
      />

      <Dialog open={blocker.state === 'blocked'} onOpenChange={o => { if (!o) blocker.reset?.() }}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Leave without saving?</DialogTitle>
            <DialogDescription>Your latest changes to this design will be lost.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-3">
            <Button variant="outline" type="button" onClick={() => blocker.reset?.()}>Keep editing</Button>
            <Button type="button" className="flex-1" onClick={() => blocker.proceed?.()}>Leave</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
