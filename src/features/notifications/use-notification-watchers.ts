import * as React from "react"
import type { Role } from "@/config/navigation"
import { getMyState } from "@/features/attendance/api"
import { liveTotals } from "@/features/attendance/format"
import type { AttendanceState } from "@/features/attendance/types"
import { absenceCutoffPassed } from "@/features/dashboard/logic"
import { getLeaveSettings, listLeaveDays } from "@/features/leaves/api"
import { isoWeekday } from "@/features/leaves/logic"
import { listTasks } from "@/features/tasks/api"
import type { Task } from "@/features/tasks/types"
import { onApiEvent } from "@/lib/api-events"
import { actionMessages } from "./action-messages"
import { attendanceAlerts, deadlineAlerts, type DayInput } from "./logic"
import { deliver } from "./notify"
import { loadActivity } from "./sources"
import { setStoreUser } from "./store"

/** How often the server is asked for news. Deadlines are checked every second. */
const POLL_MS = 30_000

type Day = { state: AttendanceState; receivedAt: number; dayOff: boolean }

async function loadDay(userId: string): Promise<Day> {
  const state = await getMyState()
  const [settings, leave] = await Promise.all([
    getLeaveSettings(),
    listLeaveDays(state.today, state.today, userId),
  ])
  const dayOff = leave.length > 0 || !settings.working_days.includes(isoWeekday(state.today))
  return { state, receivedAt: Date.now(), dayOff }
}

function toDayInput({ state, receivedAt, dayOff }: Day, now: number): DayInput {
  const running = state.breaks.find((b) => b.status === "running")
  const live = liveTotals(state, receivedAt, now)
  return {
    today: state.today,
    checkInExpected: !dayOff && absenceCutoffPassed(state.settings),
    stale: state.stale_open,
    attendance: state.attendance,
    runningBreak:
      running && live
        ? { id: running.id, remainingSeconds: live.remainingBreakSeconds, overSeconds: live.overBreakSeconds }
        : null,
  }
}

export function useNotificationWatchers(userId: string, role: Role) {
  React.useEffect(() => {
    setStoreUser(userId)
    let stopped = false
    let polling = false
    let again = false
    let tasks: Task[] = []
    let day: Day | null = null

    const check = () => {
      const now = Date.now()
      deliver([
        ...deadlineAlerts(tasks, role, userId, now),
        ...(day ? attendanceAlerts(toDayInput(day, now), now) : []),
      ])
    }

    const poll = async () => {
      // An action during a poll needs one more pass, or reminders stay stale.
      if (polling) return void (again = true)
      polling = true
      try {
        const [nextTasks, nextDay] = await Promise.all([
          listTasks(role === "employee" ? userId : undefined).catch(() => tasks),
          role === "employee" ? loadDay(userId).catch(() => day) : null,
        ])
        const news = await loadActivity({ userId, role, tasks: new Map(nextTasks.map((t) => [t.id, t])) })
        if (stopped) return
        tasks = nextTasks
        day = nextDay
        deliver(news.drafts)
        news.commit()
        check()
      } finally {
        polling = false
        if (again && !stopped) {
          again = false
          void poll()
        }
      }
    }

    void poll()
    const pollTimer = window.setInterval(() => void poll(), POLL_MS)
    const checkTimer = window.setInterval(check, 1000)
    const onVisible = () => document.visibilityState === "visible" && void poll()
    document.addEventListener("visibilitychange", onVisible)
    // After the person's own action, refresh at once so reminders are never stale.
    const off = onApiEvent((e) => {
      if (e.ok && actionMessages[e.operation] && !e.operation.startsWith("auth:"))
        window.setTimeout(() => void poll(), 300)
    })

    return () => {
      stopped = true
      window.clearInterval(pollTimer)
      window.clearInterval(checkTimer)
      document.removeEventListener("visibilitychange", onVisible)
      off()
    }
  }, [userId, role])
}