import type { PostgrestError } from "@supabase/supabase-js"
import { ApiError } from "@/features/employees/api"
import { toast } from "sonner"
import type {
  LedgerEntry,
  Rule,
  RuleKind,
  RuleOptions,
  Category,
} from "@/features/points/types"
import { supabase } from "@/lib/supabase"

const BATCH = 1000

/** Business-rule errors are raised as P0001 with a readable message. */
function toApiError(error: PostgrestError, fallback: string) {
  if (error.code === "P0001")
    return new ApiError(error.message, {}, error.hint ?? undefined)
  if (/failed to fetch|network/i.test(error.message))
    return new ApiError(
      "Could not reach the server. Check your connection and try again."
    )
  return new ApiError(fallback)
}

async function rpc<T = void>(
  fn: string,
  args: Record<string, unknown> | undefined,
  fallback: string
) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) {
    console.error(fn, error) // the real database error
    throw toApiError(error, fallback)
  }
  return data as T
}

// ---- reads ---------------------------------------------------------------------

export async function listRules(): Promise<Rule[]> {
  const { data, error } = await supabase
    .from("point_rules")
    .select("*")
    .order("sort_order")
    .order("name")
  if (error) throw toApiError(error, "Could not load the point rules.")
  return data as Rule[]
}

/** Newest first. Row-level filtering means employees only get their own. */
export async function listLedger(employeeId?: string): Promise<LedgerEntry[]> {
  const all: LedgerEntry[] = []
  for (let from = 0; ; from += BATCH) {
    let query = supabase
      .from("point_ledger")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + BATCH - 1)
    if (employeeId) query = query.eq("employee_id", employeeId)
    const { data, error } = await query
    if (error) throw toApiError(error, "Could not load the points history.")
    all.push(...(data as LedgerEntry[]))
    if (data.length < BATCH) return all
  }
}

/**
 * Applies the automatic rules (attendance, deadlines, monthly rules and any
 * approvals not yet credited). Safe to call any time: nothing is ever
 * credited twice. Returns how many new entries were added.
 */
export const runChecks = () =>
  rpc<number>("points_run_checks", undefined, "Could not run the point checks.")

/** Runs the checks first so what is shown is up to date, then loads. */
export async function loadLedgerFresh(employeeId?: string) {
  await runChecks().catch(() => {
    toast.error("Points could not be updated", { id: "points-checks" })
  })
  return listLedger(employeeId)
}

// ---- admin actions ---------------------------------------------------------------

export type AddPointsInput = {
  employeeId: string
  ruleId: string
  points: number
  reason: string
  /** A new id per form; sending the same form twice records it once. */
  requestId: string
  taskId?: string | null
  attendanceId?: string | null
  reviewId?: number | null
  date?: string | null
}

export const addPoints = (input: AddPointsInput) =>
  rpc<number>(
    "points_add",
    {
      p_employee: input.employeeId,
      p_rule: input.ruleId,
      p_points: input.points,
      p_reason: input.reason,
      p_request: input.requestId,
      p_task: input.taskId ?? null,
      p_attendance: input.attendanceId ?? null,
      p_review: input.reviewId ?? null,
      p_date: input.date ?? null,
    },
    "Could not save the points."
  )

export const decideEntry = (id: number, approve: boolean, note?: string) =>
  rpc(
    "points_decide",
    { p_id: id, p_approve: approve, p_note: note ?? null },
    "Could not save the decision."
  )

export const reverseEntry = (id: number, reason: string) =>
  rpc<number>(
    "points_reverse",
    { p_id: id, p_reason: reason },
    "Could not reverse the entry."
  )

export type RuleInput = {
  id: string | null
  name: string
  description: string
  points: number
  kind: RuleKind
  category: Category
  active: boolean
  requiresApproval: boolean
  threshold: number | null
  options: RuleOptions
}

export const saveRule = (input: RuleInput) =>
  rpc<string>(
    "points_save_rule",
    {
      p_id: input.id,
      p_name: input.name,
      p_description: input.description,
      p_points: input.points,
      p_kind: input.kind,
      p_category: input.category,
      p_active: input.active,
      p_requires_approval: input.requiresApproval,
      p_threshold: input.threshold,
      p_options: input.options,
    },
    "Could not save the rule."
  )

export const setRuleActive = (id: string, active: boolean) =>
  rpc(
    "points_set_rule_active",
    { p_id: id, p_active: active },
    "Could not switch the rule."
  )

export const deleteRule = (id: string) =>
  rpc("points_delete_rule", { p_id: id }, "Could not delete the rule.")
