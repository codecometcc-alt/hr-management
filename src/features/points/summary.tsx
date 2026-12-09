import { CalendarRange, Gift, MinusCircle, Wallet } from "lucide-react"
import { StatCard } from "@/components/shared/stat-card"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { monthLabel, monthlyBars, monthOf, ruleCondition, rulePointsText, signed, summarize } from "@/features/points/logic"
import { categoryOf, type LedgerEntry, type Rule } from "@/features/points/types"
import { cn } from "@/lib/utils"

/** Current, earned, deducted and this month's points, from posted entries only. */
export function PointsStats({ entries, timeZone }: { entries: LedgerEntry[]; timeZone?: string }) {
  const total = summarize(entries, timeZone)
  const thisMonth = total.months[monthOf(new Date().toISOString(), timeZone)] ?? 0
  const pending = entries.filter((e) => e.status === "pending").length
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard label="Current points" value={total.balance} icon={Wallet} hint={pending ? `${pending} waiting for approval` : "Earned minus deducted"} />
      <StatCard label="Total earned" value={<span className="text-success">{signed(total.earned)}</span>} icon={Gift} />
      <StatCard label="Total deducted" value={<span className={total.deducted ? "text-destructive" : undefined}>{total.deducted ? signed(-total.deducted) : 0}</span>} icon={MinusCircle} />
      <StatCard label="This month" value={signed(thisMonth)} icon={CalendarRange} hint={monthLabel(monthOf(new Date().toISOString(), timeZone), "long")} />
    </div>
  )
}

/** Earned and deducted per month, last six months. */
export function MonthlyChart({ entries, timeZone }: { entries: LedgerEntry[]; timeZone?: string }) {
  const bars = monthlyBars(entries, 6, timeZone)
  const max = Math.max(1, ...bars.map((b) => Math.max(b.earned, b.deducted)))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Monthly points</CardTitle>
        <CardDescription>Earned and deducted over the last six months.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-6 items-end gap-2" aria-label="Points per month">
          {bars.map((b) => (
            <li key={b.month} className="flex flex-col items-center gap-1.5">
              <span className="text-xs font-medium tabular-nums">{signed(b.net)}</span>
              <div className="flex h-28 w-full items-end justify-center gap-1" aria-hidden>
                <span className="w-3 rounded-t bg-success/80 sm:w-4" style={{ height: `${(b.earned / max) * 100}%` }} />
                <span className="w-3 rounded-t bg-destructive/70 sm:w-4" style={{ height: `${(b.deducted / max) * 100}%` }} />
              </div>
              <span className="text-xs text-muted-foreground">{monthLabel(b.month)}</span>
              <span className="sr-only">{`${monthLabel(b.month, "long")}: earned ${b.earned}, deducted ${b.deducted}`}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-success/80" /> Earned</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-destructive/70" /> Deducted</span>
        </div>
      </CardContent>
    </Card>
  )
}

/** The switched-on rules in plain words, so employees know what counts. */
export function HowPointsWork({ rules }: { rules: Rule[] }) {
  const active = rules.filter((r) => r.active)
  const awards = active.filter((r) => r.kind === "award")
  const deductions = active.filter((r) => r.kind === "deduction")
  return (
    <Card>
      <CardHeader>
        <CardTitle>How points work</CardTitle>
        <CardDescription>Points are separate from your quality ratings. Approved leave never counts as an absence.</CardDescription>
      </CardHeader>
      <CardContent className="gap-5">
        <RuleGroup title="Ways to earn" rules={awards} />
        {deductions.length > 0 && <RuleGroup title="What takes points away" rules={deductions} />}
      </CardContent>
    </Card>
  )
}

function RuleGroup({ title, rules }: { title: string; rules: Rule[] }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="grid gap-2">
        {rules.map((r) => {
          const Icon = categoryOf(r.category).icon
          const award = r.kind === "award"
          return (
            <li key={r.id} className="flex items-start gap-3">
              <Icon className={cn("mt-0.5 size-4 shrink-0", award ? "text-success" : "text-destructive")} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{r.name}</p>
                <p className="text-xs text-muted-foreground">{ruleCondition(r)}</p>
              </div>
              <span className={cn("shrink-0 text-xs font-semibold", award ? "text-success" : "text-destructive")}>
                {rulePointsText(r).replace(" points", "")}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}