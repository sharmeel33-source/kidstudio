/** One size chart: its versions, the table, grading, paste, warnings and approval. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useBlocker, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Camera, ClipboardPaste, CopyPlus, Minus, Plus, Save, Send, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAuth } from '@/app/AuthProvider'
import { dbErrorMessage } from '@/lib/dbErrors'
import { formatLength } from '@/lib/units'
import { Pill, SectionTitle } from '@/features/designs/studio/controls'
import ChartTable from './ChartTable'
import {
  deleteDraft, loadChart, newDraftFrom, renameChart, saveAcknowledged, saveDraft, setStatus,
} from './chartStore'
import {
  addPoint, addSize, applyRows, movePoint, removePoint, removeSize, renameSize, setGrading, setValue,
  updatePoint, valuesInSize,
} from './edit'
import { cellValue, describeTrace } from './grading'
import GradingDialog from './GradingDialog'
import IssuesPanel from './IssuesPanel'
import PasteDialog from './PasteDialog'
import ChartPhotoDialog from './ChartPhotoDialog'
import StandardsPanel from './StandardsPanel'
import { useStandards } from '@/features/logos/standards/useStandards'
import PointsEditor from './PointsEditor'
import { MAX_SIZES, MIN_SIZES, type ChartContent, type ChartRow, type VersionRow } from './schema'
import { useUnit } from './useUnit'
import { ackKeyOf, approvalBlockers, chartIssues, type Issue } from './validate'
import VersionsPanel from './VersionsPanel'
import { isEditable, STATUS_LABELS } from './versions'

const contentOf = ({ sizes, points, measurements, grading, acknowledged }: VersionRow): ChartContent =>
  ({ sizes, points, measurements, grading, acknowledged })

export default function SizeChartPage() {
  const { chartId = '' } = useParams()
  const [state, setState] = useState<'loading' | 'missing' | 'error' | 'ready'>('loading')
  const [chart, setChart] = useState<ChartRow | null>(null)
  const { user } = useAuth()
  const [versions, setVersions] = useState<VersionRow[]>([])
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [content, setContent] = useState<ChartContent | null>(null)
  const [saved, setSaved] = useState('')
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [unit, setUnit] = useUnit()
  const standards = useStandards()
  const [selected, setSelected] = useState<{ pointId: string; sizeId: string } | null>(null)
  const [grading, setGradingFor] = useState<string | null>(null)
  const [pasting, setPasting] = useState(false)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const [editingPoints, setEditingPoints] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [approving, setApproving] = useState(false)
  const version = versions.find(v => v.id === viewingId) ?? null

  function open(v: VersionRow) {
    setViewingId(v.id)
    setContent(contentOf(v))
    setSaved(JSON.stringify(contentOf(v)))
    setSelected(null)
  }

  /** a version changed in the database: keep the list and the open version in step */
  function replaced(row: VersionRow) {
    setVersions(vs => vs.map(v => (v.id === row.id ? row : v)))
    if (row.id === viewingId) {
      setContent(contentOf(row))
      setSaved(JSON.stringify(contentOf(row)))
    }
  }

  useEffect(() => {
    let cancelled = false
    loadChart(chartId).then(found => {
      if (cancelled) return
      if (!found) { setState('missing'); return }
      // the draft if there is one, else the newest version
      const current = found.versions.find(v => v.status === 'draft') ?? found.versions[0] ?? null
      setChart(found.chart)
      setName(found.chart.name)
      setVersions(found.versions)
      if (current) {
        setViewingId(current.id)
        setContent(contentOf(current))
        setSaved(JSON.stringify(contentOf(current)))
      }
      setState('ready')
    }).catch(() => { if (!cancelled) setState('error') })
    return () => { cancelled = true }
  }, [chartId])

  const dirty = (!!content && JSON.stringify(content) !== saved) || (!!chart && name.trim() !== chart.name)
  const dirtyRef = useRef(dirty)
  useEffect(() => { dirtyRef.current = dirty }, [dirty])
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirtyRef.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const issues = useMemo(() => (content ? chartIssues(content, unit) : []), [content, unit])
  const blockers = useMemo(() => (content ? approvalBlockers(content) : null), [content])

  if (state === 'loading') return <div className="h-[60vh] animate-pulse rounded-2xl bg-surface-muted" />
  if (state !== 'ready' || !chart || !version || !content) {
    return (
      <Card className="p-6 text-sm text-text">
        {state === 'missing' ? 'This size chart was not found.' : 'The size chart could not be loaded. Check your connection, or run the newest SQL file.'}
        {' '}<Link to="/sizes" className="text-accent underline">Back to size charts</Link>
      </Card>
    )
  }

  const editable = isEditable(version.status)
  const change = (next: ChartContent) => setContent(next)
  const contentDirty = JSON.stringify(content) !== saved
  const draft = versions.find(v => v.status === 'draft') ?? null
  const newest = Math.max(...versions.map(v => v.version))

  /** Saves the name and, for a draft, its content. Returns false if it failed. */
  async function save(quiet = false): Promise<boolean> {
    if (!content || !version || !chart) return false
    setSaving(true)
    try {
      if (name.trim() && name.trim() !== chart.name) {
        await renameChart(chart.id, name)
        setChart({ ...chart, name: name.trim() })
      }
      if (editable && contentDirty) replaced(await saveDraft(version.id, content))
      if (!quiet) toast.success('Size chart saved.')
      return true
    } catch (err) {
      toast.error(dbErrorMessage(err, 'Could not save the size chart.'))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true)
    try {
      await action()
    } catch (err) {
      toast.error(dbErrorMessage(err, failure))
    } finally {
      setBusy(false)
    }
  }

  const propose = () => run(async () => {
    if (dirty && !(await save(true))) return
    replaced(await setStatus(version.id, 'proposed'))
    toast.success('Proposed for approval. The chart is locked while it waits.')
  }, 'Could not propose the chart.')

  const backToDraft = () => run(async () => {
    replaced(await setStatus(version.id, 'draft'))
    toast.success('Back to draft: you can edit it again.')
  }, 'Could not move the chart back to draft.')

  const approve = () => run(async () => {
    replaced(await setStatus(version.id, 'approved'))
    setApproving(false)
    toast.success(`Version ${version.version} approved. It can no longer change.`)
  }, 'Could not approve the chart.')

  const makeNewVersion = () => run(async () => {
    if (!user) return
    if (draft) { open(draft); return }
    const row = await newDraftFrom(user.id, version, newest)
    setVersions(vs => [row, ...vs])
    open(row)
    toast.success(`Version ${row.version} made as a draft, copied from version ${version.version}.`)
  }, 'Could not make a new version.')

  const discardDraft = () => run(async () => {
    if (!window.confirm(`Throw away draft version ${version.version}? Its changes are lost.`)) return
    await deleteDraft(version.id)
    const rest = versions.filter(v => v.id !== version.id)
    setVersions(rest)
    open(rest[0])
    toast.success('Draft thrown away.')
  }, 'Could not throw away the draft.')

  const ticks = version.status === 'approved' ? null : {
    isTicked: (issue: Issue) => {
      const key = ackKeyOf(content, issue.id)
      return !!key && content.acknowledged.includes(key)
    },
    onTick: (issue: Issue, seen: boolean) => {
      const key = ackKeyOf(content, issue.id)
      if (!key) return
      const acknowledged = seen
        ? [...new Set([...content.acknowledged, key])]
        : content.acknowledged.filter(k => k !== key)
      // a draft saves ticks with everything else; a proposed chart saves them at once
      if (editable) change({ ...content, acknowledged })
      else run(async () => { replaced(await saveAcknowledged(version.id, acknowledged)) }, 'Could not save the tick.')
    },
  }

  const picked = selected && content.points.find(p => p.id === selected.pointId)
  const pickedSize = selected && content.sizes.find(s => s.id === selected.sizeId)
  const pickedCell = picked && pickedSize ? cellValue(content, picked.id, pickedSize.id) : null
  const show = (cm: number) => `${formatLength(cm, unit)} ${unit === 'cm' ? 'cm' : 'in'}`

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/sizes"
          aria-label="Back to size charts"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface"
        >
          <ArrowLeft size={18} />
        </Link>
        <input
          aria-label="Chart name"
          className="h-11 min-w-0 flex-1 rounded-xl border border-transparent bg-transparent px-2 text-xl font-semibold text-text outline-none focus:border-border sm:text-2xl"
          style={{ fontFamily: 'var(--font-heading)' }}
          value={name}
          maxLength={80}
          onChange={e => setName(e.target.value)}
        />
        <span className="rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-text-muted">
          {STATUS_LABELS[version.status]} · version {version.version}
        </span>
        <Button type="button" disabled={saving || !dirty || !name.trim()} onClick={() => save()}>
          <Save size={16} /> {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>

      <Card className="flex flex-col gap-3 p-4">
        {version.status === 'draft' && (
          <>
            <p className="text-sm text-text">
              <span className="font-semibold">Draft.</span> Edit freely. When the values are complete, propose it for
              approval: it is then locked while it waits.
            </p>
            {blockers && blockers.blocking.length > 0 && (
              <p className="text-sm text-text-muted">Fix {blockers.blocking.length} warning(s) marked ✕ below before proposing.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={busy || saving || !blockers || blockers.blocking.length > 0} onClick={propose}>
                <Send size={16} /> {dirty ? 'Save and propose' : 'Propose for approval'}
              </Button>
              {versions.length > 1 && (
                <Button variant="outline" type="button" disabled={busy} onClick={discardDraft}>Throw away this draft</Button>
              )}
            </div>
          </>
        )}
        {version.status === 'proposed' && (
          <>
            <p className="text-sm text-text">
              <span className="font-semibold">Proposed</span> and locked, waiting for approval. Approved values become
              final and can never change.
            </p>
            {blockers && blockers.unticked.length > 0 && (
              <p className="text-sm text-text-muted">Tick each “to check” warning below as seen to approve ({blockers.unticked.length} left).</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={busy || !blockers || blockers.blocking.length > 0 || blockers.unticked.length > 0}
                onClick={() => setApproving(true)}
              >
                <CheckCircle2 size={16} /> Approve
              </Button>
              <Button variant="outline" type="button" disabled={busy} onClick={backToDraft}>
                <Undo2 size={16} /> Back to draft
              </Button>
            </div>
          </>
        )}
        {version.status === 'approved' && (
          <>
            <p className="text-sm text-text">
              <span className="font-semibold">Approved</span>
              {version.approved_at && ` on ${new Date(version.approved_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`}.
              {' '}These values are final and can never change. To change them, make a new version.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" type="button" disabled={busy || dirty} onClick={makeNewVersion}>
                <CopyPlus size={16} /> {draft ? `Open draft version ${draft.version}` : 'Make a new version'}
              </Button>
            </div>
          </>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-text-muted">Show in</span>
        <Pill active={unit === 'cm'} onClick={() => setUnit('cm')}>cm</Pill>
        <Pill active={unit === 'inch'} onClick={() => setUnit('inch')}>inch</Pill>
        {editable && (
          <div className="ml-auto flex flex-wrap gap-2">
            {import.meta.env.VITE_ENABLE_CHART_PHOTO === 'yes' && (
              <Button variant="outline" type="button" onClick={() => setReadingPhoto(true)}>
                <Camera size={16} /> Read from photo
              </Button>
            )}
            <Button variant="outline" type="button" onClick={() => setPasting(true)}>
              <ClipboardPaste size={16} /> Paste from spreadsheet
            </Button>
          </div>
        )}
      </div>

      <ChartTable
        chart={content}
        unit={unit}
        editable={editable}
        issues={issues}
        selected={selected}
        onSelect={setSelected}
        onValue={(pointId, sizeId, cm) => change(setValue(content, pointId, sizeId, cm))}
        onRenameSize={(sizeId, label) => change(renameSize(content, sizeId, label))}
        onGrade={setGradingFor}
      />

      <p className="text-sm text-text-muted" aria-live="polite">
        {picked && pickedSize ? (
          <>
            <span className="font-medium text-text">{picked.label}, {pickedSize.label}: </span>
            {!pickedCell ? 'empty.'
              : pickedCell.kind === 'calculated'
                ? <>calculated, {describeTrace(pickedCell.trace, content.sizes, pickedSize.id, cm => formatLength(cm, unit))} = {show(pickedCell.cm)}.</>
                : <>{pickedCell.kind === 'read' ? 'read from a chart photo and confirmed' : 'typed'}, {show(pickedCell.cm)}
                  {pickedCell.calculated !== null && <> (grading would give {show(pickedCell.calculated)})</>}.</>}
          </>
        ) : (
          <>Tap a cell to type a value in {unit === 'cm' ? 'cm' : 'inches (fractions like 12 1/2 or 12½ work)'}. <span className="italic text-accent">Italic orange</span> values are calculated by grading.</>
        )}
      </p>

      {editable && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            type="button"
            disabled={content.sizes.length >= MAX_SIZES}
            onClick={() => change(addSize(content))}
          >
            <Plus size={16} /> Add a size
          </Button>
          <Button
            variant="outline"
            type="button"
            disabled={content.sizes.length <= MIN_SIZES}
            onClick={() => setRemoving(true)}
          >
            <Minus size={16} /> Remove a size
          </Button>
          <Button variant="outline" type="button" onClick={() => setEditingPoints(v => !v)}>
            {editingPoints ? 'Done editing measurements' : 'Edit measurement names'}
          </Button>
        </div>
      )}

      {editable && editingPoints && (
        <Card className="p-4">
          <PointsEditor
            chart={content}
            onUpdate={(pointId, changes) => change(updatePoint(content, pointId, changes))}
            onMove={(pointId, by) => change(movePoint(content, pointId, by))}
            onRemove={pointId => change(removePoint(content, pointId))}
            onAdd={label => change(addPoint(content, label))}
          />
        </Card>
      )}

      <Card className="flex flex-col gap-3 p-4">
        <SectionTitle>Warnings</SectionTitle>
        <IssuesPanel
          ticks={ticks}
          issues={issues}
          onPick={issue => {
            if (issue.pointId && issue.sizeId) setSelected({ pointId: issue.pointId, sizeId: issue.sizeId })
          }}
        />
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <SectionTitle>Logo placement standards</SectionTitle>
        <StandardsPanel
          chart={content}
          standards={standards.standards}
          loading={standards.loading}
          error={standards.error}
          unit={unit}
        />
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <SectionTitle>Versions</SectionTitle>
        <VersionsPanel
          key={version.id}
          versions={versions}
          viewingId={version.id}
          unit={unit}
          onOpen={dirty ? null : open}
        />
      </Card>

      <Dialog open={approving} onOpenChange={setApproving}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Approve version {version.version}?</DialogTitle>
            <DialogDescription>
              Its values become final: they can never be changed, and designs can use this chart. To change anything
              later, you make a new version.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3">
            <Button variant="outline" type="button" onClick={() => setApproving(false)}>Not yet</Button>
            <Button type="button" className="flex-1" disabled={busy} onClick={approve}>Approve</Button>
          </div>
        </DialogContent>
      </Dialog>

      {grading && (
        <GradingDialog
          chart={content}
          pointId={grading}
          unit={unit}
          editable={editable}
          onClose={() => setGradingFor(null)}
          onSave={rule => {
            change(setGrading(content, grading, rule))
            setGradingFor(null)
          }}
        />
      )}

      {readingPhoto && (
        <ChartPhotoDialog
          chart={content}
          onClose={() => setReadingPhoto(false)}
          onApply={(rows, replace) => {
            const result = applyRows(content, rows, { replace, source: 'read' })
            change(result.chart)
            setReadingPhoto(false)
            toast.success(`Filled ${result.filled} value(s) read from the photo${result.kept ? `, kept ${result.kept} already there` : ''}. They are still a draft: check them, then save.`)
          }}
        />
      )}

      {pasting && (
        <PasteDialog
          chart={content}
          unit={unit}
          onClose={() => setPasting(false)}
          onApply={(rows, replace) => {
            const result = applyRows(content, rows, { replace })
            change(result.chart)
            setPasting(false)
            toast.success(`Filled ${result.filled} value(s)${result.kept ? `, kept ${result.kept} already there` : ''}. Remember to save.`)
          }}
        />
      )}

      <Dialog open={removing} onOpenChange={setRemoving}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove which size?</DialogTitle>
            <DialogDescription>Its values are removed too.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {content.sizes.map(size => {
              const count = valuesInSize(content, size.id)
              return (
                <Button
                  key={size.id}
                  variant="outline"
                  type="button"
                  onClick={() => {
                    change(removeSize(content, size.id))
                    setRemoving(false)
                    if (selected?.sizeId === size.id) setSelected(null)
                  }}
                >
                  {size.label || 'Unnamed size'}{count ? ` (${count} value${count > 1 ? 's' : ''})` : ''}
                </Button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={blocker.state === 'blocked'} onOpenChange={o => { if (!o) blocker.reset?.() }}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Leave without saving?</DialogTitle>
            <DialogDescription>Your latest changes to this size chart will be lost.</DialogDescription>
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
