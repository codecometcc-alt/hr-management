/** Reads "what is new since the last look". Row-level security limits what comes back. */
import type { Role } from "@/config/navigation"
import { monthLabel } from "@/features/points/logic"
import { supabase } from "@/lib/supabase"
import { leaveEventDraft, pointsDraft, taskEventDraft } from "./logic"
import type { NotificationDraft } from "./types"

export type SourceContext = {
  userId: string
  role: Role
  tasks: Map<string, { title: string; assignee_id: string }>
}

type Found = { drafts: NotificationDraft[]; latest: string }
type Source = { key: string; load: (since: string, ctx: SourceContext) => Promise<Found> }

function rows<T>(result: { data: unknown; error: unknown }) {
  if (result.error) throw result.error
  return (result.data ?? []) as T[]
}

const newest = (since: string, times: (string | null)[]) =>
  times.reduce<string>((max, t) => (t && Date.parse(t) > Date.parse(max) ? t : max), since)

const present = <T,>(list: (T | null)[]) => list.filter((x): x is T => x !== null)

type TaskEventRow = Parameters<typeof taskEventDraft>[0] & { created_at: string }
const taskEvents: Source = {
  key: "task-events",
  async load(since, { userId, role, tasks }) {
    const list = rows<TaskEventRow>(
      await supabase.from("task_events").select("id, task_id, kind, note, meta, created_at")
        .gt("created_at", since).neq("actor_id", userId).order("created_at").limit(100)
    )
    return {
      latest: newest(since, list.map((e) => e.created_at)),
      drafts: present(
        list.map((e) => {
          const task = tasks.get(e.task_id)
          if (role === "employee" && task && task.assignee_id !== userId) return null
          return taskEventDraft(e, role, task?.title ?? "a task")
        })
      ),
    }
  },
}

type LeaveEventRow = { id: string; kind: string; note: string | null; created_at: string; request_id: string }
const leaveEvents: Source = {
  key: "leave-events",
  async load(since, { userId, role }) {
    const list = rows<LeaveEventRow>(
      await supabase.from("leave_events").select("id, kind, note, created_at, request_id")
        .gt("created_at", since).or(`actor_id.is.null,actor_id.neq.${userId}`).order("created_at").limit(100)
    )
    if (list.length === 0) return { latest: since, drafts: [] }
    const requests = rows<{ id: string; employee_id: string; start_date: string; end_date: string }>(
      await supabase.from("leave_requests").select("id, employee_id, start_date, end_date")
        .in("id", list.map((e) => e.request_id))
    )
    const byId = new Map(requests.map((r) => [r.id, r]))
    return {
      latest: newest(since, list.map((e) => e.created_at)),
      drafts: present(
        list.map((e) => {
          const r = byId.get(e.request_id)
          if (!r || (role === "employee" && r.employee_id !== userId)) return null
          const range = r.start_date === r.end_date ? r.start_date : `${r.start_date} to ${r.end_date}`
          return leaveEventDraft(e, role, range)
        })
      ),
    }
  },
}

type PointRow = Parameters<typeof pointsDraft>[0] & { created_at: string; decided_at: string | null }
const points: Source = {
  key: "points",
  async load(since, { userId, role }) {
    let query = supabase.from("point_ledger")
      .select("id, amount, status, reason, employee_name, created_at, decided_at")
      .or(`created_at.gt.${since},decided_at.gt.${since}`)
      .order("created_at").limit(100)
    if (role === "employee") query = query.eq("employee_id", userId)
    const list = rows<PointRow>(await query)
    return {
      latest: newest(since, list.flatMap((e) => [e.created_at, e.decided_at])),
      drafts: present(list.map((e) => pointsDraft(e, role))),
    }
  },
}

const monthlyReviews: Source = {
  key: "monthly-reviews",
  async load(since, { userId, role }) {
    if (role !== "employee") return { latest: since, drafts: [] }
    const list = rows<{ id: string; month: string; published_at: string }>(
      await supabase.from("monthly_reviews").select("id, month, published_at")
        .eq("employee_id", userId).eq("status", "published").gt("published_at", since)
    )
    return {
      latest: newest(since, list.map((r) => r.published_at)),
      drafts: list.map((r) => ({
        id: `monthly-review:${r.id}`, tone: "info", title: "Monthly review published",
        message: `Your review for ${monthLabel(r.month, "long")} is ready.`, href: `/employee/monthly-reviews/${r.month}`,
      })),
    }
  },
}

const corrections: Source = {
  key: "corrections",
  async load(since, { userId, role }) {
    if (role !== "employee") return { latest: since, drafts: [] }
    const list = rows<{ id: string; reason: string; created_at: string }>(
      await supabase.from("attendance_corrections").select("id, reason, created_at")
        .gt("created_at", since).neq("corrected_by", userId)
    )
    return {
      latest: newest(since, list.map((r) => r.created_at)),
      drafts: list.map((r) => ({
        id: `correction:${r.id}`, tone: "info", title: "Attendance corrected",
        message: r.reason, href: "/employee/attendance",
      })),
    }
  },
}

const sources: Source[] = [taskEvents, leaveEvents, points, monthlyReviews, corrections]

/**
 * One failing source never blocks the others; it is retried on the next poll.
 * Call `commit` once the drafts are delivered, so nothing is lost in between.
 */
export async function loadActivity(ctx: SourceContext) {
  // Look slightly back the first time, in case this device's clock runs ahead.
  const initial = new Date(Date.now() - 5 * 60_000).toISOString()
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      const key = `notifications:cursor:${ctx.userId}:${source.key}`
      const found = await source.load(localStorage.getItem(key) ?? initial, ctx)
      return { key, ...found }
    })
  )
  const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))
  return {
    drafts: ok.flatMap((r) => r.drafts),
    commit: () => ok.forEach((r) => localStorage.setItem(r.key, r.latest)),
  }
}