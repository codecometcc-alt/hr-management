import * as React from "react"
import { Input } from "@/components/ui/input"
import { ChatAvatar } from "./chat-avatar"
import type { Contact } from "./types"

type Props = {
  people: Contact[]
  /** Pass a list to show checkboxes; leave out to pick one person with a click. */
  selected?: string[]
  disabled?: boolean
  onPick: (id: string) => void
}

const row = "flex w-full cursor-pointer items-center gap-3 rounded-md p-2 text-left hover:bg-muted"

export function PeoplePicker({ people, selected, disabled, onPick }: Props) {
  const [search, setSearch] = React.useState("")
  const query = search.trim().toLowerCase()
  const shown = people.filter((p) => p.full_name.toLowerCase().includes(query))

  return (
    <>
      <Input aria-label="Search people" placeholder="Search people" value={search} onChange={(e) => setSearch(e.target.value)} />
      <ul className="max-h-56 overflow-y-auto">
        {shown.map((p) => {
          const person = (
            <>
              <ChatAvatar name={p.full_name} path={p.avatar_path} size="sm" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.full_name}</span>
                <span className="block truncate text-xs text-muted-foreground">{p.designation ?? p.role}</span>
              </span>
            </>
          )
          return (
            <li key={p.id}>
              {selected ? (
                <label className={row}>
                  <input type="checkbox" className="size-4 accent-emerald-600" disabled={disabled}
                    checked={selected.includes(p.id)} onChange={() => onPick(p.id)} />
                  {person}
                </label>
              ) : (
                <button type="button" className={row} disabled={disabled} onClick={() => onPick(p.id)}>
                  {person}
                </button>
              )}
            </li>
          )
        })}
        {shown.length === 0 && <li className="p-4 text-center text-muted-foreground">No one found.</li>}
      </ul>
    </>
  )
}