import * as React from "react"
import * as Recharts from "recharts"
import { cn } from "@/lib/utils"
import "./chart.css"

/** shadcn-style chart wrapper around Recharts. */
export type ChartConfig = Record<string, { label: string; color: string }>

export function ChartContainer({
  className,
  label,
  children,
}: {
  className?: string
  /** What the chart shows, for screen readers. */
  label: string
  children: React.ReactElement
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "h-64 w-full text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line]:stroke-border [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted/60 [&_.recharts-reference-line_line]:stroke-muted-foreground [&_.recharts-sector]:stroke-card [&_.recharts-surface]:outline-none",
        className
      )}
    >
      <Recharts.ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}>
        {children}
      </Recharts.ResponsiveContainer>
    </div>
  )
}

type TooltipProps = {
  active?: boolean
  label?: React.ReactNode
  payload?: readonly { name?: unknown; dataKey?: unknown; value?: unknown; payload?: { fill?: string } }[]
  config: ChartConfig
  format?: (value: number) => string
}

export function ChartTooltipContent({ active, label, payload, config, format }: TooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="grid min-w-36 gap-1.5 rounded-lg bg-card px-3 py-2 text-xs text-card-foreground shadow-md ring-1 ring-foreground/10">
      {label !== undefined && label !== "" && <p className="font-medium">{label}</p>}
      {payload.map((item) => {
        const key = String(config[String(item.dataKey)] ? item.dataKey : item.name)
        const series = config[key]
        const value = Number(item.value)
        return (
          <p key={key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-sm" style={{ background: series?.color ?? item.payload?.fill }} />
            <span className="text-muted-foreground">{series?.label ?? key}</span>
            <span className="ml-auto pl-3 font-medium tabular-nums">{format ? format(value) : value}</span>
          </p>
        )
      })}
    </div>
  )
}

export function ChartLegend({ config, keys }: { config: ChartConfig; keys?: string[] }) {
  return (
    <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {(keys ?? Object.keys(config)).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: config[k].color }} />
          {config[k].label}
        </li>
      ))}
    </ul>
  )
}
