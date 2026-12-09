import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { STATUS_LABELS } from "./logic"
import type { LeaveStatus } from "./types"

const variants = {
  pending: "warning",
  approved: "success",
  rejected: "destructive",
  cancelled: "secondary",
} as const

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  return <Badge variant={variants[status]}>{STATUS_LABELS[status]}</Badge>
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  )
}