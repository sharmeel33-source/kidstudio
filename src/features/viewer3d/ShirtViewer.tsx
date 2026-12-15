import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Canvas } from '@react-three/fiber'
import { Loader2, Maximize2, X } from 'lucide-react'
import ShirtScene, { type LogoControls, type ViewFocus } from './ShirtScene'
import type { CaptureFn } from './ThumbnailCapture'
import ViewerOverlay, { BAR_RESERVE, BAR_RESERVE_COMPACT } from './ViewerOverlay'
import ViewerErrorBoundary from './ViewerErrorBoundary'
import { useShirtTexture } from './useShirtTexture'
import { EXAMPLE_PLAIN_CM, tileSizeCm } from '@/features/fabrics/processing/scale'
import { DEFAULT_PRESET, type PresetName } from './cameraPresets'
import type { FabricWithUrl } from '@/types/database'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'
import type { Trims } from '@/features/garments/boys-shirt/trims'
import { toHex } from '@/features/advisor/colour'
import { useFabricColours } from '@/features/advisor/pictures'

/** How the host element sits in the page, and while it covers the screen (see ShirtViewer). */
const HOST_IN_PAGE = 'width:100%;height:100%;border-radius:inherit;'
const HOST_COVERING = [
  'position:fixed', 'left:0', 'top:0', 'width:100%', 'height:100dvh', 'z-index:100', 'border-radius:0',
  'touch-action:none', 'overscroll-behavior:contain',
].join(';')

/** The model's own cloth colour, used when no fabric is chosen. */
const NO_FABRIC_HEX = '#e8ddd0'

interface Props {
  fabric: FabricWithUrl | null
  selection: ShirtSelection
  trims: Trims
  className?: string
  logos?: LogoControls
  focus?: ViewFocus | null
  captureRef?: RefObject<CaptureFn | null>
  /** the user picked one of the whole-shirt views */
  onFullView?: () => void
  /** extra buttons or notes drawn over the viewer (they also appear in full screen) */
  overlay?: (state: { fullscreen: boolean }) => ReactNode
}

