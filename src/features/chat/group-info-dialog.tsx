import * as React from "react"
import { Camera, LogOut, UserPlus, X } from "lucide-react"
import { useNavigate } from "react-router"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { addMembers, leaveGroup, removeMember, renameGroup, setGroupPhoto } from "./api"
import { ChatAvatar } from "./chat-avatar"
import { useChat } from "./chat-context"
import { checkImage, IMAGE_TYPES } from "./logic"
import { PeoplePicker } from "./people-picker"
import type { Conversation } from "./types"

type Props = { conversation: Conversation; onClose: () => void; leftTo: string }

export function GroupInfoDialog({ conversation: c, onClose, leftTo }: Props) {
  const { me, contacts, refresh } = useChat()
  const navigate = useNavigate()
  const [title, setTitle] = React.useState(c.title ?? "")
  const [adding, setAdding] = React.useState(false)
  const [picked, setPicked] = React.useState<string[]>([])
  const [confirm, setConfirm] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const isAdmin = c.members.some((m) => m.id === me && m.is_admin)
  const outsiders = contacts.filter((p) => !c.members.some((m) => m.id === p.id))

  async function run(action: () => Promise<unknown>, done?: () => void) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await refresh()
      done?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Group info</DialogTitle>
          <DialogDescription>{c.members.length} {c.members.length === 1 ? "member" : "members"}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-2">
          <ChatAvatar name={c.title ?? "Group"} path={c.avatar_path} group size="lg" />
          {isAdmin && (
            <label className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400">
              <Camera className="size-4" aria-hidden /> {c.avatar_path ? "Change photo" : "Add photo"}
              <input type="file" className="sr-only" accept={IMAGE_TYPES.join(",")} disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ""
                  if (!file) return
                  const issue = checkImage(file)
                  if (issue) return setError(issue)
                  void run(() => setGroupPhoto(c.id, file))
                }} />
            </label>
          )}
        </div>

        {isAdmin ? (
          <form className="flex gap-2" onSubmit={(e) => {
            e.preventDefault()
            void run(() => renameGroup(c.id, title))
          }}>
            <Input aria-label="Group name" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
            <Button type="submit" variant="outline" disabled={busy || !title.trim() || title.trim() === c.title}>Save</Button>
          </form>
        ) : (
          <p className="text-center text-base font-semibold">{c.title}</p>
        )}

        {error && <p role="alert" className="text-destructive">{error}</p>}

        {adding ? (
          <div className="space-y-2">
            <PeoplePicker people={outsiders} selected={picked} disabled={busy}
              onPick={(id) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))} />
            <p className="text-xs text-muted-foreground">New members see messages sent after they join.</p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
              <Button disabled={busy || picked.length === 0}
                onClick={() => void run(() => addMembers(c.id, picked), () => {
                  setAdding(false)
                  setPicked([])
                })}>
                Add {picked.length > 0 && picked.length}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {isAdmin && <Button variant="outline" onClick={() => setAdding(true)}><UserPlus /> Add people</Button>}
            <ul className="max-h-56 overflow-y-auto">
              {c.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 p-2">
                  <ChatAvatar name={m.full_name} path={m.avatar_path} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-medium">{m.id === me ? "You" : m.full_name}</span>
                  {m.is_admin && <Badge variant="success">Admin</Badge>}
                  {isAdmin && m.id !== me && (confirm === m.id ? (
                    <Button variant="destructive" size="xs" disabled={busy}
                      onClick={() => void run(() => removeMember(c.id, m.id), () => setConfirm(null))}>
                      Remove?
                    </Button>
                  ) : (
                    <Button variant="ghost" size="icon-xs" aria-label={`Remove ${m.full_name}`} onClick={() => setConfirm(m.id)}><X /></Button>
                  ))}
                </li>
              ))}
            </ul>
          </>
        )}

        <Button variant="destructive" disabled={busy}
          onClick={() => {
            if (confirm !== "leave") return setConfirm("leave")
            void run(() => leaveGroup(c.id), () => void navigate(leftTo))
          }}>
          <LogOut /> {confirm === "leave" ? "Tap again to leave" : "Leave group"}
        </Button>
      </DialogContent>
    </Dialog>
  )
}