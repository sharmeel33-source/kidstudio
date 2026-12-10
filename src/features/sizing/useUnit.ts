/** The cm/inch choice for showing sizes, remembered on this device. */
import { useState } from 'react'
import { UNITS, type Unit } from '@/lib/units'

const KEY = 'kidstudio.unit'

function stored(): Unit {
  try {
    const value = localStorage.getItem(KEY)
    return UNITS.includes(value as Unit) ? (value as Unit) : 'cm'
  } catch {
    return 'cm'
  }
}

export function useUnit(): [Unit, (unit: Unit) => void] {
  const [unit, setUnit] = useState<Unit>(stored)
  return [unit, next => {
    setUnit(next)
    try { localStorage.setItem(KEY, next) } catch { /* private mode: not remembered */ }
  }]
}
