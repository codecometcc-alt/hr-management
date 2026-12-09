import { CalendarCheck, CalendarDays, CalendarOff, Check, Clock, X } from "lucide-react"
import { StatCard } from "@/components/shared/stat-card"
import { fmtDays } from "./logic"
import type { LeaveSummary } from "./types"

type Props = { summary?: LeaveSummary; year: number; team?: boolean }

export function LeaveSummaryCards({ summary, year, team }: Props) {
  const s = summary
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <StatCard label="Total allocated" icon={CalendarDays} value={s && fmtDays(s.allocated)} hint={team ? `Team, ${year}` : `Days in ${year}`} />
      <StatCard label="Used" icon={CalendarOff} value={s && fmtDays(s.used)} hint="Approved leave days" />
      <StatCard
        label="Remaining"
        icon={CalendarCheck}
        value={s && fmtDays(s.remaining)}
        hint={s && s.pending_days > 0 ? `${fmtDays(s.pending_days)} more held by pending requests` : undefined}
      />
      <StatCard label="Pending requests" icon={Clock} value={s?.pending_requests} />
      <StatCard label="Approved leaves" icon={Check} value={s?.approved_requests} hint={`Starting in ${year}`} />
      <StatCard label="Rejected leaves" icon={X} value={s?.rejected_requests} hint={`Starting in ${year}`} />
    </div>
  )
}