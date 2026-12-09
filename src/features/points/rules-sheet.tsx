import * as React from "react"
import { Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { deleteRule, runChecks, saveRule, setRuleActive } from "@/features/points/api"
import { ruleCondition, rulePointsText, ruleSchedule, thresholdFields } from "@/features/points/logic"
import { categories, categoryOf, weekdays, type Category, type Rule, type RuleKind } from "@/features/points/types"
import { ErrorNote } from "@/features/tasks/badges"
import { useAction } from "@/features/tasks/use-action"
import { cn } from "@/lib/utils"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  rules: Rule[]
  /** Reload rules (and the ledger, since checks may add entries). */
  onChanged: () => void
}

/** The point rules settings, shown only when the admin opens "Set rules". */
export function RulesSheet({ open, onOpenChange, rules, onChanged }: Props) {
  const [editing, setEditing] = React.useState<string | null>(null) // rule id or "new"
  const [checkResult, setCheckResult] = React.useState<string | null>(null)
  const checks = useAction(onChanged)
  const automatic = rules.filter((r) => r.trigger)
  const manual = rules.filter((r) => !r.trigger)

  async function check() {
    setCheckResult(null)
    let added = 0
    const ok = await checks.run(async () => {
      added = await runChecks()
    })
    if (ok) setCheckResult(added ? `${added} new ${added === 1 ? "entry" : "entries"} added.` : "Everything is up to date.")
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full max-w-2xl bg-background text-foreground sm:max-w-2xl">
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="flex flex-col gap-1">
            <SheetTitle className="text-lg">Point rules</SheetTitle>
            <SheetDescription>
              Switch rules on or off and set how many points each is worth. A rule only looks at activity from the moment it is switched on.
            </SheetDescription>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => onOpenChange(false)}>
            <X />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <div className="grid gap-8">
            <section className="grid gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="font-semibold">Automatic rules</h3>
                  <p className="text-sm text-muted-foreground">The system credits or deducts these by itself, with the reason written out.</p>
                </div>
                <Button variant="outline" size="sm" disabled={checks.busy} onClick={() => void check()}>
                  <RefreshCw data-icon="inline-start" className={cn(checks.busy && "animate-spin")} /> Run checks now
                </Button>
              </div>
              {checkResult && <p className="text-sm text-success" role="status">{checkResult}</p>}
              <ErrorNote>{checks.error}</ErrorNote>
              <ul className="grid gap-2">
                {automatic.map((r) => (
                  <RuleCard key={r.id} rule={r} editing={editing === r.id} onEdit={setEditing} onChanged={onChanged} />
                ))}
              </ul>
            </section>

            <section className="grid gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="font-semibold">Manual rules</h3>
                  <p className="text-sm text-muted-foreground">Reasons you can pick when adding or deducting points by hand.</p>
                </div>
                <Button variant="outline" size="sm" disabled={editing === "new"} onClick={() => setEditing("new")}>
                  <Plus data-icon="inline-start" /> New rule
                </Button>
              </div>
              <ul className="grid gap-2">
                {editing === "new" && (
                  <li className="rounded-xl p-4 ring-1 ring-primary/40">
                    <RuleForm rule={null} onDone={() => { setEditing(null); onChanged() }} onCancel={() => setEditing(null)} />
                  </li>
                )}
                {manual.map((r) => (
                  <RuleCard key={r.id} rule={r} editing={editing === r.id} onEdit={setEditing} onChanged={onChanged} />
                ))}
              </ul>
            </section>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function RuleCard({ rule, editing, onEdit, onChanged }: {
  rule: Rule
  editing: boolean
  onEdit: (id: string | null) => void
  onChanged: () => void
}) {
  const toggle = useAction(onChanged)
  const award = rule.kind === "award"
  const Icon = categoryOf(rule.category).icon
  return (
    <li className={cn("rounded-xl p-4 ring-1 ring-foreground/10 transition-colors", !rule.active && "bg-muted/40", editing && "ring-primary/40")}>
      <div className="flex items-start gap-3">
        <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", rule.active ? (award ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive") : "bg-muted text-muted-foreground")} aria-hidden>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className={cn("font-medium", !rule.active && "text-muted-foreground")}>{rule.name}</p>
            <span className={cn("text-sm font-semibold", award ? "text-success" : "text-destructive", !rule.active && "opacity-60")}>
              {rulePointsText(rule)}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">{ruleCondition(rule)}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {ruleSchedule(rule)}
            {rule.requires_approval && " · held for your approval"}
            {!rule.active && " · switched off"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!editing && (
            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${rule.name}`} onClick={() => onEdit(rule.id)}>
              <Pencil />
            </Button>
          )}
          <Switch
            checked={rule.active}
            disabled={toggle.busy}
            aria-label={`${rule.name}: ${rule.active ? "on" : "off"}`}
            onCheckedChange={(on) => void toggle.run(() => setRuleActive(rule.id, on))}
          />
        </div>
      </div>
      <ErrorNote>{toggle.error}</ErrorNote>
      {editing && (
        <div className="mt-4 border-t pt-4">
          <RuleForm rule={rule} onDone={() => { onEdit(null); onChanged() }} onCancel={() => onEdit(null)} />
        </div>
      )}
    </li>
  )
}

function RuleForm({ rule, onDone, onCancel }: { rule: Rule | null; onDone: () => void; onCancel: () => void }) {
  const auto = Boolean(rule?.trigger)
  const field = rule?.trigger ? thresholdFields[rule.trigger] : undefined
  const [name, setName] = React.useState(rule?.name ?? "")
  const [description, setDescription] = React.useState(rule?.description ?? "")
  const [points, setPoints] = React.useState(String(rule?.points ?? 10))
  const [kind, setKind] = React.useState<RuleKind>(rule?.kind ?? "award")
  const [category, setCategory] = React.useState<Category>((rule?.category as Category) ?? "initiative")
  const [threshold, setThreshold] = React.useState(rule?.threshold != null ? String(rule.threshold) : "")
  const [approval, setApproval] = React.useState(rule?.requires_approval ?? false)
  const [options, setOptions] = React.useState(rule?.options ?? {})
  const [holidays, setHolidays] = React.useState((rule?.options?.holidays ?? []).join("\n"))
  const { run, busy, error } = useAction(() => undefined)
  const remove = useAction(() => undefined)

  const pointsValue = Number(points)
  const pointsOk = Number.isInteger(pointsValue) && pointsValue >= 1 && pointsValue <= 1000
  const thresholdValue = Number(threshold)
  const thresholdOk = !field || (threshold !== "" && thresholdValue >= field.min && thresholdValue <= field.max)
  const holidayList = holidays.split(/[\s,]+/).filter(Boolean)
  const holidaysOk = holidayList.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
  const workDays = options.work_days ?? [1, 2, 3, 4, 5, 6]
  const canSave = name.trim().length >= 2 && pointsOk && thresholdOk && holidaysOk && (rule?.trigger !== "absence" || workDays.length > 0)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const ok = await run(() =>
      saveRule({
        id: rule?.id ?? null,
        name: name.trim(),
        description: description.trim(),
        points: pointsValue,
        kind,
        category,
        active: rule?.active ?? true,
        requiresApproval: approval,
        threshold: field ? thresholdValue : null,
        options: rule?.trigger === "absence" ? { ...options, holidays: holidayList } : options,
      })
    )
    if (ok) onDone()
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => void submit(e)}>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <FormField label="Activity name">
          <Input aria-label="Activity name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField
          label={rule?.trigger === "task_completed" && (options.use_task_reward ?? true) ? "Default points" : "Points"}
          error={points !== "" && !pointsOk ? "1 to 1000" : undefined}
        >
          <Input aria-label="Points" type="number" min={1} max={1000} step={1} value={points} onChange={(e) => setPoints(e.target.value)} />
        </FormField>
      </div>

      {!auto && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Type">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Type">
                {(["award", "deduction"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    onClick={() => setKind(k)}
                    className={cn(
                      "h-7 rounded-md text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      kind === k ? "bg-background shadow-xs" : "text-muted-foreground"
                    )}
                  >
                    {k === "award" ? "Award" : "Deduction"}
                  </button>
                ))}
              </div>
            </FormField>
            <FormField label="Category">
              <NativeSelect aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                {Object.entries(categories).filter(([k]) => k !== "quality").map(([k, c]) => (
                  <option key={k} value={k}>{c.label}</option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField label="When to use it" description="Shown to employees in “How points work”.">
            <Textarea aria-label="When to use it" className="min-h-16" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
        </>
      )}

      {field && (
        <FormField label={field.label} description={field.hint} error={threshold !== "" && !thresholdOk ? `${field.min} to ${field.max}` : undefined}>
          <div className="flex items-center gap-2">
            <Input aria-label={field.label} className="w-28" type="number" min={field.min} max={field.max} step={field.step} value={threshold} onChange={(e) => setThreshold(e.target.value)} />
            <span className="text-sm text-muted-foreground">{field.suffix}</span>
          </div>
        </FormField>
      )}

      {rule?.trigger === "task_completed" && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={options.use_task_reward ?? true}
            onChange={(e) => setOptions({ ...options, use_task_reward: e.target.checked })} />
          <span>
            Use the reward points set on each task
            <span className="block text-xs text-muted-foreground">Otherwise every approved task earns the same points.</span>
          </span>
        </label>
      )}
      {rule?.trigger === "consistent_month" && (
        <FormField label="Approved tasks needed in the month">
          <Input aria-label="Approved tasks needed in the month" className="w-28" type="number" min={1} max={100} value={options.min_reviews ?? 3}
            onChange={(e) => setOptions({ ...options, min_reviews: Number(e.target.value) })} />
        </FormField>
      )}
      {rule?.trigger === "attendance_month" && (
        <FormField label="Days present needed in the month">
          <Input aria-label="Days present needed in the month" className="w-28" type="number" min={1} max={31} value={options.min_days ?? 20}
            onChange={(e) => setOptions({ ...options, min_days: Number(e.target.value) })} />
        </FormField>
      )}
      {rule?.trigger === "absence" && (
        <>
          <FormField label="Working days" description="Days without a check-in only count on these days. Also used by Good attendance.">
            <div className="flex flex-wrap gap-1.5">
              {weekdays.map((d) => {
                const on = workDays.includes(d.value)
                return (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setOptions({ ...options, work_days: on ? workDays.filter((v) => v !== d.value) : [...workDays, d.value].sort() })}
                    className={cn(
                      "h-8 w-12 rounded-md text-sm font-medium ring-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      on ? "bg-primary text-primary-foreground ring-primary" : "text-muted-foreground ring-border"
                    )}
                  >
                    {d.short}
                  </button>
                )
              })}
            </div>
          </FormField>
          <FormField label="Company holidays" description="One date per line, like 2026-12-25. No absence is charged on these days."
            error={holidaysOk ? undefined : "Use dates like 2026-12-25."}>
            <Textarea aria-label="Company holidays" className="min-h-16 font-mono" value={holidays} onChange={(e) => setHolidays(e.target.value)} />
          </FormField>
        </>
      )}

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={approval} onChange={(e) => setApproval(e.target.checked)} />
        <span>
          Hold for my approval
          <span className="block text-xs text-muted-foreground">
            {auto ? "Automatic entries wait in “Needs approval” and only count once you approve them." : "Entries you add by hand always count right away."}
          </span>
        </span>
      </label>

      <ErrorNote>{error ?? remove.error}</ErrorNote>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy || !canSave}>{rule ? "Save changes" : "Add rule"}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        {rule && !auto && (
          <Button type="button" variant="destructive" className="ml-auto" disabled={remove.busy}
            onClick={() => void remove.run(() => deleteRule(rule.id)).then((ok) => ok && onDone())}>
            <Trash2 data-icon="inline-start" /> Delete
          </Button>
        )}
      </div>
    </form>
  )
}