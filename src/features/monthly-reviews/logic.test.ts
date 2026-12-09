import { describe, expect, it } from "vitest"
import type { AttendanceRecord } from "@/features/attendance/types"
import type { LeaveDayRow } from "@/features/leaves/types"
import type { LedgerEntry } from "@/features/points/types"
import type { Review } from "@/features/reviews/api"
import type { Task } from "@/features/tasks/types"
import { csvValue, teamCsvRows, toCsv } from "./export"
import {
  changeTone,
  computeMonthMetrics,
  formatChange,
  metricRows,
  monthRange,
  previousMonth,
  resolveMetrics,
  workingDatesBetween,
  type ReportData,
} from "./logic"
import type { MonthlyReview } from "./types"

const tz = "Asia/Kolkata"
const person = { id: "e1", joining_date: "2026-01-01" }
let n = 0

const att = (over: Partial<AttendanceRecord>) =>
  ({ id: `a${++n}`, employee_id: "e1", work_date: "2026-11-02", is_open: false, is_late: false, work_seconds: 28800, break_seconds: 0, ...over }) as AttendanceRecord
const leaveDay = (over: Partial<LeaveDayRow>) =>
  ({ employee_id: "e1", leave_date: "2026-11-09", day_value: 1, ...over }) as LeaveDayRow
const task = (over: Partial<Task>) =>
  ({ assignee_id: "e1", is_personal: false, status: "in_progress", display_status: "in_progress", submitted_late: false, due_at: "2026-11-10T10:00:00Z", ...over }) as Task
const done = { status: "completed", display_status: "completed" } as const
const review = (over: Partial<Review>) =>
  ({ id: ++n, assignee_id: "e1", decision: "approved", overall: 4, accuracy: 5, completeness: 4, quality: 4, creativity: null, timeliness: 3, created_at: "2026-11-10T10:00:00Z", ...over }) as unknown as Review
const entry = (over: Partial<LedgerEntry>) =>
  ({ id: ++n, employee_id: "e1", amount: 10, status: "posted", created_at: "2026-11-10T10:00:00Z", reverses_id: null, reversed_by_id: null, ...over }) as LedgerEntry

const base: ReportData = { attendance: [], leave: [], tasks: [], reviews: [], ledger: [], workingDays: [1, 2, 3, 4, 5], timeZone: tz, today: "2026-12-09" }
const nov = (d: Partial<ReportData>, p = person, month = "2026-11") => computeMonthMetrics(p, month, { ...base, ...d })

describe("months", () => {
  it("knows month ends, including leap years", () => {
    expect(monthRange("2026-11")).toEqual({ start: "2026-11-01", end: "2026-11-30" })
    expect(monthRange("2028-02").end).toBe("2028-02-29")
  })
  it("steps back across a year", () => {
    expect(previousMonth("2026-01")).toBe("2025-12")
    expect(previousMonth("2026-12")).toBe("2026-11")
  })
  it("counts working days", () => {
    expect(workingDatesBetween("2026-11-01", "2026-11-30", [1, 2, 3, 4, 5])).toHaveLength(21)
    expect(workingDatesBetween("2026-12-01", "2026-12-31", [1, 2, 3, 4, 5])).toHaveLength(23)
    expect(workingDatesBetween("2026-11-01", "2026-11-30", [1, 2, 3, 4, 5, 6])).toHaveLength(25)
  })
})

