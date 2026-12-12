import type { PostgrestError } from "@supabase/supabase-js"
import { ApiError } from "@/features/employees/api"
import { supabase } from "@/lib/supabase"
import type {
  AttendanceCorrection,
  AttendanceFilters,
  AttendanceRecord,
  AttendanceSettings,
  AttendanceState,
  BreakSession,
  SettingsInput,
} from "@/features/attendance/types"

export const PAGE_SIZE = 20

/**
 * The database raises business-rule errors with SQLSTATE P0001, a readable
 * message, and a machine code in `hint`. Anything else is not safe to show.
 */
function toApiError(error: PostgrestError, fallback: string) {
  if (error.code === "P0001" && error.hint)
    return new ApiError(error.message, {}, error.hint)
  if (/failed to fetch|network/i.test(error.message))
    return new ApiError("Could not reach the server. Check your connection and try again.")
  return new ApiError(fallback)
}

async function rpc<T>(
  fn: string,
  args: Record<string, unknown> | undefined,
  fallback: string
): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw toApiError(error, fallback)
  return data as T
}

// ---- employee actions (each returns the refreshed state) ---------------------

export const getMyState = () =>
  rpc<AttendanceState>("attendance_my_state", undefined, "Could not load your attendance.")
export const checkIn = () =>
  rpc<AttendanceState>("attendance_check_in", undefined, "Could not check you in.")
export const checkOut = () =>
  rpc<AttendanceState>("attendance_check_out", undefined, "Could not check you out.")
export const startBreak = () =>
  rpc<AttendanceState>("break_start", undefined, "Could not start the break.")
export const pauseBreak = () =>
  rpc<AttendanceState>("break_pause", undefined, "Could not pause the break.")
export const resumeBreak = () =>
  rpc<AttendanceState>("break_resume", undefined, "Could not resume the break.")
export const endBreak = () =>
  rpc<AttendanceState>("break_end", undefined, "Could not end the break.")

// ---- reads: straight from the views, restricted by row-level security --------

export async function listAttendance(
  filters: AttendanceFilters,
  page: number
): Promise<{ rows: AttendanceRecord[]; total: number }> {
  let query = supabase
    .from("attendance_overview")
    .select("*", { count: "exact" })
    .order("work_date", { ascending: false })
    .order("check_in_at", { ascending: false })
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
  if (filters.employeeId) query = query.eq("employee_id", filters.employeeId)
  if (filters.from) query = query.gte("work_date", filters.from)
  if (filters.to) query = query.lte("work_date", filters.to)
  const { data, error, count } = await query
  if (error) throw toApiError(error, "Could not load attendance.")
  return { rows: (data ?? []) as AttendanceRecord[], total: count ?? 0 }
}

export async function listBreaks(attendanceId: string): Promise<BreakSession[]> {
  const { data, error } = await supabase
    .from("break_overview")
    .select("*")
    .eq("attendance_id", attendanceId)
    .order("started_at", { ascending: true })
  if (error) throw toApiError(error, "Could not load breaks.")
  return data as BreakSession[]
}

export async function listCorrections(
  attendanceId: string
): Promise<AttendanceCorrection[]> {
  const { data, error } = await supabase
    .from("attendance_corrections")
    .select("*")
    .eq("attendance_id", attendanceId)
    .order("created_at", { ascending: false })
  if (error) throw toApiError(error, "Could not load corrections.")
  return data as AttendanceCorrection[]
}

export async function getSettings(): Promise<AttendanceSettings> {
  const { data, error } = await supabase
    .from("attendance_settings")
    .select("*")
    .single()
  if (error) throw toApiError(error, "Could not load the settings.")
  return data as AttendanceSettings
}

// ---- admin actions ------------------------------------------------------------

/** Times are wall-clock `YYYY-MM-DDTHH:mm` in the company time zone. */
export function correctAttendance(input: {
  id: string
  checkIn: string
  checkOut: string | null
  reason: string
}) {
  return rpc<AttendanceRecord>(
    "admin_correct_attendance",
    {
      p_attendance_id: input.id,
      p_check_in: input.checkIn,
      p_check_out: input.checkOut,
      p_reason: input.reason,
    },
    "Could not save the correction."
  )
}

export function updateSettings(input: SettingsInput) {
  return rpc<AttendanceSettings>(
    "admin_update_attendance_settings",
    {
      p_expected_start_time: input.expected_start_time,
      p_work_minutes: input.work_minutes,
      p_break_allowance_minutes: input.break_allowance_minutes,
      p_late_grace_minutes: input.late_grace_minutes,
      p_timezone: input.timezone,
    },
    "Could not save the settings."
  )
}

/** Every attendance row matching the filters, read 1000 at a time (one request for most ranges). */
export async function listAttendanceAll(filters: AttendanceFilters): Promise<AttendanceRecord[]> {
  const BATCH = 1000
  const all: AttendanceRecord[] = []
  for (let from = 0; ; from += BATCH) {
    let query = supabase
      .from("attendance_overview")
      .select("*")
      .order("work_date", { ascending: false })
      .order("check_in_at", { ascending: false })
      .order("id")
      .range(from, from + BATCH - 1)
    if (filters.employeeId) query = query.eq("employee_id", filters.employeeId)
    if (filters.from) query = query.gte("work_date", filters.from)
    if (filters.to) query = query.lte("work_date", filters.to)
    const { data, error } = await query
    if (error) throw toApiError(error, "Could not load attendance.")
    all.push(...(data as AttendanceRecord[]))
    if (data.length < BATCH) return all
  }
}

/** Breaks that are running or paused right now (admin sees everyone's). */
export async function listActiveBreaks(): Promise<BreakSession[]> {
  const { data, error } = await supabase.from("break_overview").select("*").neq("status", "ended")
  if (error) throw toApiError(error, "Could not load breaks.")
  return data as BreakSession[]
}
