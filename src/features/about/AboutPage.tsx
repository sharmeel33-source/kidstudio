import PageHeader from '@/components/PageHeader'
import { Card } from '@/components/ui/card'

const linkClass = 'underline underline-offset-2'
const linkStyle = { color: 'var(--color-accent)' }

export default function AboutPage() {
  return (
    <>
      <PageHeader title="About" subtitle="KIDSTUDIO AI — from fabric to finished fashion." />
      <Card className="flex flex-col gap-2">
        <h2
          className="text-base font-semibold"
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
        >
          Credits
        </h2>
        <p
          className="text-sm leading-relaxed"
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
        >
          <a
            className={linkClass}
            style={linkStyle}
            href="https://sketchfab.com/3d-models/mens-caro-flannel-shirt-0af9b1465e8e46fa92e93f8bcad0a705"
            target="_blank"
            rel="noreferrer"
          >
            3D shirt model
          </a>{' '}
          by funlab117 (Sketchfab),{' '}
          <a
            className={linkClass}
            style={linkStyle}
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
          , modified.
        </p>
        <p
          className="text-sm leading-relaxed"
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
        >
          Built with Llama. The backup AI advisor can use Llama 4, licensed under the{' '}
          <a
            className={linkClass}
            style={linkStyle}
            href="https://github.com/meta-llama/llama-models/blob/main/models/llama4/LICENSE"
            target="_blank"
            rel="noreferrer"
          >
            Llama 4 Community License
          </a>
          , Copyright © Meta Platforms, Inc. All Rights Reserved.
        </p>
      </Card>
    </>
  )
}
