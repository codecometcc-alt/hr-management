import { describe, expect, it } from "vitest"
import type { AttendanceRecord, BreakSession } from "@/features/attendance/types"
import type { Employee } from "@/features/employees/types"
import type { LeaveDayRow } from "@/features/leaves/types"
import type { Review } from "@/features/reviews/api"
import type { Task } from "@/features/tasks/types"
import {
  absenceCutoffPassed,
  attendanceIssues,
  attendanceToday,
  employeeMetrics,
  rankings,
  taskCounts,
} from "./logic"

const emp = (id: string): Employee =>
  ({ id, role: "employee", status: "active", joining_date: "2026-01-01", full_name: id }) as Employee
const staff = [emp("e1"), emp("e2"), emp("e3")]
const today = "2026-12-09" // a Wednesday

const rec = (over: Partial<AttendanceRecord>) =>
  ({ id: "a", employee_id: "e1", work_date: today, is_open: true, is_late: false, break_over_seconds: 0, ...over }) as AttendanceRecord
const records = [rec({ id: "a1", employee_id: "e1", is_late: true }), rec({ id: "a2", employee_id: "e2" })]
const activeBreaks = [{ attendance_id: "a2" }] as BreakSession[]
const leave = [{ employee_id: "e3" }] as LeaveDayRow[]
const base = { staff, records, activeBreaks, today, workingDays: [1, 2, 3, 4, 5], cutoffPassed: true }

describe("attendance today", () => {
  it("splits present, working, break, late and leave", () => {
    expect(attendanceToday({ ...base, leave })).toMatchObject({
      total: 3, present: 2, working: 1, onBreak: 1, late: 1, onLeave: 1, absent: 0,
    })
  })
  it("counts a person with no check-in and no leave as absent", () => {
    expect(attendanceToday({ ...base, leave: [] }).absent).toBe(1)
  })
  it("does not call anyone absent before start + grace", () => {
    expect(attendanceToday({ ...base, leave: [], cutoffPassed: false })).toMatchObject({ absent: 0, notYetIn: 1 })
  })
  it("has no absences on a non-working day", () => {
    expect(attendanceToday({ ...base, leave: [], today: "2026-12-12", records: [] }).absent).toBe(0)
  })
  it("someone checked in who is also on half-day leave is present, not on leave", () => {
    const r = attendanceToday({ ...base, leave: [{ employee_id: "e1" }] as LeaveDayRow[] })
    expect(r.present).toBe(2)
    expect(r.onLeave).toBe(0)
  })
})

describe("cutoff", () => {
  const s = { expected_start_time: "09:00:00", late_grace_minutes: 10, timezone: "Asia/Kolkata" }
  it("is 09:10 company time", () => {
    expect(absenceCutoffPassed(s, new Date("2026-12-09T03:39:00Z"))).toBe(false) // 09:09 IST
    expect(absenceCutoffPassed(s, new Date("2026-12-09T03:40:00Z"))).toBe(true) // 09:10 IST
  })
})

describe("attendance issues", () => {
  it("flags unclosed old sessions and breaks over the allowance today", () => {
    const rows = [
      rec({ id: "old", work_date: "2026-12-07" }),
      rec({ id: "over", employee_id: "e2", break_over_seconds: 600 }),
      rec({ id: "fine", employee_id: "e3" }),
    ]
    expect(attendanceIssues(rows, new Set(["e1", "e2", "e3"]), today).map((i) => i.id)).toEqual(["old", "over"])
  })
})

const task = (over: Partial<Task>) =>
  ({ assignee_id: "e1", is_personal: false, status: "in_progress", display_status: "in_progress", due_at: "2026-12-01T00:00:00Z", ...over }) as Task

describe("task counts", () => {
  it("uses the same buckets as the Tasks page", () => {
    const c = taskCounts([
      task({}),
      task({ status: "completed", display_status: "completed" }),
      task({ display_status: "overdue" }),
      task({ status: "under_review", display_status: "under_review" }),
      task({ status: "needs_revision", display_status: "needs_revision" }),
      task({ is_personal: true }),
    ])
    expect(c).toMatchObject({ total: 6, assigned: 4, completed: 1, in_progress: 2, overdue: 1, under_review: 1, needs_revision: 1 })
  })
})

const review = (id: number, overall: number, created_at: string) =>
  ({ id, assignee_id: "e1", decision: "approved", overall, created_at }) as unknown as Review

describe("employee metrics", () => {
  const now = new Date("2026-12-09T06:00:00Z")
  const metrics = employeeMetrics({
    employees: staff,
    tasks: [
      task({ status: "completed", display_status: "completed" }),
      task({ display_status: "overdue" }),
      task({ display_status: "overdue" }),
      task({ display_status: "overdue" }),
      task({ assignee_id: "e2", status: "completed", display_status: "completed" }),
    ],
    reviews: [review(1, 4.5, "2026-11-10T00:00:00Z"), review(2, 3.5, "2026-12-02T00:00:00Z")],
    ledger: [],
    attendance: [rec({ is_late: true }), rec({ is_late: true, work_date: "2026-12-08" }), rec({ is_late: true, work_date: "2026-12-07" })],
    timeZone: "UTC",
    today,
    now,
  })
  const e1 = metrics[0]
  it("detects declining quality from the last two months", () => {
    expect(e1.declining).toBe(true)
    expect(e1.trend?.change).toBeCloseTo(-1)
    expect(e1.quality).toBeCloseTo(4)
  })
  it("measures completion on due tasks only, once 3 are due", () => {
    expect(e1.completion).toBeCloseTo(0.25)
    expect(metrics[1].completion).toBeNull()
  })
  it("explains why someone needs attention", () => {
    expect(e1.lateThisMonth).toBe(3)
    expect(e1.reasons).toHaveLength(4)
    expect(rankings(metrics).attention.map((m) => m.employee.id)).toEqual(["e1"])
  })
})