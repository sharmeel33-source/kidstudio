/** Saving and deleting fabrics in Supabase. */
import imageCompression from 'browser-image-compression'
import { supabase } from '@/lib/supabase'
import { safeFilename } from '@/lib/imageUtils'
import type { Fabric } from '@/types/database'
import type { EditSettings, FabricDetails } from './schema'

const bucket = () => supabase.storage.from('fabrics')

export interface FabricMeasurements {
  is_plain: boolean
  repeats_x: number | null
  repeats_y: number | null
  repeat_width_cm: number | null
  repeat_height_cm: number | null
  crop_width_cm: number | null
  crop_height_cm: number | null
}

export interface SaveRequest {
  userId: string
  existing: Fabric | null
  details: FabricDetails
  measurements: FabricMeasurements
  settings: EditSettings
  tile: Blob
  /** only for a newly chosen photo */
  original: Blob | null
  label: File | null
  removeLabel: boolean
}

export async function saveFabric(request: SaveRequest): Promise<void> {
  const { userId, existing, details, tile, original, label } = request
  const stamp = Date.now()
  const base = safeFilename(details.name) || 'fabric'
  const uploaded: string[] = []

  async function upload(path: string, file: Blob) {
    const { error } = await bucket().upload(path, file, { contentType: 'image/jpeg', upsert: false })
    if (error) throw error
    uploaded.push(path)
    return path
  }

  try {
    const storagePath = await upload(`${userId}/${stamp}-${base}.jpg`, tile)

    // fabrics saved before this feature: their old image becomes the original
    let originalPath = existing ? existing.original_path ?? existing.storage_path : null
    if (original) originalPath = await upload(`${userId}/originals/${stamp}-${base}.jpg`, original)

    let labelPath = request.removeLabel ? null : existing?.label_path ?? null
    if (label) {
      const small = await imageCompression(label, {
        maxSizeMB: 0.5, maxWidthOrHeight: 2000, fileType: 'image/jpeg', useWebWorker: false,
      })
      labelPath = await upload(`${userId}/labels/${stamp}-${base}.jpg`, small)
    }

    const emptyToNull = (value: string) => value.trim() || null
    const row = {
      name: details.name,
      sort_ref_no: emptyToNull(details.sort_ref_no),
      fabric_width: emptyToNull(details.fabric_width),
      gsm: emptyToNull(details.gsm),
      yarn_count: emptyToNull(details.yarn_count),
      composition: emptyToNull(details.composition),
      supplier: emptyToNull(details.supplier),
      storage_path: storagePath,
      original_path: originalPath,
      label_path: labelPath,
      edit_settings: request.settings,
      // a new picture needs a new look at its pattern
      pattern_description: null,
      ...request.measurements,
    }

    const { error } = existing
      ? await supabase.from('fabrics')
        .update({ ...row, updated_at: new Date().toISOString() } as never)
        .eq('id', existing.id)
      : await supabase.from('fabrics').insert({ ...row, user_id: userId } as never)
    if (error) throw error

    // tidy up files the fabric no longer uses
    if (existing) {
      const keep = new Set([storagePath, originalPath, labelPath])
      const old = [existing.storage_path, existing.original_path, existing.label_path]
        .filter((p): p is string => !!p && !keep.has(p))
      if (old.length) await bucket().remove(old)
    }
  } catch (error) {
    if (uploaded.length) await bucket().remove(uploaded)
    throw error
  }
}

/** Saves some of the supplier details, leaving everything else alone. */
export async function saveFabricDetails(id: string, changes: Partial<FabricDetails>): Promise<void> {
  const { error } = await supabase.from('fabrics')
    .update({ ...changes, updated_at: new Date().toISOString() } as never)
    .eq('id', id)
  if (error) throw error
}

/** Saves the AI's description of how the fabric's pattern looks. */
export async function savePatternDescription(id: string, words: string): Promise<void> {
  const { error } = await supabase.from('fabrics').update({ pattern_description: words } as never).eq('id', id)
  if (error) throw error
}

export async function removeFabric(fabric: Fabric): Promise<void> {
  const { error } = await supabase.from('fabrics').delete().eq('id', fabric.id)
  if (error) throw error
  const files = [fabric.storage_path, fabric.original_path, fabric.label_path]
    .filter((p): p is string => !!p)
  await bucket().remove([...new Set(files)])
}

export async function downloadFabricFile(path: string): Promise<Blob> {
  const { data, error } = await bucket().download(path)
  if (error) throw error
  return data
}

/** Turns a Supabase error into words the shop owner can act on. */
export function saveErrorMessage(error: unknown): string {
  const message = (error as { message?: string } | null)?.message ?? ''
  if (/column|schema cache/i.test(message)) {
    return 'The database needs updating first: run section 8 of supabase/schema.sql in Supabase.'
  }
  return message || 'Could not save. Please try again.'
}
