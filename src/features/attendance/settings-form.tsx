import * as React from "react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { updateSettings } from "@/features/attendance/api"
import { formatMinutes } from "@/features/attendance/format"
import type { AttendanceSettings } from "@/features/attendance/types"
import { ApiError } from "@/features/employees/api"

type Props = {
  settings: AttendanceSettings
  onSaved: (settings: AttendanceSettings) => void
}

const timeZones: string[] =
  typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : []

function endTime(start: string, workMinutes: number) {
  const [h, m] = start.split(":").map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return "—"
  const total = (h * 60 + m + workMinutes) % (24 * 60)
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`
}

export function AttendanceSettingsForm({ settings, onSaved }: Props) {
  const [start, setStart] = React.useState(settings.expected_start_time.slice(0, 5))
  const [hours, setHours] = React.useState(String(settings.work_minutes / 60))
  const [allowance, setAllowance] = React.useState(String(settings.break_allowance_minutes))
  const [grace, setGrace] = React.useState(String(settings.late_grace_minutes))
  const [zone, setZone] = React.useState(settings.timezone)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [formError, setFormError] = React.useState<string | null>(null)
  const [saved, setSaved] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setSaved(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const workMinutes = Math.round(Number(hours) * 60)
    const next: Record<string, string> = {}
    if (!/^\d{2}:\d{2}$/.test(start)) next.start = "Choose the expected arrival time."
    if (!(workMinutes >= 60 && workMinutes <= 960)) next.hours = "Enter between 1 and 16 hours."
    const allowanceN = Number(allowance)
    if (!Number.isInteger(allowanceN) || allowanceN < 0 || allowanceN > 480)
      next.allowance = "Enter whole minutes, 0 to 480."
    const graceN = Number(grace)
    if (!Number.isInteger(graceN) || graceN < 0 || graceN > 120)
      next.grace = "Enter whole minutes, 0 to 120."
    if (!zone.trim()) next.zone = "Enter a time zone, e.g. Asia/Kolkata."
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    try {
      onSaved(
        await updateSettings({
          expected_start_time: start,
          work_minutes: workMinutes,
          break_allowance_minutes: allowanceN,
          late_grace_minutes: graceN,
          timezone: zone.trim(),
        })
      )
      setSaved(true)
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Something went wrong.")
    } finally {
      setBusy(false)
    }
  }

  const workMinutes = Math.round(Number(hours) * 60)
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Expected arrival time" error={errors.start}>
          <Input type="time" value={start} onChange={(e) => touch(setStart)(e.target.value)} />
        </FormField>
        <FormField
          label="Working hours per day"
          description={
            workMinutes >= 60
              ? `Expected departure ${endTime(start, workMinutes)} (${formatMinutes(workMinutes)}).`
              : undefined
          }
          error={errors.hours}
        >
          <Input type="number" inputMode="decimal" min={1} max={16} step={0.25} value={hours} onChange={(e) => touch(setHours)(e.target.value)} />
        </FormField>
        <FormField label="Permitted break per day (minutes)" error={errors.allowance}>
          <Input type="number" inputMode="numeric" min={0} max={480} step={1} value={allowance} onChange={(e) => touch(setAllowance)(e.target.value)} />
        </FormField>
        <FormField
          label="Late arrival grace period (minutes)"
          description="Arriving within this time after the expected time is not counted as late."
          error={errors.grace}
        >
          <Input type="number" inputMode="numeric" min={0} max={120} step={1} value={grace} onChange={(e) => touch(setGrace)(e.target.value)} />
        </FormField>
        <FormField label="Time zone" description="Decides each attendance day and when lateness is judged." error={errors.zone} className="sm:col-span-2">
          <Input list="attendance-time-zones" value={zone} onChange={(e) => touch(setZone)(e.target.value)} />
          <datalist id="attendance-time-zones">
            {timeZones.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </FormField>
      </div>

      <p className="text-xs text-muted-foreground">
        Changes apply to check-ins from now on. Days already recorded keep the rules they were
        checked in under.
      </p>
      {formError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>
      )}
      {saved && (
        <p role="status" className="rounded-md bg-success/10 px-3 py-2 text-sm text-success">Settings saved.</p>
      )}
      <div>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button>
      </div>
    </form>
  )
}