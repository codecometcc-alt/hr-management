import * as React from "react"
import { Link } from "react-router"
import { ArrowUpRight, Bot, Check, ChevronDown, History, Undo2, UserRound, X } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatDateTime } from "@/features/attendance/format"
import { entrySource, entryTitle, signed } from "@/features/points/logic"
import { categoryOf, type LedgerEntry } from "@/features/points/types"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"

type Props = {
  entries: LedgerEntry[]
  timeZone?: string
  /** "admin" links into the admin area and shows employee names. */
  role: "admin" | "employee"
  emptyTitle?: string
  emptyText?: string
  onDecide?: (entry: LedgerEntry, approve: boolean) => void
  onReverse?: (entry: LedgerEntry) => void
  busy?: boolean
}

const PAGE = 25

export function EntryList({ entries, timeZone, role, emptyTitle, emptyText, onDecide, onReverse, busy }: Props) {
  const [limit, setLimit] = React.useState(PAGE)
  if (entries.length === 0)
    return (
      <EmptyState
        icon={History}
        title={emptyTitle ?? "No points yet"}
        description={emptyText ?? "Points appear here as soon as they are earned or deducted."}
      />
    )
  return (
    <div className="grid gap-3">
      <ul className="divide-y rounded-xl ring-1 ring-foreground/10">
        {entries.slice(0, limit).map((e) => (
          <EntryItem key={e.id} entry={e} timeZone={timeZone} role={role} onDecide={onDecide} onReverse={onReverse} busy={busy} />
        ))}
      </ul>
      {entries.length > limit && (
        <Button variant="outline" className="justify-self-center" onClick={() => setLimit(limit + PAGE)}>
          Show more ({entries.length - limit} older)
        </Button>
      )}
    </div>
  )
}

function EntryItem({
  entry: e,
  timeZone,
  role,
  onDecide,
  onReverse,
  busy,
}: { entry: LedgerEntry } & Omit<Props, "entries" | "emptyTitle" | "emptyText">) {
  const [open, setOpen] = React.useState(false)
  const cat = categoryOf(e.category)
  const Icon = cat.icon
  const award = e.amount > 0
  const counted = e.status === "posted"
  const reversed = e.reversed_by_id !== null
  const auto = !e.created_by

  return (
    <li className="flex gap-3 p-4">
      <span
        className={cn(
          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
          award ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive",
          !counted && "bg-muted text-muted-foreground"
        )}
        aria-hidden
      >
        <Icon className="size-4" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {role === "admin" && <p className="text-xs font-medium text-muted-foreground">{e.employee_name}</p>}
            <p className="font-medium">{entryTitle(e)}</p>
          </div>
          <span
            className={cn(
              "shrink-0 text-base font-semibold tabular-nums",
              award ? "text-success" : "text-destructive",
              e.status === "pending" && "text-muted-foreground",
              (e.status === "rejected" || reversed) && "text-muted-foreground line-through decoration-1"
            )}
            aria-label={`${signed(e.amount)} points${counted ? "" : ", not counted"}`}
          >
            {signed(e.amount)}
          </span>
        </div>

        <p className="text-sm break-words text-foreground/90">{e.reason}</p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <span>{formatDateTime(e.created_at, timeZone)}</span>
          <span className="inline-flex items-center gap-1">
            {auto ? <Bot className="size-3.5" aria-hidden /> : <UserRound className="size-3.5" aria-hidden />}
            {entrySource(e)}
          </span>
          <span>{cat.label}</span>
          {e.task_id && (
            <Link
              to={`/${role}/tasks/${e.task_id}`}
              className="inline-flex items-center gap-0.5 font-medium text-foreground underline-offset-4 hover:underline"
            >
              {e.task_title ? `Task: ${e.task_title}` : "Open task"}
              <ArrowUpRight className="size-3" aria-hidden />
            </Link>
          )}
          {e.work_date && (
            <Link
              to={`/${role}/attendance`}
              className="inline-flex items-center gap-0.5 font-medium text-foreground underline-offset-4 hover:underline"
            >
              Attendance: {formatDate(e.work_date)}
              <ArrowUpRight className="size-3" aria-hidden />
            </Link>
          )}
          {e.status === "pending" && (
            <Badge variant="warning">{role === "admin" ? "Needs your approval" : "Waiting for approval · not counted yet"}</Badge>
          )}
          {e.status === "rejected" && <Badge variant="outline">Not counted</Badge>}
          {reversed && <Badge variant="outline">Reversed</Badge>}
        </div>

        {(role === "admin" && (e.status === "pending" || (counted && !reversed && !e.reverses_id))) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {e.status === "pending" && onDecide && (
              <>
                <Button size="sm" disabled={busy} onClick={() => onDecide(e, true)}>
                  <Check data-icon="inline-start" /> Approve
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => onDecide(e, false)}>
                  <X data-icon="inline-start" /> Don't count
                </Button>
              </>
            )}
            {counted && !reversed && !e.reverses_id && onReverse && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onReverse(e)}>
                <Undo2 data-icon="inline-start" /> Reverse
              </Button>
            )}
          </div>
        )}

        <button
          type="button"
          className="inline-flex w-fit items-center gap-1 rounded text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden />
          {open ? "Hide record" : "Full record"}
        </button>
        {open && <EntryRecord entry={e} timeZone={timeZone} />}
      </div>
    </li>
  )
}

/** The audit view of one ledger row. */
function EntryRecord({ entry: e, timeZone }: { entry: LedgerEntry; timeZone?: string }) {
  const d = e.details ?? {}
  const facts: [string, React.ReactNode][] = [
    ["Entry", `#${e.id}`],
    ["Rule", e.rule_name ?? "—"],
    ["Points", `${signed(e.amount)}${e.status === "posted" ? "" : " (not counted)"}`],
    ["Recorded", formatDateTime(e.created_at, timeZone)],
    ["Created by", e.created_by ? (e.created_by_name ?? "Admin") : "System (automatic rule)"],
  ]
  if (e.review_overall !== null) facts.push(["Quality rating", `${Number(Number(e.review_overall).toFixed(1))}/5`])
  if (typeof d.needed_rating === "number" || typeof d.needed_rating === "string")
    facts.push(["Rating needed", `${d.needed_rating}/5`])
  if (typeof d.due_at === "string") facts.push(["Deadline", formatDateTime(d.due_at, timeZone)])
  if (typeof d.submitted_at === "string") facts.push(["Submitted", formatDateTime(d.submitted_at, timeZone)])
  if (typeof d.date === "string") facts.push(["Day", formatDate(d.date)])
  if (typeof d.month === "string") facts.push(["Month", d.month])
  if (e.decided_at)
    facts.push([e.status === "rejected" ? "Not counted by" : "Approved by", `${e.decided_by_name ?? "System"}, ${formatDateTime(e.decided_at, timeZone)}`])
  if (e.decision_note) facts.push(["Decision note", e.decision_note])
  if (e.reverses_id) facts.push(["Reverses", `Entry #${e.reverses_id}`])
  if (typeof d.original_reason === "string") facts.push(["Original reason", d.original_reason])
  if (e.reversed_by_id) facts.push(["Reversed by", `Entry #${e.reversed_by_id}`])

  return (
    <dl className="grid gap-x-4 gap-y-1 rounded-lg bg-muted/50 p-3 text-xs sm:grid-cols-[max-content_1fr]">
      {facts.map(([k, v]) => (
        <React.Fragment key={k}>
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="break-words">{v}</dd>
        </React.Fragment>
      ))}
    </dl>
  )
}