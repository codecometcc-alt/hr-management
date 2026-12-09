import { METRIC_DEFS, changeOf, metricRows, type MetricDef, type Unit } from "@/features/monthly-reviews/logic"
import type { MonthMetrics, MonthlyReview } from "@/features/monthly-reviews/types"

type Cell = string | number | null

/** RFC 4180 CSV with a BOM so Excel reads UTF-8 correctly. */
export function toCsv(rows: Cell[][]) {
  const cell = (v: Cell) => {
    if (v === null) return ""
    const s = String(v)
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n")
}

/** Spreadsheet-friendly numbers: percent as 0–100, durations as hours. */
export function csvValue(unit: Unit, v: number | null) {
  if (v === null) return null
  if (unit === "percent") return Math.round(v * 1000) / 10
  if (unit === "duration") return Math.round((v / 3600) * 100) / 100
  return Math.round(v * 10) / 10
}

const suffix: Record<Unit, string> = { percent: " (%)", duration: " (hours)", score: " (/5)", count: "", points: "" }
export const metricLabel = (d: Pick<MetricDef, "label" | "unit">) => `${d.label}${suffix[d.unit]}`

/** One published or draft review as a sheet: details, the metrics table, then the written parts. */
export function reviewCsvRows(args: {
  employeeName: string
  employeeCode: string
  review: Pick<MonthlyReview, "month" | "status" | "achievements" | "improvements" | "feedback" | "published_at">
  current: MonthMetrics
  previous: MonthMetrics | null
}): Cell[][] {
  const { employeeName, employeeCode, review, current, previous } = args
  return [
    ["Employee", employeeName],
    ["Employee ID", employeeCode],
    ["Month", review.month],
    ["Status", review.status],
    ["Published", review.published_at],
    [],
    ["Metric", "Previous month", "This month", "Change"],
    ...metricRows(current, previous).map((r): Cell[] => [
      metricLabel(r),
      csvValue(r.unit, r.previous),
      csvValue(r.unit, r.current),
      csvValue(r.unit, changeOf(r)),
    ]),
    [],
    ["Achievements", review.achievements],
    ["Areas to improve", review.improvements],
    ["Feedback", review.feedback],
  ]
}

export type TeamRow = { name: string; code: string; status: string; metrics: MonthMetrics | null }

/** One line per employee, one column per metric. Columns come from the same list the screens use. */
export function teamCsvRows(month: string, rows: TeamRow[]): Cell[][] {
  return [
    ["Employee", "Employee ID", "Month", "Review status", ...METRIC_DEFS.map(metricLabel)],
    ...rows.map((r): Cell[] => [
      r.name,
      r.code,
      month,
      r.status,
      ...METRIC_DEFS.map((d) => (r.metrics ? csvValue(d.unit, d.pick(r.metrics)) : null)),
    ]),
  ]
}

export function downloadCsv(filename: string, rows: Cell[][]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const safeFileName = (text: string) => text.replace(/[^A-Za-z0-9._-]+/g, "_")

/** Opens the print dialog (choose "Save as PDF"). The title becomes the suggested file name. */
export function printAs(title: string) {
  const previous = document.title
  document.title = title
  const restore = () => {
    document.title = previous
    window.removeEventListener("afterprint", restore)
  }
  window.addEventListener("afterprint", restore)
  window.print()
}