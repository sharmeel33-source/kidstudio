import { Component, type ReactNode } from 'react'
import { useGLTF } from '@react-three/drei'
import { Button } from '@/components/ui/button'
import { MODEL_URL } from '@/features/garments/boys-shirt/config'

interface State { failed: boolean }

/** Shows a retry message instead of a blank screen if the 3D shirt can't load. */
export default class ViewerErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  retry = () => {
    useGLTF.clear(MODEL_URL)
    this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
          The 3D shirt could not be loaded. Check your connection and try again.
        </p>
        <Button size="sm" type="button" onClick={this.retry}>Try again</Button>
      </div>
    )
  }
}
