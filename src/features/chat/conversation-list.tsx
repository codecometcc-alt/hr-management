import * as React from "react"
import { Pin, Search, Timer } from "lucide-react"
import { Link } from "react-router"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { ChatAvatar } from "./chat-avatar"
import { useChat } from "./chat-context"
import { conversationName, conversationPhoto, listTime, previewText } from "./logic"
import { NewChatDialog } from "./new-chat-dialog"

type Props = { basePath: string; activeId?: string; onOpened: (id: string) => void; className?: string }

export function ConversationList({ basePath, activeId, onOpened, className }: Props) {
  const { me, conversations, online, loading, error } = useChat()
  const [search, setSearch] = React.useState("")
  const shown = conversations.filter((c) => conversationName(c, me).toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <aside className={cn("flex min-h-0 flex-col border-r", className)}>
      <div className="space-y-2 border-b p-3">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold">Chats</h1>
          <NewChatDialog onOpened={onOpened} />
        </div>
        <div className="relative">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input aria-label="Search chats" placeholder="Search" className="rounded-full pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      {error && <p role="alert" className="m-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {shown.map((c) => {
          const name = conversationName(c, me)
          const other = c.members.find((m) => m.id !== me)
          return (
            <li key={c.id}>
              <Link to={`${basePath}/${c.id}`} aria-current={c.id === activeId ? "page" : undefined}
                className={cn("flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-muted/60 focus-visible:bg-muted", c.id === activeId && "bg-muted")}>
                <ChatAvatar name={name} path={conversationPhoto(c, me)} group={c.is_group} online={!c.is_group && !!other && online.has(other.id)} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-medium">{name}</span>
                    <span className={cn("shrink-0 text-[11px] text-muted-foreground", c.unread > 0 && "font-semibold text-emerald-600 dark:text-emerald-400")}>{listTime(c.last_message_at)}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="flex-1 truncate text-xs text-muted-foreground">{previewText(c.last_message)}</span>
                    {c.pinned_at && <Pin className="size-3 shrink-0 text-muted-foreground" aria-label="Pinned" />}
                    {c.disappear_seconds && <Timer className="size-3 shrink-0 text-muted-foreground" aria-label="Disappearing messages on" />}
                    {c.unread > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1 text-[11px] font-semibold text-white">
                        {c.unread > 99 ? "99+" : c.unread}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
        {!loading && !error && shown.length === 0 && (
          <li className="p-6 text-center text-sm text-muted-foreground">
            {search ? "No chats match." : "No chats yet. Start one with the button above."}
          </li>
        )}
      </ul>
    </aside>
  )
}