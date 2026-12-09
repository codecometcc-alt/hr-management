import * as React from "react"
import { FormField } from "@/components/shared/form-field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { todayIso } from "@/lib/format"
import { DAY_PARTS, LEAVE_TYPES, countLeaveDays, fmtDays, isHalf } from "./logic"
import type { DayPart, LeaveInput, LeaveType } from "./types"

export const emptyLeave = (): LeaveInput => ({
  type: "casual",
  part: "full",
  start: todayIso(),
  end: todayIso(),
  reason: "",
})

type Props = {
  value: LeaveInput
  onChange: (next: LeaveInput) => void
  workingDays: number[]
  reasonLabel?: string
}

/** The fields shared by the employee request form and the admin assign/edit form. */
export function LeaveFields({ value, onChange, workingDays, reasonLabel = "Reason" }: Props) {
  const half = isHalf(value.part)
  const days = countLeaveDays(value.start, value.end, value.part, workingDays)
  const set = (patch: Partial<LeaveInput>) => {
    const next = { ...value, ...patch }
    // A half day is one date; an end date can never precede the start.
    if (isHalf(next.part) || next.end < next.start) next.end = next.start
    onChange(next)
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Leave type">
          <NativeSelect aria-label="Leave type" value={value.type} onChange={(e) => set({ type: e.target.value as LeaveType })}>
            {LEAVE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="Duration">
          <NativeSelect aria-label="Duration" value={value.part} onChange={(e) => set({ part: e.target.value as DayPart })}>
            {DAY_PARTS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={half ? "Date" : "From"}>
          <Input type="date" value={value.start} onChange={(e) => set({ start: e.target.value })} />
        </FormField>
        {!half && (
          <FormField label="To">
            <Input type="date" value={value.end} min={value.start} onChange={(e) => set({ end: e.target.value })} />
          </FormField>
        )}
      </div>
      <FormField label={reasonLabel}>
        <Textarea aria-label={reasonLabel} value={value.reason} maxLength={500} onChange={(e) => set({ reason: e.target.value })} />
      </FormField>
      <p className="text-sm text-muted-foreground" role="status">
        {days > 0
          ? `This is ${fmtDays(days)} working day${days === 1 ? "" : "s"}${value.type === "unpaid" ? " (unpaid, not deducted from your balance)." : "."}`
          : "No working days in this selection."}
      </p>
    </div>
  )
}