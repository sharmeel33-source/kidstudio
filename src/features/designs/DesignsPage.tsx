import { Shirt } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'

export default function DesignsPage() {
  return (
    <>
      <PageHeader
        title="Designs"
        subtitle="Your saved shirt designs and their production status."
        action={<Button size="sm" type="button">New design</Button>}
      />
      <EmptyState
        icon={Shirt}
        title="No designs yet"
        description="Create your first design by combining a fabric and a logo. Coming in Phase 3."
      />
    </>
  )
}
