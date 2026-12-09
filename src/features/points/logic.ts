import type { LedgerEntry, Rule, Trigger } from "@/features/points/types"
import { weekdays } from "@/features/points/types"

export type Entry = {
  amount: number
  status: string
  created_at: string
  reverses_id?: number | null
  reversed_by_id?: number | null
}

/** A reversal and the entry it undoes cancel out, so neither counts as earned or deducted. */
const isCancelled = (r: Entry) => r.reverses_id != null || r.reversed_by_id != null

const monthFormat = (timeZone?: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" })

/** `YYYY-MM` of an instant in the company time zone. */
export const monthOf = (iso: string, timeZone?: string) =>
  monthFormat(timeZone).format(new Date(iso)).slice(0, 7)

/** Totals come from posted ledger entries only; no balance is ever stored. */
export function summarize(rows: Entry[], timeZone?: string) {
  const format = monthFormat(timeZone)
  const months: Record<string, number> = {}
  let earned = 0
  let deducted = 0
  for (const r of rows.filter((r) => r.status === "posted")) {
    if (isCancelled(r)) continue
    if (r.amount > 0) earned += r.amount
    else deducted -= r.amount
    const m = format.format(new Date(r.created_at)).slice(0, 7)
    months[m] = (months[m] ?? 0) + r.amount
  }
  return { earned, deducted, balance: earned - deducted, months }
}

export type MonthBar = { month: string; earned: number; deducted: number; net: number }

/** The last `count` months up to `now`, oldest first, including empty months. */
export function monthlyBars(rows: Entry[], count: number, timeZone?: string, now = new Date()): MonthBar[] {
  const current = monthOf(now.toISOString(), timeZone)
  const [y, m] = current.split("-").map(Number)
  const bars: MonthBar[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1))
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
    bars.push({ month: key, earned: 0, deducted: 0, net: 0 })
  }
  const byMonth = new Map(bars.map((b) => [b.month, b]))
  for (const r of rows) {
    if (r.status !== "posted" || isCancelled(r)) continue
    const bar = byMonth.get(monthOf(r.created_at, timeZone))
    if (!bar) continue
    if (r.amount > 0) bar.earned += r.amount
    else bar.deducted -= r.amount
    bar.net += r.amount
  }
  return bars
}

export const monthLabel = (month: string, style: "short" | "long" = "short") => {
  const [y, m] = month.split("-").map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: style,
    ...(style === "long" ? { year: "numeric" } : {}),
  })
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0")

// ---- rules in plain words ------------------------------------------------------------

/** What the threshold number means for each automatic rule, for the settings form. */
export const thresholdFields: Partial<
  Record<Trigger, { label: string; hint: string; min: number; max: number; step: number; suffix: string }>
> = {
  task_early: { label: "Submitted at least", hint: "Hours before the deadline. 0 means any time before it.", min: 0, max: 720, step: 1, suffix: "hours early" },
  quality_high: { label: "Rating of at least", hint: "Overall rating of the approved work review.", min: 1, max: 5, step: 0.1, suffix: "out of 5" },
  quality_exceptional: { label: "Rating of at least", hint: "Overall rating of the approved work review.", min: 1, max: 5, step: 0.1, suffix: "out of 5" },
  consistent_month: { label: "Monthly average of at least", hint: "Average overall rating across the month.", min: 1, max: 5, step: 0.1, suffix: "out of 5" },
  attendance_month: { label: "Late arrivals allowed", hint: "Most late check-ins a month can have and still earn this.", min: 0, max: 31, step: 1, suffix: "per month" },
  late_month: { label: "Deduct from", hint: "Deducted once in a month when late check-ins reach this number.", min: 1, max: 31, step: 1, suffix: "late arrivals" },
  deadline_missed: { label: "Grace period", hint: "Hours after the deadline before the deduction applies.", min: 0, max: 720, step: 1, suffix: "hours" },
}

const n = (v: number | null | undefined, fallback: number) => Number(v ?? fallback)
const rating = (v: number | null | undefined, fallback: number) => `${Number(n(v, fallback).toFixed(1))}/5`

export function workDaysText(days: number[] | undefined) {
  const list = days?.length ? days : [1, 2, 3, 4, 5, 6]
  const sorted = [...list].sort()
  const contiguous = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1)
  const name = (v: number) => weekdays.find((w) => w.value === v)?.short ?? "?"
  if (contiguous && sorted.length > 2) return `${name(sorted[0])}–${name(sorted[sorted.length - 1])}`
  return sorted.map(name).join(", ")
}