describe("attendance", () => {
  const records = [
    att({ work_date: "2026-11-02", break_seconds: 1800, is_late: true }),
    att({ work_date: "2026-11-03", break_seconds: 3600, is_late: true }),
    att({ work_date: "2026-11-04", break_seconds: 0 }),
    att({ work_date: "2026-11-05", break_seconds: 3600 }),
    att({ work_date: "2026-11-06", is_open: true, work_seconds: 100, break_seconds: 9999 }),
  ]
  it("computes percentage, late, hours and average break", () => {
    expect(nov({ attendance: records, leave: [leaveDay({})] }).attendance).toEqual({
      expectedDays: 20, // 21 working days minus 1 approved leave day
      presentDays: 5,
      leaveDays: 1,
      percentage: 0.25,
      lateArrivals: 2,
      workSeconds: 115200, // the open session is left out
      avgBreakSeconds: 2250,
      openSessions: 1,
    })
  })
  it("a half day of leave lowers the expected days by 0.5", () => {
    expect(nov({ leave: [leaveDay({ day_value: 0.5 })] }).attendance.expectedDays).toBe(20.5)
  })
  it("only expects days up to today in a running month", () => {
    expect(nov({ today: "2026-11-10" }).attendance.expectedDays).toBe(7)
  })
  it("does not expect days before the joining date", () => {
    expect(nov({}, { id: "e1", joining_date: "2026-11-16" }).attendance.expectedDays).toBe(11)
  })
  it("has no percentage when nothing was expected", () => {
    expect(nov({}, { id: "e1", joining_date: "2026-12-01" }).attendance.percentage).toBeNull()
  })
  it("weekend work adds hours but is not a present working day", () => {
    const a = nov({ attendance: [att({ work_date: "2026-11-07" })] }).attendance
    expect(a.presentDays).toBe(0)
    expect(a.workSeconds).toBe(28800)
    expect(a.percentage).toBe(0)
  })
  it("ignores other employees", () => {
    expect(nov({ attendance: [att({ employee_id: "e2" })] }).attendance.presentDays).toBe(0)
  })
})

describe("tasks", () => {
  const tasks = [
    task(done),
    task({ ...done, submitted_late: true }),
    task({ display_status: "overdue" }),
    task({}),
    task({ ...done, is_personal: true }), // personal: left out
    task({ ...done, assignee_id: "e2" }), // someone else
    task({ ...done, due_at: "2026-12-02T10:00:00Z" }), // December
    task({ ...done, due_at: "2026-11-30T20:00:00Z" }), // 1 Dec in company time
  ]
  it("counts tasks due in November", () => {
    expect(nov({ tasks }).tasks).toEqual({
      total: 4, completed: 2, overdue: 1, onTime: 1, onTimeRate: 0.5, completionRate: 0.5,
    })
  })
  it("assigns the month by company time zone", () => {
    expect(nov({ tasks }, person, "2026-12").tasks.total).toBe(2)
  })
  it("has no rates without tasks", () => {
    const t = nov({}).tasks
    expect(t.onTimeRate).toBeNull()
    expect(t.completionRate).toBeNull()
  })
})

describe("quality", () => {
  const reviews = [
    review({ overall: 4, accuracy: 5, completeness: 4, quality: 4, creativity: null, timeliness: 3 }),
    review({ overall: 3, accuracy: 3, completeness: null, quality: 2, creativity: 4, timeliness: 3 }),
    review({ decision: "revision", overall: 1, accuracy: 1 } as Partial<Review>),
    review({ created_at: "2026-11-30T20:00:00Z", accuracy: 1 }), // 1 Dec in company time
    review({ assignee_id: "e2" }),
  ]
  it("excludes Not Applicable ratings from each criterion", () => {
    expect(nov({ reviews }).quality).toEqual({
      average: 3.5, reviews: 2, accuracy: 4, completeness: 4, quality: 3, creativity: 4, timeliness: 3,
    })
  })
  it("leaves out revision rounds and puts reviews in the month they were made", () => {
    const dec = nov({ reviews }, person, "2026-12").quality
    expect(dec.reviews).toBe(1)
    expect(dec.accuracy).toBe(1)
    expect(dec.creativity).toBeNull() // only N/A that month
  })
  it("has no scores without reviews", () => {
    expect(nov({}).quality.average).toBeNull()
  })
})

describe("points", () => {
  const ledger = [
    entry({ amount: 50, created_at: "2026-10-05T10:00:00Z" }),
    entry({ amount: -10, created_at: "2026-10-20T10:00:00Z", reversed_by_id: 9 }), // cancelled by its reversal
    entry({ amount: 20 }),
    entry({ amount: -5 }),
    entry({ amount: 99, status: "pending" }),
    entry({ amount: 10, reverses_id: 8 }), // the reversal, posted in November
    entry({ amount: 7, employee_id: "e2" }),
  ]
  it("rolls the balance from start to end", () => {
    expect(nov({ ledger }).points).toEqual({ start: 50, earned: 20, deducted: 5, net: 15, end: 65, pendingEntries: 1 })
  })
  it("ending balance is starting plus earned minus deducted", () => {
    const p = nov({ ledger }).points
    expect(p.end).toBe(p.start + p.earned - p.deducted)
  })
  it("next month starts where this one ended", () => {
    expect(nov({ ledger }, person, "2026-12").points).toMatchObject({ start: 65, earned: 0, end: 65 })
  })
  it("matches the balance the Points page shows", () => {
    expect(nov({ ledger }, person, "2027-01").points.start).toBe(65)
  })
})

