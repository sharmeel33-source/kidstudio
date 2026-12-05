import { FileText } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'

export default function TechPackPage() {
  return (
    <>
      <PageHeader
        title="Tech Pack"
        subtitle="Factory-ready technical documents for your designs."
      />
      <EmptyState
        icon={FileText}
        title="No tech packs yet"
        description="Tech packs are generated once a design has approved measurements and artwork. Coming in Phase 7."
      />
    </>
  )
}
