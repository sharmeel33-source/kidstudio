import type { SizeForm } from '../schema'
import type { SizeInput } from '../processing/scale'

export const EMPTY_SIZE: SizeForm = {
  method: 'typed', marks: [], rulerCm: '10', widthCm: '', heightCm: '', differentHeight: false,
}

const number = (text: string) => {
  const value = Number(text.replace(',', '.'))
  return Number.isFinite(value) && value > 0 ? value : 0
}

/** The on-screen form as a size input; anything incomplete counts as skipped. */
export function toSizeInput(form: SizeForm): SizeInput {
  if (form.method === 'ruler' && form.marks.length === 2 && number(form.rulerCm)) {
    const [a, b] = form.marks
    return { method: 'ruler', ruler: { a, b, cm: number(form.rulerCm) } }
  }
  if (form.method === 'typed' && number(form.widthCm)) {
    return {
      method: 'typed',
      widthCm: number(form.widthCm),
      heightCm: form.differentHeight ? number(form.heightCm) || null : null,
    }
  }
  return { method: 'skip' }
}
