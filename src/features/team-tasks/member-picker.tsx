import { Crown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Props = {
  people: { id: string; full_name: string }[]
  selected: string[]
  leaderId: string
  /** Members cannot be changed after the task is created. */
  locked: boolean
  onChange: (selected: string[], leaderId: string) => void
  /** Shown beside a selected member. */
  points: Record<string, number>
  onPoints?: (id: string, value: number) => void
}

export function MemberPicker({ people, selected, leaderId, locked, onChange, points, onPoints }: Props) {
  function toggle(id: string) {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]
    onChange(next, next.includes(leaderId) ? leaderId : (next[0] ?? ""))
  }

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Team members ({selected.length})</legend>
      <ul className="max-h-56 divide-y overflow-y-auto rounded-md border">
        {people.map((p) => {
          const on = selected.includes(p.id)
          return (
            <li key={p.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <label className="flex flex-1 items-center gap-2">
                <input type="checkbox" className="size-4 accent-primary" checked={on} disabled={locked} onChange={() => toggle(p.id)} />
                {p.full_name}
              </label>
              {on && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant={leaderId === p.id ? "default" : "ghost"}
                    aria-pressed={leaderId === p.id}
                    onClick={() => onChange(selected, p.id)}
                  >
                    <Crown data-icon="inline-start" /> Leader
                  </Button>
                  {onPoints ? (
                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      className="w-20"
                      aria-label={`Points for ${p.full_name}`}
                      value={Number.isNaN(points[p.id]) ? "" : (points[p.id] ?? "")}
                      onChange={(e) => onPoints(p.id, e.target.value === "" ? NaN : Number(e.target.value))}
                    />
                  ) : (
                    <span className="w-20 text-right text-muted-foreground tabular-nums">{points[p.id]} pts</span>
                  )}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
