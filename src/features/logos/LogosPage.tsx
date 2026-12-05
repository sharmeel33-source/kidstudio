import { Image } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'

export default function LogosPage() {
  return (
    <>
      <PageHeader
        title="Logos"
        subtitle="Upload your brand logos — background removal included."
        action={<Button size="sm" type="button">Upload logo</Button>}
      />
      <EmptyState
        icon={Image}
        title="No logos yet"
        description="Upload your brand logo and we'll remove the background automatically. Coming in Phase 2."
      />
    </>
  )
}
