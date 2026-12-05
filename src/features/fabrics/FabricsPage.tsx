import { Layers } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'

export default function FabricsPage() {
  return (
    <>
      <PageHeader
        title="Fabrics"
        subtitle="Upload and manage your fabric swatches."
        action={<Button size="sm" type="button">Upload fabric</Button>}
      />
      <EmptyState
        icon={Layers}
        title="No fabrics yet"
        description="Upload a photo of your fabric to get started. Coming in Phase 2."
      />
    </>
  )
}
