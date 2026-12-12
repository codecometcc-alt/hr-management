import * as React from "react"
import { ArrowLeft, Pin, PinOff, Timer, TimerOff } from "lucide-react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAuth } from "@/features/auth/auth-context"
import { cn } from "@/lib/utils"
import { deleteMessage, setDisappearing, setPinned } from "./api"
import { ChatAvatar } from "./chat-avatar"
import { useChat } from "./chat-context"
import { Composer } from "./composer"
import { GroupInfoDialog } from "./group-info-dialog"
import { conversationName, conversationPhoto, dayLabel, disappearOptions, isRead } from "./logic"
import { MessageBubble } from "./message-bubble"
import { ShareTaskDialog } from "./share-task-dialog"
import type { Conversation, UiMessage } from "./types"
import { useThread } from "./use-thread"

export function Thread({ conversation, backTo }: { conversation: Conversation; backTo: string }) {
  const { me, online, refresh, connected } = useChat()
  const { role } = useAuth()
  const myName = conversation.members.find((m) => m.id === me)?.full_name ?? "Someone"
  const thread = useThread(conversation.id, myName)
  const [replyId, setReplyId] = React.useState<string | null>(null)
  const [dropped, setDropped] = React.useState<File | null>(null)
  const [problem, setProblem] = React.useState<string | null>(null)
  const [infoOpen, setInfoOpen] = React.useState(false)
  const [sharing, setSharing] = React.useState(false)
  const scroller = React.useRef<HTMLDivElement>(null)
  const stick = React.useRef(true)

  const name = conversationName(conversation, me)
  const other = conversation.members.find((m) => m.id !== me)
  const isOnline = !conversation.is_group && !!other && online.has(other.id)
  const nameOf = (id: string) => (id === me ? "You" : (conversation.members.find((m) => m.id === id)?.full_name ?? "Former member"))
  const byId = new Map(thread.messages.map((m) => [m.id, m]))
  const quote = (id: string | null) => {
    const message = id ? byId.get(id) : undefined
    return message ? { name: nameOf(message.sender_id), message } : null
  }

  const last = thread.messages.at(-1)
  // Follow new messages, unless the person scrolled up to read older ones.
  React.useLayoutEffect(() => {
    const el = scroller.current
    if (el && (stick.current || last?.sender_id === me)) el.scrollTop = el.scrollHeight
  }, [last?.id, last?.sender_id, me])

  const status = !connected ? "Reconnecting…"
    : thread.typing ? (conversation.is_group ? `${thread.typing} is typing…` : "typing…")
    : conversation.is_group ? conversation.members.map((m) => (m.id === me ? "You" : m.full_name)).join(", ")
    : isOnline ? "online" : "offline"

  const timer = conversation.disappear_seconds
  const { sync } = thread
  // Stable functions, so memoised messages are not redrawn needlessly.
  const run = React.useCallback(
    (action: Promise<unknown>) =>
      void action
        .then(() => Promise.all([sync(), refresh()]))
        .then(() => setProblem(null))
        .catch((e: unknown) => setProblem(e instanceof Error ? e.message : "Something went wrong.")),
    [sync, refresh]
  )
  const remove = React.useCallback((id: string) => run(deleteMessage(id)), [run])
  const { retry } = thread
  const resend = React.useCallback((id: string) => void retry(id), [retry])

  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      aria-label={`Chat with ${name}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        setDropped(e.dataTransfer.files[0] ?? null)
      }}
    >
      <header className="flex items-center gap-3 border-b px-3 py-2">
        <Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Back to chats" render={<Link to={backTo} />} nativeButton={false}>
          <ArrowLeft />
        </Button>
        <button
          type="button"
          disabled={!conversation.is_group}
          onClick={() => setInfoOpen(true)}
          aria-label={conversation.is_group ? "Group info" : undefined}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none enabled:cursor-pointer focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ChatAvatar name={name} path={conversationPhoto(conversation, me)} group={conversation.is_group} online={isOnline} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className={cn("block truncate text-xs text-muted-foreground", thread.typing && "text-emerald-600 dark:text-emerald-400")} aria-live="polite">{status}</span>
          </span>
        </button>
        <Button variant="ghost" size="icon-sm" aria-label={conversation.pinned_at ? "Unpin chat" : "Pin chat"} aria-pressed={!!conversation.pinned_at}
          onClick={() => run(setPinned(conversation.id, !conversation.pinned_at))}>
          {conversation.pinned_at ? <PinOff /> : <Pin />}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label="Disappearing messages" />}>
            {timer ? <Timer /> : <TimerOff />}
            <span className="hidden sm:inline">{disappearOptions.find((o) => o.value === String(timer ?? "off"))?.label}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-52">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Disappearing messages</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={String(timer ?? "off")}
                onValueChange={(value) => run(setDisappearing(conversation.id, value === "off" ? null : Number(value)))}
              >
                {disappearOptions.map((o) => <DropdownMenuRadioItem key={o.value} value={o.value}>{o.label}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div
        ref={scroller}
        className="min-h-0 flex-1 space-y-1 overflow-y-auto bg-muted/40 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[18px_18px] px-3 py-3 sm:px-6"
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
        // Photos change the height when they arrive.
        onLoadCapture={() => {
          if (stick.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
        }}
      >
        {thread.hasMore && (
          <div className="text-center">
            <Button variant="outline" size="sm" onClick={() => void thread.loadOlder()}>Load older messages</Button>
          </div>
        )}
        {thread.loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading messages…</p>
        ) : thread.messages.length === 0 ? (
          <p className="mx-auto mt-8 w-fit rounded-lg bg-background px-4 py-2 text-center text-sm text-muted-foreground shadow-xs">
            No messages yet. Say hello.
          </p>
        ) : (
          thread.messages.map((m: UiMessage, i) => {
            const previous = thread.messages[i - 1]
            const newDay = !previous || dayLabel(previous.created_at) !== dayLabel(m.created_at)
            const firstOfRun = newDay || previous.sender_id !== m.sender_id || previous.kind === "system"
            return (
              <React.Fragment key={m.id}>
                {newDay && (
                  <p className="mx-auto my-3 w-fit rounded-md bg-background px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">{dayLabel(m.created_at)}</p>
                )}
                {m.kind === "system" ? (
                  <p className="mx-auto w-fit rounded-md bg-amber-100 px-3 py-1 text-center text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    {nameOf(m.sender_id)} {m.body}
                  </p>
                ) : (
                  <div className={cn(firstOfRun && "pt-1.5")}>
                    <MessageBubble
                      message={m}
                      mine={m.sender_id === me}
                      read={isRead(m, conversation, me)}
                      senderName={conversation.is_group && m.sender_id !== me && firstOfRun ? nameOf(m.sender_id) : undefined}
                      quoted={quote(m.reply_to)?.message}
                      quotedName={quote(m.reply_to)?.name}
                      taskHref={m.meta && role && (role === "admin" || m.meta.assignee_id === me) ? `/${role}/tasks/${m.meta.task_id}` : undefined}
                      onReply={setReplyId}
                      onDelete={remove}
                      onRetry={resend}
                    />
                  </div>
                )}
              </React.Fragment>
            )
          })
        )}
      </div>

      {(problem ?? thread.error) && (
        <p role="alert" className="border-t bg-destructive/10 px-3 py-1.5 text-xs text-destructive">{problem ?? thread.error}</p>
      )}

      <Composer
        replyTo={quote(replyId)}
        onCancelReply={() => setReplyId(null)}
        onTyping={thread.notifyTyping}
        onShareTask={() => setSharing(true)}
        onSend={(content) => {
          thread.send(content, replyId)
          setReplyId(null)
        }}
        dropped={dropped}
        onDropHandled={() => setDropped(null)}
      />

      {sharing && (
        <ShareTaskDialog
          onClose={() => setSharing(false)}
          onShare={(task) => {
            thread.send({ kind: "task", taskId: task.id, title: task.title }, null)
            setSharing(false)
          }}
        />
      )}
      {infoOpen && conversation.is_group && (
        <GroupInfoDialog conversation={conversation} onClose={() => setInfoOpen(false)} leftTo={backTo} />
      )}
    </section>
  )
}