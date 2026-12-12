import * as React from "react"
import { ImagePlus, MessageSquarePlus, Users } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { createGroup, openDirect, setGroupPhoto } from "./api"
import { useChat } from "./chat-context"
import { checkImage, IMAGE_TYPES } from "./logic"
import { PeoplePicker } from "./people-picker"

export function NewChatDialog({ onOpened }: { onOpened: (conversationId: string) => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label="New chat" onClick={() => setOpen(true)}><MessageSquarePlus /></Button>
      {/* Mounted only while open, so the form starts empty every time. */}
      {open && <NewChatForm onClose={() => setOpen(false)} onOpened={onOpened} />}
    </>
  )
}

function NewChatForm({ onClose, onOpened }: { onClose: () => void; onOpened: (id: string) => void }) {
  const { contacts, refresh } = useChat()
  const [group, setGroup] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [photo, setPhoto] = React.useState<File | null>(null)
  const [picked, setPicked] = React.useState<string[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  async function start(create: () => Promise<string>) {
    setBusy(true)
    try {
      const id = await create()
      if (group && photo)
        await setGroupPhoto(id, photo).catch(() =>
          toast.error("Group created without its photo", { description: "Add it again from group info." })
        )
      await refresh()
      onClose()
      onOpened(id)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the chat.")
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{group ? "New group" : "New chat"}</DialogTitle>
          <DialogDescription>{group ? "Name the group and pick members." : "Pick someone to message."}</DialogDescription>
        </DialogHeader>
        {group ? (
          <>
            <Input placeholder="Group name" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed p-3 text-muted-foreground hover:bg-muted">
              <ImagePlus className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{photo ? photo.name : "Add a group photo (optional)"}</span>
              <input type="file" className="sr-only" accept={IMAGE_TYPES.join(",")}
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  const issue = file ? checkImage(file) : null
                  setError(issue)
                  setPhoto(issue ? null : file)
                }} />
            </label>
          </>
        ) : (
          <Button variant="outline" onClick={() => setGroup(true)}><Users /> Create a group</Button>
        )}
        <PeoplePicker
          people={contacts}
          selected={group ? picked : undefined}
          disabled={busy}
          onPick={(id) => {
            if (!group) return void start(() => openDirect(id))
            setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
          }}
        />
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {group && (
          <Button disabled={busy || !title.trim() || picked.length === 0} onClick={() => void start(() => createGroup(title, picked))}>
            {busy ? "Creating…" : "Create group"}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  )
}