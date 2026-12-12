/** Building blocks shared by both dashboards. */
import * as React from "react"
import { Link } from "react-router"
import { ArrowDownRight, ArrowUpRight, RefreshCw, type LucideIcon } from "lucide-react"
import * as R from "recharts"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartLegend, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { cn } from "@/lib/utils"

export { DashboardSkeleton } from "@/features/dashboard/skeleton"

/** A row of buttons where exactly one is selected. */
export function Segmented<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-lg bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="h-7 rounded-md px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Panel({
  title,
  description,
  actions,
  className,
  children,
}: {
  title: string
  description: string
  actions?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {actions}
      </CardHeader>
      <CardContent className="flex-1 justify-between">{children}</CardContent>
    </Card>
  )
}

export function NoData({ children }: { children: string }) {
  return (
    <p className="flex h-64 items-center justify-center rounded-lg border border-dashed px-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}

export function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  progress,
  change,
  to,
}: {
  label: string
  value: React.ReactNode
  hint: string
  icon: LucideIcon
  /** 0–100, drawn as a bar under the value. */
  progress?: number | null
  /** Difference from the previous period; positive is good. */
  change?: number | null
  to?: string
}) {
  const card = (
    <Card size="sm" className={cn("h-full", to && "transition-colors hover:bg-muted/40")}>
      <CardContent className="gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{label}</p>
          <span className="rounded-md bg-primary/10 p-1.5 text-primary">
            <Icon className="size-4" aria-hidden />
          </span>
        </div>
        <p className="flex flex-wrap items-baseline gap-2 text-2xl font-semibold tracking-tight tabular-nums">
          {value}
          {change ? (
            <span className={cn("inline-flex items-center text-xs font-medium", change > 0 ? "text-success" : "text-destructive")}>
              {change > 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {Math.abs(change)} pts
            </span>
          ) : null}
        </p>
        {progress !== undefined && (
          <span className="block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full bg-primary" style={{ width: `${progress ?? 0}%` }} />
          </span>
        )}
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  )
  return to ? (
    <Link to={to} className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      {card}
    </Link>
  ) : (
    card
  )
}

/** A ring with the total in the middle and a legend that shows every value. */
export function Donut({
  config,
  values,
  total,
  caption,
  empty,
}: {
  config: ChartConfig
  values: Record<string, number>
  total: number
  caption: string
  empty: string
}) {
  const data = Object.keys(config)
    .map((key) => ({ key, value: values[key] ?? 0, fill: config[key].color }))
    .filter((d) => d.value > 0)
  if (data.length === 0) return <NoData>{empty}</NoData>
  return (
    <div className="grid gap-3">
      <div className="relative">
        <ChartContainer className="h-48" label={caption}>
          <R.PieChart>
            <R.Pie data={data} dataKey="value" nameKey="key" innerRadius="68%" outerRadius="95%" strokeWidth={2} />
            <R.Tooltip wrapperStyle={{ zIndex: 10 }} content={(p) => <ChartTooltipContent {...p} label="" config={config} />} />
          </R.PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-semibold tabular-nums">{total}</span>
          <span className="text-xs text-muted-foreground">{caption}</span>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        {Object.entries(config).map(([key, c]) => (
          <li key={key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: c.color }} />
            <span className="text-muted-foreground">{c.label}</span>
            <span className="ml-auto font-medium tabular-nums">{values[key] ?? 0}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Vertical bars over time; `stacked` puts the series on top of each other. */
export function Bars({
  data,
  config,
  label,
  stacked,
  format,
  reference,
}: {
  data: Record<string, unknown>[]
  config: ChartConfig
  label: string
  stacked?: boolean
  format?: (v: number) => string
  reference?: { value: number; label: string }
}) {
  const keys = Object.keys(config)
  return (
    <div className="grid gap-3">
      <ChartContainer label={label}>
        <R.BarChart data={data} margin={{ top: 16, right: 4, left: -12 }} accessibilityLayer>
          <R.CartesianGrid vertical={false} />
          <R.XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
          <R.YAxis tickLine={false} axisLine={false} allowDecimals={false} width={48} />
          <R.Tooltip content={(p) => <ChartTooltipContent {...p} config={config} format={format} />} />
          {reference && (
            <R.ReferenceLine
              y={reference.value}
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
            />
          )}
          {keys.map((k, i) => (
            <R.Bar
              key={k}
              dataKey={k}
              stackId={stacked ? "a" : undefined}
              fill={config[k].color}
              stroke="var(--card)"
              strokeWidth={stacked ? 1 : 0}
              radius={!stacked || i === keys.length - 1 ? [4, 4, 0, 0] : 0}
              maxBarSize={28}
            />
          ))}
        </R.BarChart>
      </ChartContainer>
      {keys.length > 1 && <ChartLegend config={config} />}
      {reference && (
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <span className="w-5 border-t-2 border-dashed border-muted-foreground" aria-hidden />
          {reference.label}: {format ? format(reference.value) : reference.value}
        </p>
      )}
    </div>
  )
}

/** Horizontal bars, one row per name. Several series are stacked. */
export function RankBars({
  data,
  config,
  label,
  max,
  format,
}: {
  data: Record<string, unknown>[]
  config: ChartConfig
  label: string
  max?: number
  format?: (v: number) => string
}) {
  const keys = Object.keys(config)
  const single = keys.length === 1
  // Negative values (net points) need room on the left for their number.
  const negative = data.some((d) => keys.some((k) => Number(d[k]) < 0))
  return (
    <div className="grid gap-3">
      <div style={{ height: Math.max(data.length * 36 + 16, 256) }}>
        <ChartContainer className="h-full" label={label}>
          <R.BarChart data={data} layout="vertical" margin={{ left: 0, right: 40 }} accessibilityLayer>
            <R.XAxis type="number" hide domain={[negative ? "dataMin" : 0, max ?? "auto"]} padding={{ left: negative ? 28 : 0 }} />
            <R.YAxis
              type="category"
              dataKey="name"
              width={96}
              tickLine={false}
              axisLine={false}
              tickFormatter={(n: string) => (n.length > 13 ? `${n.slice(0, 12)}…` : n)}
              interval={0}
            />
            <R.Tooltip content={(p) => <ChartTooltipContent {...p} config={config} format={format} />} />
            {keys.map((k) => (
              <R.Bar key={k} dataKey={k} stackId="a" fill={config[k].color} stroke="var(--card)" strokeWidth={single ? 0 : 1} radius={single ? 4 : 0} barSize={16}>
                {single && (
                  <R.LabelList dataKey={k} position="right" className="fill-foreground" formatter={(v: unknown) => (format ? format(Number(v)) : String(v))} />
                )}
              </R.Bar>
            ))}
          </R.BarChart>
        </ChartContainer>
      </div>
      {!single && <ChartLegend config={config} />}
    </div>
  )
}

/** Average rating per month on a 0–5 scale. */
export function RatingLine({ data }: { data: { label: string; rating: number }[] }) {
  const config: ChartConfig = { rating: { label: "Average rating", color: "var(--viz-1)" } }
  return (
    <ChartContainer label="Average quality rating per month, out of 5">
      <R.AreaChart data={data} margin={{ top: 16, right: 16, left: -12 }} accessibilityLayer>
        <R.CartesianGrid vertical={false} />
        <R.XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} padding={{ left: 16, right: 16 }} />
        <R.YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tickLine={false} axisLine={false} width={48} />
        <R.Tooltip content={(p) => <ChartTooltipContent {...p} config={config} format={(v) => `${v}/5`} />} />
        <R.Area dataKey="rating" type="monotone" stroke="var(--viz-1)" strokeWidth={2} fill="var(--viz-1)" fillOpacity={0.12} dot={{ r: 4, fill: "var(--viz-1)" }} />
      </R.AreaChart>
    </ChartContainer>
  )
}

export function Freshness({ updatedAt, fetching, onRefresh }: { updatedAt: number; fetching: boolean; onRefresh: () => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span aria-live="polite">
        {fetching ? "Updating…" : `Updated ${new Date(updatedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`}
      </span>
      <Button variant="outline" size="sm" onClick={onRefresh} disabled={fetching}>
        <RefreshCw className={cn("size-3.5", fetching && "animate-spin")} aria-hidden /> Refresh
      </Button>
    </div>
  )
}
