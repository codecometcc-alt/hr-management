export type LeaveType = "casual" | "sick" | "annual" | "unpaid"
export type DayPart = "full" | "first_half" | "second_half"
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled"
export type LeaveEventKind = "requested" | "assigned" | "approved" | "rejected" | "cancelled" | "edited"

export type LeaveRequest = {
  id: string
  employee_id: string
  leave_type: LeaveType
  start_date: string
  end_date: string
  day_part: DayPart
  days: number
  reason: string
  status: LeaveStatus
  source: "request" | "assigned"
  decided_by: string | null
  decided_at: string | null
  decision_note: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export type LeaveEvent = {
  id: string
  request_id: string
  kind: LeaveEventKind
  actor_id: string | null
  note: string | null
  created_at: string
}

export type LeaveSummary = {
  allocated: number
  used: number
  remaining: number
  pending_days: number
  pending_requests: number
  approved_requests: number
  rejected_requests: number
}

export type LeaveBalance = {
  employee_id: string
  allocated: number
  is_custom: boolean
  used: number
  pending_days: number
}

export type LeaveSettings = { default_days: number; working_days: number[] }

export type LeaveDayRow = {
  employee_id: string
  leave_date: string
  day_part: DayPart
  day_value: number
  leave_type: LeaveType
  request_id: string
}

/** What the request and admin forms edit. Dates are YYYY-MM-DD. */
export type LeaveInput = {
  type: LeaveType
  part: DayPart
  start: string
  end: string
  reason: string
}