export default function ShirtViewer({ fabric, selection, trims, className = '', logos, focus, captureRef, onFullView, overlay }: Props) {
  const [activePreset, setActivePreset] = useState<PresetName | null>(DEFAULT_PRESET)

  // turning to a logo leaves the fixed views, so their buttons un-highlight
  const [seenFocus, setSeenFocus] = useState(focus?.key)
  if (focus?.key !== seenFocus) {
    setSeenFocus(focus?.key)
    setActivePreset(null)
  }

  // ── full screen ────────────────────────────────────────────────────────────
  // Browsers that can make an element full screen use that (back / Esc leave it by themselves).
  // iPhone Safari cannot, so there the viewer covers the whole screen and the browser's back button
  // closes it. The viewer is drawn into ONE plain `host` element (a React portal). That element is
  // simply moved in the page: to <body> to cover the screen (so no page ancestor, such as an
  // animated wrapper with a transform, can shift `position: fixed`), and back again afterwards. It is
  // the same DOM node, so the 3D canvas and its WebGL context are never re-created (a second canvas
  // made the viewer go blank on iPhone).
  const rootRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const [host] = useState(() => {
    const element = document.createElement('div')
    element.style.cssText = HOST_IN_PAGE
    return element
  })
  const [nativeFull, setNativeFull] = useState(false)
  const [coverPage, setCoverPage] = useState(false)
  const fullscreen = nativeFull || coverPage

  useEffect(() => {
    const element = rootRef.current
    const onChange = () => setNativeFull(!!element && document.fullscreenElement === element)
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      if (element && document.fullscreenElement === element) document.exitFullscreen().catch(() => {})
    }
  }, [])

  /** the covering size: dynamic viewport height, or the visual viewport on browsers without dvh */
  const sizeHost = useCallback(() => {
    if (typeof CSS !== 'undefined' && CSS.supports('height', '100dvh')) return
    host.style.height = `${window.visualViewport?.height ?? window.innerHeight}px`
  }, [host])

  useLayoutEffect(() => {
    const slot = slotRef.current
    if (!slot) return
    if (coverPage) {
      host.style.cssText = HOST_COVERING
      document.body.appendChild(host)
      sizeHost()
    } else {
      host.style.cssText = HOST_IN_PAGE
      slot.appendChild(host)
    }
  }, [coverPage, host, sizeHost])

  useEffect(() => () => { host.remove() }, [host])

  const enterFullscreen = useCallback(async () => {
    const element = rootRef.current
    if (element?.requestFullscreen && document.fullscreenEnabled) {
      try {
        await element.requestFullscreen({ navigationUI: 'hide' })
        return
      } catch { /* refused: use the page-covering view instead */ }
    }
    // a history entry that keeps the router's own state, so "back" only closes the viewer
    window.history.pushState({ ...window.history.state, kidstudioFullscreen: true }, '')
    setCoverPage(true)
  }, [])

  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
      return
    }
    if (coverPage) {
      setCoverPage(false)
      if (window.history.state?.kidstudioFullscreen) window.history.back()
    }
  }, [coverPage])

  useEffect(() => {
    if (!coverPage) return
    const close = () => setCoverPage(false)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') exitFullscreen() }
    window.addEventListener('popstate', close)
    window.addEventListener('keydown', onKey)
    window.visualViewport?.addEventListener('resize', sizeHost)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden' // the page behind must not scroll
    document.documentElement.classList.add('viewer-cover') // hides the menus (see index.css)
    return () => {
      document.documentElement.classList.remove('viewer-cover')
      window.removeEventListener('popstate', close)
      window.removeEventListener('keydown', onKey)
      window.visualViewport?.removeEventListener('resize', sizeHost)
      document.body.style.overflow = previous
    }
  }, [coverPage, exitFullscreen, sizeHost])

  // Safari does not always tell the page that the viewer changed size (rotating, toolbars sliding,
  // entering or leaving full screen), so the 3D view is told to measure itself again.
  useEffect(() => {
    let timer: number | undefined
    const nudge = () => {
      window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')))
      window.clearTimeout(timer)
      timer = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 350)
    }
    nudge()
    if (!fullscreen) return () => window.clearTimeout(timer)
    window.addEventListener('orientationchange', nudge)
    window.visualViewport?.addEventListener('resize', nudge)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('orientationchange', nudge)
      window.visualViewport?.removeEventListener('resize', nudge)
    }
  }, [fullscreen])

  // If the phone takes the 3D drawing surface away (it does this to save memory) and does not give
  // it back, the viewer is started again, which keeps the design and the camera view choice.
  const [canvasKey, setCanvasKey] = useState(0)
  const [contextLost, setContextLost] = useState(false)
  const lostTimer = useRef<number | undefined>(undefined)
  const glRef = useRef<WebGLRenderingContext | WebGL2RenderingContext | null>(null)
  const restart = useCallback(() => {
    window.clearTimeout(lostTimer.current)
    setContextLost(false)
    setCanvasKey(k => k + 1)
  }, [])
  const watchContext = useCallback((canvas: HTMLCanvasElement) => {
    canvas.addEventListener('webglcontextlost', () => {
      setContextLost(true)
      window.clearTimeout(lostTimer.current)
      lostTimer.current = window.setTimeout(restart, 2500) // not restored by itself: start again
    })
    canvas.addEventListener('webglcontextrestored', () => {
      window.clearTimeout(lostTimer.current)
      setContextLost(false)
    })
  }, [restart])
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && glRef.current?.isContextLost()) restart()
    }
    document.addEventListener('visibilitychange', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.clearTimeout(lostTimer.current)
    }
  }, [restart])

  const colours = useFabricColours(fabric?.storage_path ?? null, fabric?.imageUrl ?? null)
  const fabricHex = Array.isArray(colours) && colours[0] ? toHex(colours[0].rgb) : NO_FABRIC_HEX

  const tile = fabric ? tileSizeCm(fabric) : null
  const { texture, loading: textureLoading } = useShirtTexture(
    fabric?.imageUrl ?? null,
    tile?.widthCm ?? EXAMPLE_PLAIN_CM,
    tile?.heightCm ?? null,
  )

  const reserve = fullscreen ? BAR_RESERVE_COMPACT : BAR_RESERVE

  const viewer = (
    // Warm studio-backdrop gradient — canvas is transparent so this shows through
    <div
      ref={rootRef}
      className="relative h-full w-full overflow-hidden rounded-[inherit]"
      style={{
        background: 'radial-gradient(ellipse at 50% 22%, #f5ede0 0%, #faf7f2 55%, #e9dfd0 100%)',
      }}
    >
      {/* Texture-loading overlay */}
      {textureLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2">
          <Loader2 size={20} className="animate-spin" style={{ color: 'var(--color-accent)' }} />
          <span className="text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
            Loading fabric…
          </span>
        </div>
      )}

      {contextLost && (
        <p className="absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 text-center text-sm text-text-muted">
          Getting the 3D view back…
        </p>
      )}

      {tile?.isExample && (
        <p
          className="absolute left-3 top-3 z-10 max-w-[calc(100%-4.5rem)] rounded-2xl px-3 py-1.5 text-xs"
          style={{ fontFamily: 'var(--font-sans)', backgroundColor: 'var(--color-accent-soft)', color: 'var(--color-text)' }}
        >
          Scale is an example only. Edit the fabric to add its real size.
        </p>
      )}

      {/* R3F Canvas — alpha:true so CSS gradient shows as background */}
      <ViewerErrorBoundary>
        <Canvas
          key={canvasKey}
          onCreated={state => { glRef.current = state.gl.getContext(); watchContext(state.gl.domElement) }}
          shadows
          camera={{ position: [0, 0.15, 2.8], fov: 46 }}
          dpr={[1, 2]}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'default',
          }}
          style={{ width: '100%', height: '100%' }}
        >
          <Suspense fallback={null}>
            <ShirtScene
              texture={texture}
              selection={selection}
              trims={trims}
              fabricHex={fabricHex}
              activePreset={activePreset}
              autoRotate={activePreset === 'auto'}
              focus={focus}
              onUserMove={() => setActivePreset(current => (current === 'auto' ? current : null))}
              logos={logos && {
                ...logos,
                onSelect: id => { setActivePreset(null); logos.onSelect(id) },
              }}
              captureRef={captureRef}
              bottomReserve={reserve}
            />
          </Suspense>
        </Canvas>
      </ViewerErrorBoundary>

      {/* Camera preset buttons */}
      <ViewerOverlay compact={fullscreen} activePreset={activePreset} onPreset={p => { onFullView?.(); setActivePreset(p) }} />

      {overlay?.({ fullscreen })}

      {/* Full screen on / off, top right */}
      <button
        type="button"
        onClick={fullscreen ? exitFullscreen : enterFullscreen}
        aria-label={fullscreen ? 'Close full screen' : 'Show the shirt full screen'}
        title={fullscreen ? 'Close' : 'Full screen'}
        style={{ top: 'max(0.75rem, env(safe-area-inset-top))', right: 'max(0.75rem, env(safe-area-inset-right))' }}
        className={`absolute z-20 flex items-center justify-center rounded-full border border-border bg-surface/90 text-text shadow-sm ${fullscreen ? 'h-12 w-12' : 'h-11 w-11'}`}
      >
        {fullscreen ? <X size={22} /> : <Maximize2 size={18} />}
      </button>
    </div>
  )

  // The slot keeps its size in the page while the host (and the viewer in it) is moved to <body>,
  // so the page and its scroll position stay put.
  return (
    <div ref={slotRef} className={`relative rounded-2xl ${className}`}>
      {createPortal(viewer, host)}
    </div>
  )
}
