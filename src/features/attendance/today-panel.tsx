import {
  Coffee,
  LogIn,
  LogOut,
  Pause,
  Play,
  Square,
  TriangleAlert,
} from "lucide-react"
import { StatCard } from "@/components/shared/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  checkIn,
  checkOut,
  endBreak,
  pauseBreak,
  resumeBreak,
  startBreak,
} from "@/features/attendance/api"
import { BreakList } from "@/features/attendance/break-list"
import { AttendanceFlags } from "@/features/attendance/flags"
import {
  formatDuration,
  formatMinutes,
  formatTime,
  formatTimer,
  getPhase,
  liveTotals,
  type DayPhase,
} from "@/features/attendance/format"
import { useNow } from "@/features/attendance/hooks"
import type { AttendanceState } from "@/features/attendance/types"
import { formatDate } from "@/lib/format"

type Props = {
  state: AttendanceState
  receivedAt: number
  busy: boolean
  actionError: string | null
  run: (action: () => Promise<AttendanceState>) => Promise<void>
}

export const phaseLabel: Record<DayPhase, { text: string; variant: "secondary" | "success" | "warning" | "destructive" }> = {
  not_started: { text: "Not checked in", variant: "secondary" },
  working: { text: "Working", variant: "success" },
  on_break: { text: "On break", variant: "warning" },
  break_paused: { text: "Break paused", variant: "warning" },
  done: { text: "Checked out", variant: "secondary" },
  stale: { text: "Needs admin", variant: "destructive" },
}

export function TodayPanel({ state, receivedAt, busy, actionError, run }: Props) {
  const phase = getPhase(state)
  const a = state.attendance
  const tz = state.settings.timezone
  const ticking = a?.is_open ?? false
  const now = useNow(ticking)
  const live = liveTotals(state, receivedAt, now)
  const label = phaseLabel[phase]
  const activeBreak = state.breaks.find((b) => b.status !== "ended")
  const allowance = a?.break_allowance_seconds ?? state.settings.break_allowance_minutes * 60

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Today · {formatDate(state.today)}
            <Badge variant={label.variant}>{label.text}</Badge>
          </CardTitle>
          <CardDescription>
            Working hours start at {state.settings.expected_start_time.slice(0, 5)} (
            {formatMinutes(state.settings.work_minutes)}, {state.settings.late_grace_minutes} min grace).
            Times shown in {tz}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {phase === "stale" && a && (
            <p role="alert" className="flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              You have an unfinished session from {formatDate(a.work_date)}. Ask an admin to correct it before you check in again.
            </p>
          )}

          {actionError && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {actionError}
            </p>
          )}

          {(phase === "on_break" || phase === "break_paused") && live && (
            <div className="flex flex-col items-center gap-1 rounded-xl border bg-muted/40 py-5">
              <span className="text-xs font-medium text-muted-foreground">
                {phase === "on_break" ? "Break running" : "Break paused (not counting)"}
              </span>
              <span className="text-4xl font-semibold tracking-tight tabular-nums">
                {formatTimer(live.activeBreakSeconds)}
              </span>
              <span className="text-xs text-muted-foreground">
                {live.overBreakSeconds > 0
                  ? `${formatDuration(live.overBreakSeconds)} over your allowance`
                  : `${formatDuration(live.remainingBreakSeconds)} of allowance left`}
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {phase === "not_started" && (
              <Button size="lg" disabled={busy} onClick={() => run(checkIn)}>
                <LogIn data-icon="inline-start" /> Check in
              </Button>
            )}
            {phase === "working" && (
              <>
                <Button size="lg" variant="secondary" disabled={busy} onClick={() => run(startBreak)}>
                  <Coffee data-icon="inline-start" /> Start break
                </Button>
                <Button size="lg" disabled={busy} onClick={() => run(checkOut)}>
                  <LogOut data-icon="inline-start" /> Check out
                </Button>
              </>
            )}
            {phase === "on_break" && (
              <>
                <Button size="lg" variant="secondary" disabled={busy} onClick={() => run(pauseBreak)}>
                  <Pause data-icon="inline-start" /> Pause
                </Button>
                <Button size="lg" disabled={busy} onClick={() => run(endBreak)}>
                  <Square data-icon="inline-start" /> End break
                </Button>
              </>
            )}
            {phase === "break_paused" && (
              <>
                <Button size="lg" variant="secondary" disabled={busy} onClick={() => run(resumeBreak)}>
                  <Play data-icon="inline-start" /> Resume
                </Button>
                <Button size="lg" disabled={busy} onClick={() => run(endBreak)}>
                  <Square data-icon="inline-start" /> End break
                </Button>
              </>
            )}
            {phase === "done" && (
              <p className="text-sm text-muted-foreground">
                You are checked out for today. See you tomorrow!
              </p>
            )}
          </div>
          {activeBreak && (
            <p className="text-xs text-muted-foreground">
              End your break before checking out.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Checked in" value={formatTime(a?.check_in_at, tz)} hint={a ? undefined : "Not yet"} />
        <StatCard label="Checked out" value={formatTime(a?.check_out_at, tz)} />
        <StatCard
          label="Working time"
          value={live ? formatDuration(live.workSeconds) : undefined}
          hint={live ? `Expected ${formatMinutes(state.settings.work_minutes)}` : undefined}
        />
        <StatCard
          label="Productive time"
          value={live ? formatDuration(live.productiveSeconds) : undefined}
          hint="Working time minus breaks"
        />
        <StatCard
          label="Break taken"
          value={live ? formatDuration(live.breakSeconds) : undefined}
          hint={`Allowed ${formatDuration(allowance)}`}
        />
        <StatCard
          label="Break remaining"
          value={live ? formatDuration(live.remainingBreakSeconds) : formatDuration(allowance)}
          hint={live && live.overBreakSeconds > 0 ? `${formatDuration(live.overBreakSeconds)} over` : undefined}
        />
        <StatCard label="Breaks" value={a ? String(state.breaks.length) : undefined} />
        <Card size="sm">
          <CardHeader>
            <CardDescription>Status</CardDescription>
          </CardHeader>
          <CardContent>
            {a ? <AttendanceFlags record={a} /> : <span className="text-muted-foreground">—</span>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Today's breaks</CardTitle>
          <CardDescription>Paused time is not counted.</CardDescription>
        </CardHeader>
        <CardContent>
          <BreakList breaks={state.breaks} timeZone={tz} liveActiveSeconds={live?.activeBreakSeconds} />
        </CardContent>
      </Card>
    </div>
  )
}