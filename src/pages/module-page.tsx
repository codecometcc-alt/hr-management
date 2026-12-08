import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import type { NavItem } from "@/config/navigation"

/** Stand-in for modules that are not built yet. Replace per route as each module lands. */
export function ModulePage({ item }: { item: NavItem }) {
  return (
    <>
      <PageHeader title={item.title} description={item.description} />
      <EmptyState
        icon={item.icon}
        title="Not built yet"
        description="This module will be added in an upcoming step."
      />
    </>
  )
}