/** One sentence: when does this rule give or take points? */
export function ruleCondition(rule: Rule): string {
  const t = rule.threshold
  const o = rule.options ?? {}
  switch (rule.trigger) {
    case "task_completed":
      return "The admin approves a task the employee submitted."
    case "task_early":
      return n(t, 0) > 0
        ? `An approved task was submitted at least ${n(t, 0)} hours before its deadline.`
        : "An approved task was submitted before its deadline."
    case "quality_high":
      return `An approved work review is rated ${rating(t, 4)} or higher.`
    case "quality_exceptional":
      return `An approved work review is rated ${rating(t, 4.8)} or higher. Given instead of the high-quality bonus.`
    case "consistent_month":
      return `The month's average rating is ${rating(t, 4)} or higher across at least ${o.min_reviews ?? 3} approved tasks.`
    case "attendance_month":
      return `A month with at least ${o.min_days ?? 20} days present, no unauthorized absences and ${
        n(t, 0) === 0 ? "no late arrivals" : `at most ${n(t, 0)} late arrivals`
      }.`
    case "late_month":
      return `Late check-ins reach ${n(t, 3)} in a month. Deducted once per month.`
    case "absence":
      return `A working day (${workDaysText(o.work_days)}) with no check-in and no approved leave.`
    case "deadline_missed":
      return n(t, 0) > 0
        ? `An assigned task is not submitted within ${n(t, 0)} hours after its deadline.`
        : "An assigned task is not submitted by its deadline."
    default:
      return rule.description || "Added by the admin with a reason."
  }
}

/** When the system looks at it. */
export function ruleSchedule(rule: Rule): string {
  switch (rule.trigger) {
    case "task_completed":
    case "task_early":
    case "quality_high":
    case "quality_exceptional":
      return "Automatic · when work is approved"
    case "consistent_month":
    case "attendance_month":
      return "Automatic · after each month ends"
    case "late_month":
    case "absence":
    case "deadline_missed":
      return "Automatic · checked every hour"
    default:
      return "Manual · added by the admin"
  }
}

/** The points a rule gives, in words ("Task's reward, or 10"). */
export function rulePointsText(rule: Rule) {
  const sign = rule.kind === "deduction" ? "−" : "+"
  if (rule.trigger === "task_completed" && (rule.options?.use_task_reward ?? true))
    return `Task's reward points (${sign}${rule.points} if none set)`
  return `${sign}${rule.points} points`
}

// ---- entries in plain words --------------------------------------------------------------

/** Short heading for an entry: the rule, or what kind of correction it is. */
export function entryTitle(e: LedgerEntry) {
  if (e.reverses_id) return "Reversal"
  return e.rule_name ?? (e.details?.rule_name as string | undefined) ?? "Points adjustment"
}

/** Who or what created the entry. */
export function entrySource(e: LedgerEntry) {
  if (!e.created_by) return e.reverses_id ? "Automatic correction" : "Automatic"
  return `Added by ${e.created_by_name ?? "Admin"}`
}

export type HistoryFilter = {
  employeeId: string
  type: "all" | "awards" | "deductions" | "pending"
  category: string
  /** `YYYY-MM`, or "" for all months. */
  month: string
}

export const emptyFilter: HistoryFilter = { employeeId: "", type: "all", category: "", month: "" }

export function filterEntries(rows: LedgerEntry[], f: HistoryFilter, timeZone?: string) {
  return rows.filter(
    (e) =>
      (!f.employeeId || e.employee_id === f.employeeId) &&
      (f.type === "all" ||
        (f.type === "awards" && e.amount > 0) ||
        (f.type === "deductions" && e.amount < 0) ||
        (f.type === "pending" && e.status === "pending")) &&
      (!f.category || e.category === f.category) &&
      (!f.month || monthOf(e.created_at, timeZone) === f.month)
  )
}

/** Per-employee totals for the balances table. */
export function balancesByEmployee(rows: LedgerEntry[], timeZone?: string, now = new Date()) {
  const current = monthOf(now.toISOString(), timeZone)
  const map = new Map<string, { earned: number; deducted: number; balance: number; month: number; pending: number }>()
  for (const e of rows) {
    const b = map.get(e.employee_id) ?? { earned: 0, deducted: 0, balance: 0, month: 0, pending: 0 }
    if (e.status === "pending") b.pending += 1
    if (e.status === "posted" && !isCancelled(e)) {
      if (e.amount > 0) b.earned += e.amount
      else b.deducted -= e.amount
      b.balance += e.amount
      if (monthOf(e.created_at, timeZone) === current) b.month += e.amount
    }
    map.set(e.employee_id, b)
  }
  return map
}