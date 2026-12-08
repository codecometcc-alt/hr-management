import * as React from "react"
import type { LucideIcon } from "lucide-react"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card"

type StatCardProps = {
  label: string
  /** Shown as an em dash until a real value is provided. */
  value?: React.ReactNode
  icon?: LucideIcon
  hint?: string
}

export function StatCard({ label, value, icon: Icon, hint }: StatCardProps) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        {Icon && (
          <CardAction>
            <Icon className="size-4 text-muted-foreground" aria-hidden />
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="gap-1">
        <p className="text-2xl font-semibold tracking-tight tabular-nums">
          {value ?? "—"}
        </p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}