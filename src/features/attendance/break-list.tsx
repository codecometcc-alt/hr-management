import { Coffee } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { BreakStatusBadge } from "@/features/attendance/flags"
import { formatDuration, formatTime } from "@/features/attendance/format"
import type { BreakSession } from "@/features/attendance/types"

type Props = {
  breaks: BreakSession[]
  timeZone?: string
  /** Seconds the running break has counted so far, so it can tick on screen. */
  liveActiveSeconds?: number
}

/** Every break of a day, oldest first. Past breaks are never removed. */
export function BreakList({ breaks, timeZone, liveActiveSeconds }: Props) {
  if (breaks.length === 0)
    return (
      <EmptyState
        className="py-6"
        icon={Coffee}
        title="No breaks taken"
      />
    )
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-10">#</TableHead>
          <TableHead>Started</TableHead>
          <TableHead>Ended</TableHead>
          <TableHead>Counted</TableHead>
          <TableHead className="hidden sm:table-cell">Pauses</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {breaks.map((b, i) => (
          <TableRow key={b.id}>
            <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
            <TableCell>{formatTime(b.started_at, timeZone)}</TableCell>
            <TableCell>
              {formatTime(b.ended_at, timeZone)}
              {b.auto_closed && (
                <span className="block text-xs text-muted-foreground">Closed by admin</span>
              )}
            </TableCell>
            <TableCell className="tabular-nums">
              {formatDuration(
                b.status === "running" && liveActiveSeconds !== undefined
                  ? liveActiveSeconds
                  : b.duration_seconds
              )}
            </TableCell>
            <TableCell className="hidden tabular-nums sm:table-cell">{b.pause_count}</TableCell>
            <TableCell>
              <BreakStatusBadge status={b.status} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}