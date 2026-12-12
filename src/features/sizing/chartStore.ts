/** Loading and saving size charts in Supabase. */
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { dbErrorMessage } from '@/lib/dbErrors'
import {
  chartRowSchema, emptyChart, versionRowSchema, type ChartContent, type ChartRow, type ChartStatus, type VersionRow,
} from './schema'
import type { ApprovedVersion } from './link'
import { draftFrom } from './versions'

export interface ChartSummary extends ChartRow {
  versions: Pick<VersionRow, 'id' | 'version' | 'status' | 'updated_at'>[]
}

const contentColumns = (content: ChartContent) => ({
  sizes: content.sizes,
  points: content.points,
  measurements: content.measurements,
  grading: content.grading,
  acknowledged: content.acknowledged,
})

export function useSizeCharts() {
  const [charts, setCharts] = useState<ChartSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error } = await supabase
      .from('size_charts')
      .select('*, versions:size_chart_versions(id, version, status, updated_at)')
      .order('updated_at', { ascending: false })
    if (error) {
      setError(dbErrorMessage(error, 'Could not load your size charts.'))
    } else {
      setCharts((data ?? []).flatMap(row => {
        const chart = chartRowSchema.safeParse(row)
        if (!chart.success) return []
        const versions = ((row as { versions?: ChartSummary['versions'] }).versions ?? [])
          .slice().sort((a, b) => b.version - a.version)
        return [{ ...chart.data, versions }]
      }))
    }
    setLoading(false)
  }, [])

  useEffect(() => { refetch() }, [refetch])
  return { charts, loading, error, refetch }
}

/** Every approved version of the user's charts, for linking designs. */
export function useApprovedVersions() {
  const [versions, setVersions] = useState<ApprovedVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setError(null)
    const { data, error } = await supabase
      .from('size_chart_versions')
      .select('*, chart:size_charts(name, garment_type)')
      .eq('status', 'approved')
    if (error) {
      setError(dbErrorMessage(error, 'Could not load your size charts.'))
    } else {
      setVersions((data ?? []).flatMap(row => {
        const version = versionRowSchema.safeParse(row)
        const chart = (row as { chart?: { name?: string; garment_type?: string } | null }).chart
        if (!version.success || !chart?.name || chart.garment_type !== 'boys-shirt') return []
        return [{ ...version.data, chartName: chart.name }]
      }))
    }
    setLoading(false)
  }, [])

  useEffect(() => { refetch() }, [refetch])
  return { versions, loading, error, refetch }
}

/** A new named chart with an empty version 1 draft. Returns the chart's id. */
export async function createChart(userId: string, name: string): Promise<string> {
  const { data, error } = await supabase
    .from('size_charts')
    .insert({ user_id: userId, name: name.trim(), garment_type: 'boys-shirt' } as never)
    .select('id')
    .single()
  if (error) throw error
  const chartId = (data as { id: string }).id
  const { error: versionError } = await supabase
    .from('size_chart_versions')
    .insert({ chart_id: chartId, user_id: userId, version: 1, status: 'draft', ...contentColumns(emptyChart()) } as never)
  if (versionError) {
    await supabase.from('size_charts').delete().eq('id', chartId)
    throw versionError
  }
  return chartId
}

export async function loadChart(chartId: string): Promise<{ chart: ChartRow; versions: VersionRow[] } | null> {
  const { data, error } = await supabase.from('size_charts').select('*').eq('id', chartId).maybeSingle()
  if (error) throw error
  if (!data) return null
  const { data: rows, error: versionsError } = await supabase
    .from('size_chart_versions')
    .select('*')
    .eq('chart_id', chartId)
    .order('version', { ascending: false })
  if (versionsError) throw versionsError
  return { chart: chartRowSchema.parse(data), versions: (rows ?? []).map(row => versionRowSchema.parse(row)) }
}

export async function saveDraft(versionId: string, content: ChartContent): Promise<VersionRow> {
  const { data, error } = await supabase
    .from('size_chart_versions')
    .update(contentColumns(content) as never)
    .eq('id', versionId)
    .eq('status', 'draft')
    .select('*')
    .single()
  if (error) throw error
  return versionRowSchema.parse(data)
}

export async function renameChart(chartId: string, name: string): Promise<void> {
  const { error } = await supabase.from('size_charts').update({ name: name.trim() } as never).eq('id', chartId)
  if (error) throw error
}

export async function deleteChart(chartId: string): Promise<void> {
  const { error, count } = await supabase.from('size_charts').delete({ count: 'exact' }).eq('id', chartId)
  if (error) throw error
  if (!count) throw new Error('This chart has an approved version, so it is kept as part of your records.')
}

/**
 * Moves a version to another status. The database allows only
 * draft → proposed → approved, and proposed → draft.
 */
export async function setStatus(versionId: string, status: ChartStatus): Promise<VersionRow> {
  const { data, error } = await supabase
    .from('size_chart_versions')
    .update({ status } as never)
    .eq('id', versionId)
    .select('*')
    .single()
  if (error) throw error
  return versionRowSchema.parse(data)
}

/** Saves the warnings ticked as seen (allowed while draft or proposed). */
export async function saveAcknowledged(versionId: string, acknowledged: string[]): Promise<VersionRow> {
  const { data, error } = await supabase
    .from('size_chart_versions')
    .update({ acknowledged } as never)
    .eq('id', versionId)
    .select('*')
    .single()
  if (error) throw error
  return versionRowSchema.parse(data)
}

/** A new draft copied from a version, numbered after the newest one. */
export async function newDraftFrom(userId: string, from: VersionRow, newest: number): Promise<VersionRow> {
  const { data, error } = await supabase
    .from('size_chart_versions')
    .insert({
      chart_id: from.chart_id, user_id: userId, version: newest + 1, status: 'draft',
      ...contentColumns(draftFrom(from)),
    } as never)
    .select('*')
    .single()
  if (error) throw error
  return versionRowSchema.parse(data)
}

/** Throws away a draft (only drafts can be deleted). */
export async function deleteDraft(versionId: string): Promise<void> {
  const { error } = await supabase.from('size_chart_versions').delete().eq('id', versionId).eq('status', 'draft')
  if (error) throw error
}
