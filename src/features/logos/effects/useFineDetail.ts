import { useEffect, useState } from 'react'
import type { LogoArt } from '@/features/logos/logoArt'
import { hasFineDetail } from './analyse'
import { getEffectMaps } from './maps'

/** Checks for details too fine to embroider, once the size slider has settled. */
export function useFineDetail(art: LogoArt | null, colourCount: number, widthMm: number): boolean {
  const [result, setResult] = useState<{ art: LogoArt; fine: boolean } | null>(null)

  useEffect(() => {
    if (!art) return
    const timer = setTimeout(() => {
      const maps = getEffectMaps(art, colourCount)
      setResult({ art, fine: hasFineDetail(maps.labels, maps.width, widthMm / maps.artPx[0]) })
    }, 250)
    return () => clearTimeout(timer)
  }, [art, colourCount, widthMm])

  return !!art && result?.art === art && result.fine
}
