import {
  CalendarCheck,
  ClipboardCheck,
  Clock,
  Lightbulb,
  ListChecks,
  ShieldAlert,
  Sparkles,
  Star,
  type LucideIcon,
} from "lucide-react"

export type RuleKind = "award" | "deduction"

export type Category =
  | "task"
  | "deadline"
  | "quality"
  | "performance"
  | "attendance"
  | "initiative"
  | "policy"
  | "other"

/** Automatic rules. Rules without a trigger are only used by hand. */
export type Trigger =
  | "task_completed"
  | "task_early"
  | "quality_high"
  | "quality_exceptional"
  | "consistent_month"
  | "attendance_month"
  | "late_month"
  | "absence"
  | "deadline_missed"

export type RuleOptions = {
  use_task_reward?: boolean
  min_reviews?: number
  min_days?: number
  /** ISO weekdays, 1 = Monday … 7 = Sunday. */
  work_days?: number[]
  /** `YYYY-MM-DD` dates. */
  holidays?: string[]
}

/** A row of `point_rules`. */
export type Rule = {
  id: string
  name: string
  description: string
  points: number
  kind: RuleKind
  category: Category
  active: boolean
  requires_approval: boolean
  trigger: Trigger | null
  threshold: number | null
  options: RuleOptions
  active_since: string | null
  sort_order: number
}

export type EntryStatus = "pending" | "posted" | "rejected"

/** A row of the `point_ledger` view: a ledger entry plus the names behind it. */
export type LedgerEntry = {
  id: number
  employee_id: string
  amount: number
  category: Category | string
  reason: string
  status: EntryStatus
  source_key: string
  task_id: string | null
  attendance_id: string | null
  review_id: number | null
  rule_id: string | null
  reverses_id: number | null
  details: Record<string, unknown>
  created_by: string | null
  created_at: string
  decided_by: string | null
  decided_at: string | null
  decision_note: string | null
  rule_name: string | null
  rule_trigger: Trigger | null
  task_title: string | null
  work_date: string | null
  review_overall: number | null
  employee_name: string
  created_by_name: string | null
  decided_by_name: string | null
  reversed_by_id: number | null
}

export const categories: Record<Category, { label: string; icon: LucideIcon }> = {
  task: { label: "Tasks", icon: ListChecks },
  deadline: { label: "Deadlines", icon: Clock },
  quality: { label: "Work quality", icon: ClipboardCheck },
  performance: { label: "Performance", icon: Star },
  attendance: { label: "Attendance", icon: CalendarCheck },
  initiative: { label: "Initiative", icon: Lightbulb },
  policy: { label: "Policy", icon: ShieldAlert },
  other: { label: "Other", icon: Sparkles },
}

export function categoryOf(value: string) {
  return categories[value as Category] ?? categories.other
}

export const weekdays = [
  { value: 1, short: "Mon" },
  { value: 2, short: "Tue" },
  { value: 3, short: "Wed" },
  { value: 4, short: "Thu" },
  { value: 5, short: "Fri" },
  { value: 6, short: "Sat" },
  { value: 7, short: "Sun" },
] as const