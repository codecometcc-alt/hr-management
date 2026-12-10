import * as React from "react"
import { Ban, Check, CheckCheck, ChevronDown, Clock, RotateCcw } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { mediaUrl } from "./api"
import { previewText, timeOf } from "./logic"
import type { UiMessage } from "./types"
import { VoicePlayer } from "./voice-player"

function useMedia(message: UiMessage) {
  const { media_path: path, localUrl } = message
  const [loaded, setLoaded] = React.useState<{ path: string; url: string | null } | null>(null)
  React.useEffect(() => {
    if (!path || localUrl) return
    let cancelled = false
    void mediaUrl(path).then((url) => !cancelled && setLoaded({ path, url }))
    return () => {
      cancelled = true
    }
  }, [path, localUrl])
  return localUrl ?? (loaded && loaded.path === path ? loaded.url : null)
}

function Photo({ url, caption }: { url: string | null; caption: string | null }) {
  const [open, setOpen] = React.useState(false)
  if (!url) return <div className="h-44 w-60 max-w-full animate-pulse rounded-md bg-black/10 dark:bg-white/10" />
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block cursor-zoom-in overflow-hidden rounded-md">
        <img src={url} alt={caption ?? "Shared photo"} className="max-h-72 min-h-24 w-60 max-w-full object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl p-3">
          <DialogTitle className="sr-only">Photo</DialogTitle>
          <img src={url} alt={caption ?? "Shared photo"} className="max-h-[80svh] w-full object-contain" />
        </DialogContent>
      </Dialog>
    </>
  )
}

type Props = {
  message: UiMessage
  mine: boolean
  read: boolean
  /** Shown above the first bubble of a run in group chats. */
  senderName?: string
  quoted?: { name: string; message: UiMessage }
  onReply: () => void
  onDelete: () => void
  onRetry: () => void
}

export function MessageBubble({ message: m, mine, read, senderName, quoted, onReply, onDelete, onRetry }: Props) {
  const url = useMedia(m)
  const deleted = m.deleted_at !== null

  return (
    <div className={cn("group flex", mine ? "justify-end" : "justify-start")}>
      <div className={cn(
        "relative max-w-[85%] rounded-2xl px-2.5 py-1.5 text-sm shadow-xs sm:max-w-[70%]",
        mine
          ? "rounded-tr-sm bg-emerald-100 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-50"
          : "rounded-tl-sm border bg-card text-card-foreground"
      )}>
        {senderName && <p className="mb-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{senderName}</p>}

        {quoted && !deleted && (
          <div className="mb-1 rounded-md border-l-4 border-emerald-600 bg-black/5 px-2 py-1 text-xs dark:bg-white/10">
            <p className="font-semibold">{quoted.name}</p>
            <p className="line-clamp-2 opacity-80">{previewText(quoted.message)}</p>
          </div>
        )}

        {deleted ? (
          <p className="flex items-center gap-1.5 italic opacity-60"><Ban className="size-3.5" aria-hidden /> This message was deleted</p>
        ) : (
          <>
            {m.kind === "image" && <Photo url={url} caption={m.body} />}
            {m.kind === "voice" && <VoicePlayer src={url} seconds={m.duration_seconds ?? 0} />}
            {m.body && <p className="wrap-anywhere whitespace-pre-wrap">{m.body}</p>}
          </>
        )}

        <p className="flex items-center justify-end gap-1 text-[10px] leading-4 opacity-60">
          {timeOf(m.created_at)}
          {mine && !deleted && (
            m.status === "sending" ? <Clock className="size-3" aria-label="Sending" />
              : m.status === "failed" ? null
              : read ? <CheckCheck className="size-3.5 text-sky-600 dark:text-sky-300" aria-label="Read" />
              : <Check className="size-3.5" aria-label="Sent" />
          )}
        </p>

        {m.status === "failed" && (
          <button type="button" onClick={onRetry} className="flex cursor-pointer items-center gap-1 text-xs font-medium text-destructive">
            <RotateCcw className="size-3" /> Not sent. Tap to retry
          </button>
        )}

        {!deleted && !m.status && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="Message actions"
              className="absolute top-1 right-1 flex size-5 cursor-pointer items-center justify-center rounded-full bg-background/90 text-foreground opacity-0 shadow-xs group-hover:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100 pointer-coarse:opacity-70">
              <ChevronDown className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={onReply}>Reply</DropdownMenuItem>
              {m.body && <DropdownMenuItem onClick={() => void navigator.clipboard.writeText(m.body ?? "")}>Copy text</DropdownMenuItem>}
              {mine && <DropdownMenuItem className="text-destructive" onClick={onDelete}>Delete for everyone</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )
}
