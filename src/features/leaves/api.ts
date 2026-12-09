import { supabase } from "@/lib/supabase"
import type {
  LeaveBalance,
  LeaveDayRow,
  LeaveEvent,
  LeaveInput,
  LeaveRequest,
  LeaveSettings,
  LeaveSummary,
} from "./types"

type Result<T> = { data: T | null; error: { message: string } | null }

function unwrap<T>(res: Result<T>): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listLeaveRequests(employeeId?: string) {
  let q = supabase.from("leave_requests").select("*").order("created_at", { ascending: false }).limit(500)
  if (employeeId) q = q.eq("employee_id", employeeId)
  return unwrap(await q) as LeaveRequest[]
}

export async function listLeaveEvents(requestId: string) {
  const res = await supabase.from("leave_events").select("*").eq("request_id", requestId).order("created_at")
  return unwrap(res) as LeaveEvent[]
}

/** Approved leave per day. Row-level security limits employees to their own rows. */
export async function listLeaveDays(from?: string, to?: string, employeeId?: string) {
  let q = supabase.from("daily_leave").select("*").order("leave_date").limit(500)
  if (from) q = q.gte("leave_date", from)
  if (to) q = q.lte("leave_date", to)
  if (employeeId) q = q.eq("employee_id", employeeId)
  return unwrap(await q) as LeaveDayRow[]
}

export async function getLeaveSettings() {
  const res = await supabase.from("leave_settings").select("default_days, working_days").single()
  return unwrap(res) as LeaveSettings
}

/** employeeId undefined: the signed-in employee, or the whole team for an admin. */
export async function getLeaveSummary(employeeId: string | undefined, year: number) {
  const res = await supabase.rpc("leave_summary", { p_employee: employeeId ?? null, p_year: year })
  const rows = unwrap(res) as LeaveSummary[]
  return rows[0]
}

export async function getLeaveBalances(year: number) {
  return unwrap(await supabase.rpc("leave_balances", { p_year: year })) as LeaveBalance[]
}

export async function requestLeave(v: LeaveInput) {
  unwrap(
    await supabase.rpc("request_leave", {
      p_type: v.type, p_start: v.start, p_end: v.end, p_part: v.part, p_reason: v.reason,
    })
  )
}

export async function assignLeave(employeeId: string, v: LeaveInput) {
  unwrap(
    await supabase.rpc("assign_leave", {
      p_employee: employeeId, p_type: v.type, p_start: v.start, p_end: v.end, p_part: v.part, p_reason: v.reason,
    })
  )
}

export async function decideLeave(id: string, approve: boolean, note: string) {
  unwrap(await supabase.rpc("decide_leave", { p_request: id, p_approve: approve, p_note: note }))
}

export async function editLeave(id: string, v: LeaveInput, changeReason: string) {
  unwrap(
    await supabase.rpc("edit_leave", {
      p_request: id, p_type: v.type, p_start: v.start, p_end: v.end, p_part: v.part,
      p_reason: v.reason, p_change_reason: changeReason,
    })
  )
}

export async function cancelLeave(id: string, note: string) {
  unwrap(await supabase.rpc("cancel_leave", { p_request: id, p_note: note }))
}

/** days = null removes the custom allocation, so the employee gets the default again. */
export async function setEntitlement(employeeId: string, year: number, days: number | null) {
  unwrap(await supabase.rpc("set_leave_entitlement", { p_employee: employeeId, p_year: year, p_days: days }))
}

export async function setLeaveSettings(defaultDays: number, workingDays: number[]) {
  unwrap(await supabase.rpc("set_leave_settings", { p_default: defaultDays, p_working: workingDays }))
}