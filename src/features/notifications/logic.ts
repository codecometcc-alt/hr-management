/** Pure rules: what deserves a notification, and what it says. No React, no network. */
import type { Role } from "@/config/navigation"
import type { NotificationDraft } from "./types"

const HOUR = 3_600_000
/** Break warning is given this long before the allowance runs out. */
export const BREAK_WARNING_SECONDS = 5 * 60

// ---- task deadlines -----------------------------------------------------------

export type DeadlineTask = { id: string; title: string; assignee_id: string; status: string; due_at: string }

export function deadlineStage(dueAt: string, now: number) {
  const left = Date.parse(dueAt) - now
  if (left <= 0) return "due"
  if (left <= HOUR) return "hour"
  if (left <= 24 * HOUR) return "day"
  return null
}

export function deadlineAlerts(tasks: DeadlineTask[], role: Role, userId: string, now: number): NotificationDraft[] {
  return tasks.flatMap((t): NotificationDraft[] => {
    if (t.status === "completed" || t.status === "under_review") return []
    const stage = deadlineStage(t.due_at, now)
    if (!stage) return []
    // The due time is part of the id, so moving a deadline arms the alerts again.
    const base = { id: `deadline:${t.id}:${t.due_at}:${stage}`, href: `/${role}/tasks/${t.id}` }
    if (role === "admin") {
      const recent = now - Date.parse(t.due_at) < 24 * HOUR
      return stage === "due" && recent
        ? [{ ...base, tone: "warning", title: "Task overdue", message: `"${t.title}" was not submitted in time.` }]
        : []
    }
    if (t.assignee_id !== userId) return []
    if (stage === "due")
      return [{ ...base, tone: "deadline", title: "Deadline reached", message: `"${t.title}" is due now. Submit it as soon as possible.` }]
    const when = stage === "hour" ? "in less than 1 hour" : "in less than 24 hours"
    return [{ ...base, tone: stage === "hour" ? "warning" : "info", title: "Deadline coming up", message: `"${t.title}" is due ${when}.` }]
  })
}

// ---- attendance reminders (employee) --------------------------------------------

export type DayInput = {
  today: string
  /** Working day, no approved leave, and start time plus grace has passed. */
  checkInExpected: boolean
  stale: boolean
  attendance: { id: string; is_open: boolean; expected_end_at: string } | null
  /** Set while a break is counting. */
  runningBreak: { id: string; remainingSeconds: number; overSeconds: number } | null
}

export function attendanceAlerts(day: DayInput, now: number): NotificationDraft[] {
  const href = "/employee/attendance"
  const out: NotificationDraft[] = []
  const a = day.attendance
  if (day.stale)
    out.push({ id: `stale:${day.today}`, tone: "warning", title: "Unfinished session", message: "Ask an admin to correct it before you check in again.", href })
  else if (!a && day.checkInExpected)
    out.push({ id: `check-in:${day.today}`, tone: "info", title: "You have not checked in", message: "Check in to record today's attendance.", href })

  const b = day.runningBreak
  if (b) {
    if (b.remainingSeconds <= 0 || b.overSeconds > 0)
      out.push({ id: `break-over:${b.id}`, tone: "deadline", title: "Break time is over", message: "Your break allowance is used up. End your break.", href })
    else if (b.remainingSeconds <= BREAK_WARNING_SECONDS)
      out.push({ id: `break-soon:${b.id}`, tone: "warning", title: "Break ending soon", message: "Less than 5 minutes of break allowance left.", href })
  }
  if (a?.is_open && !day.stale && now >= Date.parse(a.expected_end_at))
    out.push({ id: `shift-end:${a.id}`, tone: "info", title: "Working hours complete", message: "Remember to check out.", href })
  return out
}

// ---- things other people did -----------------------------------------------------

export function taskEventDraft(
  e: { id: number; task_id: string; kind: string; note: string | null; meta: { points?: number; name?: string } | null },
  role: Role,
  title: string
): NotificationDraft | null {
  const base = { id: `task-event:${e.id}`, href: `/${role}/tasks/${e.task_id}` }
  const q = `"${title}"`
  const text: Record<string, [NotificationDraft["tone"], string, string]> =
    role === "employee"
      ? {
          created: ["info", "New task assigned", q],
          edited: ["info", "Task updated", `${q} was changed. Check the deadline and details.`],
          comment: ["info", "New comment", `${q}: ${e.note ?? ""}`],
          reference_file: ["info", "New reference file", `${e.meta?.name ?? "A file"} was added to ${q}.`],
          file_removed: ["info", "File removed", `A file was removed from ${q}.`],
          approved: ["success", "Task approved", `${q} earned ${e.meta?.points ?? 0} points.`],
          revision_requested: ["warning", "Revision requested", `${q}: ${e.note ?? "Check the feedback."}`],
        }
      : {
          created: ["info", "New personal task", q],
          submitted: ["info", "Work waiting for review", q],
          comment: ["info", "New comment", `${q}: ${e.note ?? ""}`],
        }
  const found = text[e.kind]
  return found ? { ...base, tone: found[0], title: found[1], message: found[2] } : null
}

export function leaveEventDraft(
  e: { id: string; kind: string; note: string | null },
  role: Role,
  detail: string
): NotificationDraft | null {
  const base = { id: `leave-event:${e.id}`, href: `/${role}/leaves` }
  const message = e.note ? `${detail}. ${e.note}` : detail
  const text: Record<string, [NotificationDraft["tone"], string]> =
    role === "employee"
      ? {
          approved: ["success", "Leave approved"],
          rejected: ["warning", "Leave rejected"],
          assigned: ["info", "Leave assigned to you"],
          edited: ["info", "Your leave was changed"],
          cancelled: ["warning", "Your leave was cancelled"],
        }
      : { requested: ["info", "New leave request"], cancelled: ["info", "Leave request cancelled"] }
  const found = text[e.kind]
  return found ? { ...base, tone: found[0], title: found[1], message } : null
}

export function pointsDraft(
  e: { id: number; amount: number; status: string; reason: string; employee_name: string },
  role: Role
): NotificationDraft | null {
  const base = { id: `points:${e.id}:${e.status}`, href: `/${role}/points` }
  if (role === "admin")
    return e.status === "pending"
      ? { ...base, tone: "info", title: "Points need approval", message: `${e.employee_name}: ${e.reason}` }
      : null
  const size = Math.abs(e.amount)
  if (e.status === "pending")
    return { ...base, tone: "info", title: "Points waiting for approval", message: e.reason }
  if (e.status !== "posted") return null
  return e.amount > 0
    ? { ...base, tone: "success", title: `You earned ${size} points`, message: e.reason }
    : { ...base, tone: "warning", title: `${size} points deducted`, message: e.reason }
}