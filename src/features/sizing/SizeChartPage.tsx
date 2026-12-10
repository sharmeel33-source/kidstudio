/** One size chart: its current draft, with the table, grading, paste and warnings. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useBlocker, useParams } from 'react-router-dom'
import { ArrowLeft, ClipboardPaste, Minus, Plus, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { dbErrorMessage } from '@/lib/dbErrors'
import { formatLength } from '@/lib/units'
import { Pill, SectionTitle } from '@/features/designs/studio/controls'
import ChartTable from './ChartTable'
import { loadChart, renameChart, saveDraft } from './chartStore'
import {
  addPoint, addSize, applyRows, movePoint, removePoint, removeSize, renameSize, setGrading, setValue,
  updatePoint, valuesInSize,
} from './edit'
import { cellValue, describeTrace } from './grading'
import GradingDialog from './GradingDialog'
import IssuesPanel from './IssuesPanel'
import PasteDialog from './PasteDialog'
import PointsEditor from './PointsEditor'
import { MAX_SIZES, MIN_SIZES, type ChartContent, type ChartRow, type VersionRow } from './schema'
import { useUnit } from './useUnit'
import { chartIssues } from './validate'
import { isEditable, STATUS_LABELS } from './versions'

const contentOf = ({ sizes, points, measurements, grading, acknowledged }: VersionRow): ChartContent =>
  ({ sizes, points, measurements, grading, acknowledged })

export default function SizeChartPage() {
  const { chartId = '' } = useParams()
  const [state, setState] = useState<'loading' | 'missing' | 'error' | 'ready'>('loading')
  const [chart, setChart] = useState<ChartRow | null>(null)
  const [version, setVersion] = useState<VersionRow | null>(null)
  const [content, setContent] = useState<ChartContent | null>(null)
  const [saved, setSaved] = useState('')
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [unit, setUnit] = useUnit()
  const [selected, setSelected] = useState<{ pointId: string; sizeId: string } | null>(null)
  const [grading, setGradingFor] = useState<string | null>(null)
  const [pasting, setPasting] = useState(false)
  const [editingPoints, setEditingPoints] = useState(false)
  const [removing, setRemoving] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadChart(chartId).then(found => {
      if (cancelled) return
      if (!found) { setState('missing'); return }
      // the draft if there is one, else the newest version
      const current = found.versions.find(v => v.status === 'draft') ?? found.versions[0] ?? null
      setChart(found.chart)
      setName(found.chart.name)
      setVersion(current)
      if (current) {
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

  async function save() {
    if (!content || !version || !chart) return
    setSaving(true)
    try {
      if (name.trim() && name.trim() !== chart.name) {
        await renameChart(chart.id, name)
        setChart({ ...chart, name: name.trim() })
      }
      const row = await saveDraft(version.id, content)
      setVersion(row)
      setSaved(JSON.stringify(contentOf(row)))
      toast.success('Size chart saved.')
    } catch (err) {
      toast.error(dbErrorMessage(err, 'Could not save the size chart.'))
    } finally {
      setSaving(false)
    }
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
        <Button type="button" disabled={saving || !dirty || !name.trim()} onClick={save}>
          <Save size={16} /> {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>

      {!editable && (
        <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">
          This version is {STATUS_LABELS[version.status].toLowerCase()} and locked. Making a new version to edit comes in the next update.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-text-muted">Show in</span>
        <Pill active={unit === 'cm'} onClick={() => setUnit('cm')}>cm</Pill>
        <Pill active={unit === 'inch'} onClick={() => setUnit('inch')}>inch</Pill>
        {editable && (
          <Button variant="outline" type="button" className="ml-auto" onClick={() => setPasting(true)}>
            <ClipboardPaste size={16} /> Paste from spreadsheet
          </Button>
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
          issues={issues}
          onPick={issue => {
            if (issue.pointId && issue.sizeId) setSelected({ pointId: issue.pointId, sizeId: issue.sizeId })
          }}
        />
      </Card>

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
