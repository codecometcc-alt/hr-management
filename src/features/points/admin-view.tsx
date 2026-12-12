import * as React from "react"
import { ArrowDownCircle, ArrowUpCircle, Hourglass, Plus, SlidersHorizontal, ToggleRight, Users } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { StatCard } from "@/components/shared/stat-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { NativeSelect } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { EmployeeAvatar } from "@/features/employees/employee-avatar"
import { useEmployees } from "@/features/employees/hooks"
import { AdjustPointsDialog } from "@/features/points/adjust-dialog"
import { decideEntry, listRules, loadLedgerFresh } from "@/features/points/api"
import { EntryList } from "@/features/points/entry-list"
import { balancesByEmployee, emptyFilter, filterEntries, monthLabel, monthOf, signed, type HistoryFilter } from "@/features/points/logic"
import { ReverseDialog } from "@/features/points/reverse-dialog"
import { RulesSheet } from "@/features/points/rules-sheet"
import { categories, type LedgerEntry, type RuleKind } from "@/features/points/types"
import { ErrorNote } from "@/features/tasks/badges"
import { useResource } from "@/features/tasks/hooks"
import { useAction } from "@/features/tasks/use-action"
import { cn } from "@/lib/utils"

export function AdminPointsView() {
  const timeZone = useAttendanceSettings().settings?.timezone
  const { employees } = useEmployees()
  const staff = React.useMemo(
    () => (employees ?? []).filter((e) => e.role === "employee" && e.status === "active"),
    [employees]
  )
  const ledger = useResource("points-ledger:all", () => loadLedgerFresh())
  const rules = useResource("points-rules", listRules)
  const reloadAll = () => {
    ledger.reload()
    rules.reload()
  }

  const [rulesOpen, setRulesOpen] = React.useState(false)
  const [adjust, setAdjust] = React.useState<{ employeeId?: string; kind?: RuleKind } | null>(null)
  const [reversing, setReversing] = React.useState<LedgerEntry | null>(null)
  const [tab, setTab] = React.useState("balances")
  const [filter, setFilter] = React.useState<HistoryFilter>(emptyFilter)
  const decide = useAction(ledger.reload)

  const entries = ledger.data ?? []
  const balances = balancesByEmployee(entries, timeZone)
  const thisMonth = monthOf(new Date().toISOString(), timeZone)
  // A reversed entry and its reversal cancel out, so neither is "given" or "deducted".
  const monthRows = entries.filter(
    (e) =>
      e.status === "posted" &&
      e.reverses_id === null &&
      e.reversed_by_id === null &&
      monthOf(e.created_at, timeZone) === thisMonth
  )
  const given = monthRows.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0)
  const taken = monthRows.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0)
  const pending = entries.filter((e) => e.status === "pending")
  const activeRules = rules.data?.filter((r) => r.active).length ?? 0
  const months = [...new Set(entries.map((e) => monthOf(e.created_at, timeZone)))].sort().reverse()
  const ranked = [...staff].sort((a, b) => (balances.get(b.id)?.balance ?? 0) - (balances.get(a.id)?.balance ?? 0))

  const onDecide = (e: LedgerEntry, approve: boolean) => void decide.run(() => decideEntry(e.id, approve))
  const showHistory = (employeeId: string) => {
    setFilter({ ...emptyFilter, employeeId })
    setTab("history")
  }

  return (
    <>
      <PageHeader
        title="Points"
        description="Rewards and deductions for every employee, each with its reason."
        actions={
          <>
            <Button variant="outline" onClick={() => setRulesOpen(true)}>
              <SlidersHorizontal data-icon="inline-start" /> Set rules
            </Button>
            <Button onClick={() => setAdjust({})} disabled={!rules.data}>
              <Plus data-icon="inline-start" /> Add or deduct
            </Button>
          </>
        }
      />

      <div className="grid gap-6 *:min-w-0">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Given this month" value={<span className="text-success">{signed(given)}</span>} icon={ArrowUpCircle} hint={monthLabel(thisMonth, "long")} />
          <StatCard label="Deducted this month" value={<span className={taken ? "text-destructive" : undefined}>{taken ? signed(-taken) : 0}</span>} icon={ArrowDownCircle} hint={monthLabel(thisMonth, "long")} />
          <StatCard label="Needs approval" value={pending.length} icon={Hourglass} hint={pending.length ? "Not counted until you decide" : "Nothing waiting"} />
          <StatCard
            label="Rules on"
            value={rules.data ? `${activeRules} of ${rules.data.length}` : undefined}
            icon={ToggleRight}
            hint="Open Set rules to change"
          />
        </div>

        <ErrorNote>{ledger.error ?? rules.error}</ErrorNote>

        {pending.length > 0 && (
          <Card className="ring-warning/40">
            <CardHeader>
              <CardTitle>Needs your approval</CardTitle>
              <CardDescription>These came from rules set to “Hold for my approval”. They do not count until you approve them.</CardDescription>
            </CardHeader>
            <CardContent>
              <ErrorNote>{decide.error}</ErrorNote>
              <EntryList entries={pending} timeZone={timeZone} role="admin" onDecide={onDecide} busy={decide.busy} />
            </CardContent>
          </Card>
        )}

        <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
          <TabsList aria-label="Points views">
            <TabsTab value="balances"><Users aria-hidden /> Balances</TabsTab>
            <TabsTab value="history"><ArrowUpCircle aria-hidden /> History</TabsTab>
          </TabsList>

          <TabsPanel value="balances">
            {ledger.loading ? (
              <p className="text-sm text-muted-foreground">Loading points…</p>
            ) : !ledger.data ? (
              // Never show zero balances when the history failed to load.
              <EmptyState
                icon={Users}
                title="Could not load points"
                description={ledger.error ?? undefined}
                action={<Button variant="outline" onClick={ledger.reload}>Try again</Button>}
              />
            ) : ranked.length === 0 ? (
              <EmptyState icon={Users} title="No active employees" />
            ) : (
              <Card className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead className="text-right">Current</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Earned</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Deducted</TableHead>
                      <TableHead className="hidden text-right md:table-cell">This month</TableHead>
                      <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ranked.map((e) => {
                      const b = balances.get(e.id) ?? { balance: 0, earned: 0, deducted: 0, month: 0, pending: 0 }
                      return (
                        <TableRow key={e.id}>
                          <TableCell>
                            <button type="button" className="flex items-center gap-3 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => showHistory(e.id)}>
                              <EmployeeAvatar employee={e} size="sm" />
                              <span className="flex min-w-0 flex-col">
                                <span className="truncate font-medium hover:underline">{e.full_name}</span>
                                <span className="text-xs text-muted-foreground">
                                  {b.pending ? `${b.pending} waiting for approval` : e.designation ?? e.employee_code}
                                </span>
                              </span>
                            </button>
                          </TableCell>
                          <TableCell className="text-right text-base font-semibold tabular-nums">{b.balance}</TableCell>
                          <TableCell className="hidden text-right text-success tabular-nums sm:table-cell">{signed(b.earned)}</TableCell>
                          <TableCell className={cn("hidden text-right tabular-nums sm:table-cell", b.deducted && "text-destructive")}>{b.deducted ? signed(-b.deducted) : 0}</TableCell>
                          <TableCell className="hidden text-right tabular-nums md:table-cell">{signed(b.month)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="ghost" onClick={() => showHistory(e.id)}>History</Button>
                              <Button size="sm" variant="outline" disabled={!rules.data} onClick={() => setAdjust({ employeeId: e.id })}>Adjust</Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </Card>
            )}
          </TabsPanel>

          <TabsPanel value="history" className="grid gap-3 *:min-w-0">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <NativeSelect aria-label="Employee" value={filter.employeeId} onChange={(e) => setFilter({ ...filter, employeeId: e.target.value })}>
                <option value="">All employees</option>
                {staff.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </NativeSelect>
              <NativeSelect aria-label="Type" value={filter.type} onChange={(e) => setFilter({ ...filter, type: e.target.value as HistoryFilter["type"] })}>
                <option value="all">Added and deducted</option>
                <option value="awards">Added only</option>
                <option value="deductions">Deducted only</option>
                <option value="pending">Needs approval</option>
              </NativeSelect>
              <NativeSelect aria-label="Category" value={filter.category} onChange={(e) => setFilter({ ...filter, category: e.target.value })}>
                <option value="">All categories</option>
                {Object.entries(categories).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
              </NativeSelect>
              <NativeSelect aria-label="Month" value={filter.month} onChange={(e) => setFilter({ ...filter, month: e.target.value })}>
                <option value="">All months</option>
                {months.map((m) => <option key={m} value={m}>{monthLabel(m, "long")}</option>)}
              </NativeSelect>
            </div>
            <ErrorNote>{decide.error}</ErrorNote>
            <EntryList
              entries={filterEntries(entries, filter, timeZone)}
              timeZone={timeZone}
              role="admin"
              onDecide={onDecide}
              onReverse={setReversing}
              busy={decide.busy}
              emptyTitle="Nothing matches"
              emptyText="Try another employee, category or month."
            />
          </TabsPanel>
        </Tabs>
      </div>

      {rules.data && (
        <RulesSheet open={rulesOpen} onOpenChange={setRulesOpen} rules={rules.data} onChanged={reloadAll} />
      )}
      {rules.data && (
        <AdjustPointsDialog
          open={adjust !== null}
          onOpenChange={(open) => !open && setAdjust(null)}
          staff={staff}
          rules={rules.data}
          balances={balances}
          initialEmployeeId={adjust?.employeeId}
          initialKind={adjust?.kind}
          onSaved={ledger.reload}
        />
      )}
      <ReverseDialog entry={reversing} onClose={() => setReversing(null)} onSaved={ledger.reload} />
    </>
  )
}