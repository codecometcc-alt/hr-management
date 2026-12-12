import { describe, expect, it } from "vitest"
import type { AttendanceRecord } from "@/features/attendance/types"
import type { Employee } from "@/features/employees/types"
import type { LeaveDayRow } from "@/features/leaves/types"
import { attendanceRate, attendanceTrend, lastDays } from "./series"

const staff = ["e1", "e2", "e3"].map((id) => ({ id, joining_date: "2026-01-01" }) as Employee)
const rec = (employee_id: string, work_date: string, is_late = false) =>
  ({ employee_id, work_date, is_late, work_seconds: 28800 }) as AttendanceRecord

describe("dashboard series", () => {
  it("lists days across a month boundary", () => {
    expect(lastDays("2026-12-02", 4)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"])
  })
  it("splits each working day and skips idle days off", () => {
    const rows = attendanceTrend({
      staff,
      records: [rec("e1", "2026-12-11"), rec("e2", "2026-12-11", true)],
      leave: [{ employee_id: "e3", leave_date: "2026-12-11" } as LeaveDayRow],
      days: ["2026-12-11", "2026-12-13"], // Friday, Sunday
      workingDays: [1, 2, 3, 4, 5],
      today: "2026-12-13",
      cutoffPassed: true,
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ onTime: 1, late: 1, leave: 1, absent: 0, hours: 8 })
    expect(attendanceRate(rows)).toBe(100)
  })
  it("does not count today's absences before the cutoff", () => {
    const [day] = attendanceTrend({
      staff, records: [], leave: [], days: ["2026-12-11"], workingDays: [5], today: "2026-12-11", cutoffPassed: false,
    })
    expect(day.absent).toBe(0)
  })
})
