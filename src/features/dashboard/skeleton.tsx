export function DashboardSkeleton() {
  return (
    <div className="grid animate-pulse gap-4" role="status" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-32 rounded-xl bg-muted" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-96 rounded-xl bg-muted lg:col-span-2" />
        <div className="h-96 rounded-xl bg-muted" />
      </div>
    </div>
  )
}
