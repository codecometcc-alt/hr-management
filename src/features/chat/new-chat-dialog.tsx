import * as React from "react"
import { MessageSquarePlus, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { createGroup, openDirect } from "./api"
import { ChatAvatar } from "./chat-avatar"
import { useChat } from "./chat-context"

const row = "flex w-full cursor-pointer items-center gap-3 rounded-md p-2 text-left hover:bg-muted"

export function NewChatDialog({ onOpened }: { onOpened: (conversationId: string) => void }) {
  const { contacts, refresh } = useChat()
  const [open, setOpen] = React.useState(false)
  const [group, setGroup] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [search, setSearch] = React.useState("")
  const [picked, setPicked] = React.useState<string[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const shown = contacts.filter((c) => c.full_name.toLowerCase().includes(search.trim().toLowerCase()))

  function reset(next: boolean) {
    setOpen(next)
    setGroup(false)
    setTitle("")
    setSearch("")
    setPicked([])
    setError(null)
  }

  async function start(create: () => Promise<string>) {
    setBusy(true)
    try {
      const id = await create()
      await refresh()
      reset(false)
      onOpened(id)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the chat.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label="New chat" onClick={() => reset(true)}><MessageSquarePlus /></Button>
      <Dialog open={open} onOpenChange={reset}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{group ? "New group" : "New chat"}</DialogTitle>
            <DialogDescription>{group ? "Name the group and pick members." : "Pick someone to message."}</DialogDescription>
          </DialogHeader>
          {group ? (
            <Input placeholder="Group name" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
          ) : (
            <Button variant="outline" onClick={() => setGroup(true)}><Users /> Create a group</Button>
          )}
          <Input placeholder="Search people" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="max-h-72 overflow-y-auto">
            {shown.map((c) => {
              const checked = picked.includes(c.id)
              const person = (
                <>
                  <ChatAvatar name={c.full_name} path={c.avatar_path} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.full_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{c.designation ?? c.role}</span>
                  </span>
                </>
              )
              return (
                <li key={c.id}>
                  {group ? (
                    <label className={row}>
                      <input type="checkbox" className="size-4 accent-emerald-600" checked={checked}
                        onChange={() => setPicked(checked ? picked.filter((p) => p !== c.id) : [...picked, c.id])} />
                      {person}
                    </label>
                  ) : (
                    <button type="button" className={row} disabled={busy} onClick={() => void start(() => openDirect(c.id))}>
                      {person}
                    </button>
                  )}
                </li>
              )
            })}
            {shown.length === 0 && <li className="p-4 text-center text-muted-foreground">No one found.</li>}
          </ul>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {group && (
            <Button disabled={busy || !title.trim() || picked.length === 0} onClick={() => void start(() => createGroup(title, picked))}>
              Create group
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
