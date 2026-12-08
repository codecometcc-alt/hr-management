/**
 * Attendance data. Every record belongs to an employee through `employee_id`,
 * which is `employees.id` (see features/employees/types.ts). Employee names and
 * photos are always read from that record, never copied here.
 */

export type AttendanceSettings = {
  /** `HH:MM:SS` wall-clock time in `timezone`. */
  expected_start_time: string
  work_minutes: number
  break_allowance_minutes: number
  late_grace_minutes: number
  timezone: string
  updated_at?: string
}

/** A row of the `attendance_overview` view: the stored day plus computed totals. */
export type AttendanceRecord = {
  id: string
  employee_id: string
  /** `YYYY-MM-DD`, the day in the company time zone. */
  work_date: string
  check_in_at: string
  check_out_at: string | null
  expected_start_at: string
  expected_end_at: string
  grace_minutes: number
  break_allowance_seconds: number
  is_late: boolean
  late_minutes: number
  early_departure_minutes: number
  is_early_departure: boolean
  is_corrected: boolean
  is_open: boolean
  created_at: string
  updated_at: string
  work_seconds: number
  break_seconds: number
  break_count: number
  productive_seconds: number
  remaining_break_seconds: number
  break_over_seconds: number
}

export type BreakStatus = "running" | "paused" | "ended"

/** A row of the `break_overview` view. */
export type BreakSession = {
  id: string
  attendance_id: string
  employee_id: string
  status: BreakStatus
  started_at: string
  ended_at: string | null
  auto_closed: boolean
  /** Time that actually counted; paused time is excluded. */
  duration_seconds: number
  pause_count: number
  /** Start of the segment that is counting right now (running breaks only). */
  running_since: string | null
}

/** What the employee screen needs, returned by every attendance action. */
export type AttendanceState = {
  now: string
  today: string
  settings: AttendanceSettings
  attendance: AttendanceRecord | null
  /** An unfinished session from an earlier day that only an admin can close. */
  stale_open: boolean
  breaks: BreakSession[]
}

export type AttendanceCorrection = {
  id: string
  attendance_id: string
  corrected_by: string
  reason: string
  old_check_in_at: string
  old_check_out_at: string | null
  new_check_in_at: string
  new_check_out_at: string | null
  created_at: string
}

export type SettingsInput = {
  expected_start_time: string
  work_minutes: number
  break_allowance_minutes: number
  late_grace_minutes: number
  timezone: string
}

export type AttendanceFilters = {
  employeeId?: string
  /** `YYYY-MM-DD`, inclusive. */
  from?: string
  to?: string
}