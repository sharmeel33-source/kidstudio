import { useState } from 'react'
import { Image, Plus } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import LoadError from '@/components/LoadError'
import { Button } from '@/components/ui/button'
import { useLogos } from './useLogos'
import LogoCard from './LogoCard'
import LogoUploadModal from './LogoUploadModal'
import LogoBgRemover from './LogoBgRemover'
import type { LogoWithUrl } from '@/types/database'

export default function LogosPage() {
  const { logos, loading, failed, refetch, deleteLogo, updateProcessedPath } = useLogos()
  const [uploadOpen, setUploadOpen] = useState(false)
  const [bgRemoverLogo, setBgRemoverLogo] = useState<LogoWithUrl | null>(null)

  return (
    <>
      <PageHeader
        title="Logos"
        subtitle="Upload your brand logos — remove plain backgrounds with the wand tool."
        action={
          <Button size="sm" onClick={() => setUploadOpen(true)} type="button" className="gap-1.5">
            <Plus size={16} /> Upload logo
          </Button>
        }
      />

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="rounded-[14px] border animate-pulse"
              style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-muted)', aspectRatio: '1' }} />
          ))}
        </div>
      ) : failed ? (
        <LoadError what="your logos" onRetry={refetch} />
      ) : logos.length === 0 ? (
        <EmptyState
          icon={Image}
          title="No logos yet"
          description="Upload your brand logo. After uploading, use the wand button to remove white or plain backgrounds."
          action={
            <Button size="sm" onClick={() => setUploadOpen(true)} type="button">
              Upload your first logo
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {logos.map(logo => (
            <LogoCard
              key={logo.id}
              logo={logo}
              onDelete={deleteLogo}
              onRemoveBg={setBgRemoverLogo}
            />
          ))}
        </div>
      )}

      <LogoUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={refetch}
      />

      <LogoBgRemover
        logo={bgRemoverLogo}
        open={bgRemoverLogo !== null}
        onClose={() => setBgRemoverLogo(null)}
        onSaved={(id, path) => { updateProcessedPath(id, path); setBgRemoverLogo(null) }}
      />
    </>
  )
}