describe("historical comparison", () => {
  const data: Partial<ReportData> = {
    reviews: [review({ overall: 4 }), review({ overall: 3, created_at: "2026-10-10T10:00:00Z" })],
    ledger: [entry({ amount: 40 }), entry({ amount: 25, created_at: "2026-10-10T10:00:00Z" })],
  }
  const rows = metricRows(nov(data), nov(data, person, "2026-10"))
  const row = (key: string) => rows.find((r) => r.key === key)!

  it("compares quality and points with the previous month", () => {
    expect(row("quality")).toMatchObject({ current: 4, previous: 3 })
    expect(row("net")).toMatchObject({ current: 40, previous: 25 })
  })
  it("has no change when a month has no value", () => {
    const first = metricRows(nov(data), nov({}, person, "2026-10")).find((r) => r.key === "quality")!
    expect(first.previous).toBeNull()
    expect(formatChange(first.unit, null)).toBe("—")
  })
  it("reads direction correctly", () => {
    expect(changeTone(row("quality"))).toBe("good")
    expect(changeTone({ ...row("late"), current: 3, previous: 1 })).toBe("bad") // more late is worse
    expect(changeTone(row("hours"))).toBe("flat")
  })
  it("formats changes", () => {
    expect(formatChange("percent", 0.05)).toBe("+5 pts")
    expect(formatChange("score", -0.5)).toBe("−0.5")
    expect(formatChange("duration", 3600)).toBe("+1h 00m")
    expect(formatChange("count", 0)).toBe("No change")
  })
})

describe("published reviews are snapshots", () => {
  const before: Partial<ReportData> = { ledger: [entry({ amount: 30 })], tasks: [task(done)] }
  const frozen = nov(before)
  const previous = nov(before, person, "2026-10")
  const published = { status: "published", snapshot: { version: 1, generatedAt: "x", current: frozen, previous } } as MonthlyReview
  const after: ReportData = { ...base, ...before, ledger: [...(before.ledger ?? []), entry({ amount: 500 })], tasks: [] }

  it("keeps the stored figures when records change later", () => {
    expect(resolveMetrics(published, person, "2026-11", after).current).toEqual(frozen)
    expect(computeMonthMetrics(person, "2026-11", after).points.end).not.toBe(frozen.points.end)
  })
  it("a draft is always calculated live", () => {
    const draft = { ...published, status: "draft" } as MonthlyReview
    expect(resolveMetrics(draft, person, "2026-11", after).current?.points.end).toBe(530)
  })
  it("survives being stored as JSON", () => {
    expect(JSON.parse(JSON.stringify(frozen))).toEqual(frozen)
  })
})

describe("exports", () => {
  it("escapes commas, quotes and line breaks and adds a BOM", () => {
    const csv = toCsv([["a,b", 'say "hi"', "x\ny", null, 5]])
    expect(csv).toBe('\uFEFF"a,b","say ""hi""","x\ny",,5')
  })
  it("converts units for spreadsheets", () => {
    expect(csvValue("percent", 0.25)).toBe(25)
    expect(csvValue("duration", 5400)).toBe(1.5)
    expect(csvValue("score", null)).toBeNull()
  })
  it("team rows line up with the header", () => {
    const rows = teamCsvRows("2026-11", [
      { name: "A", code: "EMP-0001", status: "published", metrics: nov({}) },
      { name: "B", code: "EMP-0002", status: "not started", metrics: null },
    ])
    expect(rows[1]).toHaveLength(rows[0].length)
    expect(rows[2]).toHaveLength(rows[0].length)
  })
})