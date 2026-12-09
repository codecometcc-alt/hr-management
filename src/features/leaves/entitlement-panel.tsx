import * as React from "react"
import { Users } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { FormField } from "@/components/shared/form-field"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Employee } from "@/features/employees/types"
import { setEntitlement, setLeaveSettings } from "./api"
import { ErrorText } from "./badges"
import { useLeaveAction, useLeaveBalances, useLeaveSettings } from "./hooks"
import { WEEKDAYS, availableBalance, fmtDays } from "./logic"
import type { LeaveSettings } from "./types"

type Props = { year: number; employees: Employee[]; onChanged: () => void }

export function EntitlementPanel({ year, employees, onChanged }: Props) {
  const settings = useLeaveSettings()
  const balances = useLeaveBalances(year)
  const names = React.useMemo(() => new Map(employees.map((e) => [e.id, e.full_name])), [employees])
  const refresh = () => {
    settings.reload()
    balances.reload()
    onChanged()
  }

  if (settings.error || balances.error) {
    return <EmptyState icon={Users} title="Could not load entitlement" description={settings.error ?? balances.error ?? undefined} />
  }
  if (!settings.data || !balances.data) return <LoadingScreen label="Loading entitlement…" />

  return (
    <div className="grid gap-4">
      <SettingsCard key={`${settings.data.default_days}:${settings.data.working_days.join()}`} settings={settings.data} onSaved={refresh} />
      <Card className="p-0">
        <CardHeader className="pt-4">
          <CardTitle>Allocation for {year}</CardTitle>
          <CardDescription>Change one person’s days; reset returns them to the default.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Allocated</TableHead>
                <TableHead>Used</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead className="w-40"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {balances.data.map((b) => (
                <BalanceRow
                  key={`${b.employee_id}:${b.allocated}:${b.is_custom}`}
                  name={names.get(b.employee_id) ?? "—"}
                  balance={b}
                  year={year}
                  onSaved={refresh}
                />
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

function SettingsCard({ settings, onSaved }: { settings: LeaveSettings; onSaved: () => void }) {
  const [days, setDays] = React.useState(String(settings.default_days))
  const [working, setWorking] = React.useState<number[]>(settings.working_days)
  const { run, busy, error } = useLeaveAction()
  const value = Number(days)
  const valid = days.trim() !== "" && value >= 0 && value <= 365 && working.length > 0
  const toggle = (d: number) => setWorking((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort()))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Defaults</CardTitle>
        <CardDescription>Applies to everyone without a custom allocation. Only working days are deducted.</CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        <FormField label="Default leave days per year" className="max-w-48">
          <Input type="number" min={0} max={365} step={0.5} value={days} onChange={(e) => setDays(e.target.value)} />
        </FormField>
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Working days</legend>
          <div className="flex flex-wrap gap-3">
            {WEEKDAYS.map((d) => (
              <label key={d.value} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={working.includes(d.value)} onChange={() => toggle(d.value)} /> {d.label}
              </label>
            ))}
          </div>
        </fieldset>
        <ErrorText>{error}</ErrorText>
        <div>
          <Button disabled={busy || !valid} onClick={() => void run(() => setLeaveSettings(value, working)).then((ok) => ok && onSaved())}>
            Save defaults
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function BalanceRow({ name, balance: b, year, onSaved }: { name: string; balance: import("./types").LeaveBalance; year: number; onSaved: () => void }) {
  const [draft, setDraft] = React.useState(String(b.allocated))
  const { run, busy, error } = useLeaveAction()
  const value = Number(draft)
  const valid = draft.trim() !== "" && value >= 0 && value <= 365
  const save = (days: number | null) => void run(() => setEntitlement(b.employee_id, year, days)).then((ok) => ok && onSaved())

  return (
    <TableRow>
      <TableCell className="font-medium">
        {name} {b.is_custom && <Badge variant="outline">Custom</Badge>}
        {error && <span className="block text-xs text-destructive">{error}</span>}
      </TableCell>
      <TableCell>
        <Input aria-label={`Allocated days for ${name}`} className="w-24" type="number" min={0} max={365} step={0.5} value={draft} onChange={(e) => setDraft(e.target.value)} />
      </TableCell>
      <TableCell className="tabular-nums">{fmtDays(b.used)}</TableCell>
      <TableCell className="tabular-nums">{fmtDays(availableBalance(b.allocated, b.used, 0))}</TableCell>
      <TableCell>
        <div className="flex justify-end gap-1">
          {b.is_custom && <Button variant="ghost" size="sm" disabled={busy} onClick={() => save(null)}>Reset</Button>}
          <Button variant="outline" size="sm" disabled={busy || !valid || value === b.allocated} onClick={() => save(value)}>Save</Button>
        </div>
      </TableCell>
    </TableRow>
  )
}