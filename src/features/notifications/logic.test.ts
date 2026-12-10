import { describe, expect, it } from "vitest"
import { attendanceAlerts, deadlineAlerts, leaveEventDraft, pointsDraft, taskEventDraft } from "./logic"

const now = Date.parse("2026-12-10T10:00:00Z")
const task = (due_at: string, status = "in_progress") => ({ id: "t", title: "Report", assignee_id: "e1", status, due_at })
const tones = (due: string, status?: string) => deadlineAlerts([task(due, status)], "employee", "e1", now).map((d) => d.tone)

describe("deadlines", () => {
  it("rings the deadline sound once due, and warns before", () => {
    expect(tones("2026-12-10T10:00:00Z")).toEqual(["deadline"])
    expect(tones("2026-12-10T10:30:00Z")).toEqual(["warning"])
    expect(tones("2026-12-11T09:00:00Z")).toEqual(["info"])
    expect(tones("2026-12-20T09:00:00Z")).toEqual([])
  })
  it("is silent for submitted or completed work and other people's tasks", () => {
    expect(tones("2026-12-01T00:00:00Z", "completed")).toEqual([])
    expect(tones("2026-12-01T00:00:00Z", "under_review")).toEqual([])
    expect(deadlineAlerts([task("2026-12-01T00:00:00Z")], "employee", "e2", now)).toEqual([])
  })
  it("re-arms when the deadline moves", () => {
    const id = (due: string) => deadlineAlerts([task(due)], "employee", "e1", now)[0].id
    expect(id("2026-12-10T09:00:00Z")).not.toBe(id("2026-12-10T09:30:00Z"))
  })
})

describe("attendance reminders", () => {
  const day = { today: "2026-12-10", checkInExpected: false, stale: false, attendance: null, runningBreak: null }
  const ids = (over: object) => attendanceAlerts({ ...day, ...over }, now).map((d) => d.id)
  it("covers check-in, break and shift end", () => {
    expect(ids({ checkInExpected: true })).toEqual(["check-in:2026-12-10"])
    expect(ids({ runningBreak: { id: "b", remainingSeconds: 200, overSeconds: 0 } })).toEqual(["break-soon:b"])
    expect(ids({ runningBreak: { id: "b", remainingSeconds: 0, overSeconds: 5 } })).toEqual(["break-over:b"])
    expect(ids({ attendance: { id: "a", is_open: true, expected_end_at: "2026-12-10T09:00:00Z" } })).toEqual(["shift-end:a"])
    expect(ids({})).toEqual([])
  })
})

describe("updates from others", () => {
  it("words them by role", () => {
    const e = { id: 1, task_id: "t", kind: "created", note: null, meta: null }
    expect(taskEventDraft(e, "employee", "A")?.title).toBe("New task assigned")
    expect(taskEventDraft({ ...e, kind: "progress" }, "employee", "A")).toBeNull()
    expect(leaveEventDraft({ id: "l", kind: "rejected", note: "Busy week" }, "employee", "12 Dec")?.tone).toBe("warning")
    expect(pointsDraft({ id: 1, amount: -5, status: "posted", reason: "Late", employee_name: "R" }, "employee")?.title).toBe("5 points deducted")
    expect(pointsDraft({ id: 1, amount: 5, status: "posted", reason: "x", employee_name: "R" }, "admin")).toBeNull()
  })
})