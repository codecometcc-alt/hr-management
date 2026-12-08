import { describe, expect, it } from "vitest"
import {
  activeFiles,
  inBucket,
  pendingWorkFiles,
  sortTasks,
  storagePath,
} from "./logic"
import type { Task, TaskEvent } from "./types"

const task = (over: Partial<Task>) =>
  ({
    status: "in_progress",
    display_status: "in_progress",
    is_personal: false,
    due_at: "2026-12-10T00:00:00Z",
    ...over,
  }) as Task

const event = (id: number, kind: TaskEvent["kind"], meta: TaskEvent["meta"] = {}) =>
  ({ id, kind, meta }) as TaskEvent

describe("task logic", () => {
  it("counts assigned as open admin-assigned tasks", () => {
    expect(inBucket(task({}), "assigned")).toBe(true)
    expect(inBucket(task({ is_personal: true }), "assigned")).toBe(false)
    expect(inBucket(task({ status: "completed" }), "assigned")).toBe(false)
  })

  it("treats overdue as its own bucket", () => {
    const late = task({ display_status: "overdue" })
    expect(inBucket(late, "overdue")).toBe(true)
    expect(inBucket(late, "in_progress")).toBe(false)
  })

  it("puts open tasks before completed ones", () => {
    const done = task({ id: "done", status: "completed", due_at: "2026-01-01T00:00:00Z" })
    const open = task({ id: "open" })
    expect(sortTasks([done, open]).map((t) => t.id)).toEqual(["open", "done"])
  })

  it("leaves out withdrawn and already submitted files", () => {
    const events = [
      event(1, "work_file"),
      event(2, "submitted"),
      event(3, "work_file"),
      event(4, "work_file"),
      event(5, "file_removed", { event_id: 3 }),
    ]
    expect(activeFiles(events, "work_file").map((e) => e.id)).toEqual([1, 4])
    expect(pendingWorkFiles(events).map((e) => e.id)).toEqual([4])
  })

  it("builds a safe storage path inside the task folder", () => {
    expect(storagePath("t1", "../my report (1).pdf", "u")).toBe("t1/u-.._my_report_1_.pdf")
  })
})