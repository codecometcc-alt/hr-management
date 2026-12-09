import * as React from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { monthLabel } from "@/features/points/logic"
import { monthly, score } from "@/features/reviews/logic"
import { cn } from "@/lib/utils"

export type BarItem = {
  key: string
  label: string
  value: number
  max: number
  text: string
  tone?: "default" | "warning" | "destructive"
}

const tones = { default: "bg-primary", warning: "bg-warning", destructive: "bg-destructive" } as const

export function BarRows({ items, empty }: { items: BarItem[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="grid gap-2">
      {items.map((i) => (
        <li key={i.key} className="grid grid-cols-[5rem_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-muted-foreground">{i.label}</span>
          <span className="h-2 overflow-hidden rounded bg-muted" role="img" aria-label={`${i.label}: ${i.text}`}>
            <span
              className={cn("block h-2 rounded", tones[i.tone ?? "default"])}
              style={{ width: `${i.max > 0 ? Math.min(100, Math.max(0, (i.value / i.max) * 100)) : 0}%` }}
            />
          </span>
          <span className="text-right tabular-nums">{i.text}</span>
        </li>
      ))}
    </ul>
  )
}

export function ChartCard({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

/** Average approved rating per month, last six months. */
export function QualityTrend({
  rows,
  timeZone,
}: {
  rows: { overall: number; created_at: string }[]
  timeZone?: string
}) {
  const items = monthly(rows, timeZone)
    .slice(-6)
    .map((m): BarItem => ({
      key: m.month,
      label: monthLabel(m.month),
      value: m.score,
      max: 5,
      text: `${score(m.score)} (${m.count})`,
    }))
  return (
    <ChartCard title="Monthly quality" description="Average approved-work rating per month, with the number of reviews.">
      <BarRows items={items} empty="No approved work reviews yet." />
    </ChartCard>
  )
}