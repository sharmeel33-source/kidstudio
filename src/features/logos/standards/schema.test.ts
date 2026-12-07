import { describe, expect, it } from 'vitest'
import { missingValues, standardFormSchema, standardRowSchema, type StandardForm } from './schema'

const empty: StandardForm = {
  size_label: 'Example size', position: 'left_chest', method: '',
  logo_width_cm: '', logo_height_cm: '', down_cm: '', across_cm: '', status: 'draft',
}

describe('placement standards', () => {
  it('keeps empty values empty instead of filling them in', () => {
    expect(standardFormSchema.parse(empty)).toMatchObject({ logo_width_cm: null, down_cm: null, method: null })

    const row = standardRowSchema.parse({
      id: '1', size_label: 'Example size', position: 'left_chest', method: null,
      logo_width_cm: null, logo_height_cm: null, down_cm: null, across_cm: null,
      down_from: 'high_point_shoulder', across_from: 'centre_line', status: 'draft',
    })
    expect(row.logo_width_cm).toBeNull()
    expect(missingValues(row)).toEqual(['logo width', 'distance down', 'distance across'])
  })

  it('will not approve a standard with missing values', () => {
    expect(standardFormSchema.safeParse({ ...empty, status: 'approved' }).success).toBe(false)
  })
})
