import { MessageCircle } from "lucide-react"
import { useNavigate, useParams } from "react-router"
import { getRolePath, type Role } from "@/config/navigation"
import { useChat } from "@/features/chat/chat-context"
import { ConversationList } from "@/features/chat/conversation-list"
import { Thread } from "@/features/chat/thread"
import { cn } from "@/lib/utils"

/** Two panes on large screens; list or conversation on a phone. */
export function ChatPage({ role }: { role: Role }) {
  const { conversationId } = useParams()
  const { conversations, loading } = useChat()
  const navigate = useNavigate()
  const basePath = getRolePath(role, "chat")
  const active = conversations.find((c) => c.id === conversationId)

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100svh-3.5rem)] overflow-hidden bg-background sm:-mx-6 md:mx-0 md:my-0 md:h-[calc(100svh-6.5rem)] md:rounded-xl md:border md:shadow-sm">
      <ConversationList
        basePath={basePath}
        activeId={conversationId}
        onOpened={(id) => void navigate(`${basePath}/${id}`)}
        className={cn("w-full md:w-80 md:shrink-0", conversationId && "hidden md:flex")}
      />
      {active ? (
        <Thread key={active.id} conversation={active} backTo={basePath} />
      ) : (
        <div className={cn("flex-1 flex-col items-center justify-center gap-2 bg-muted/30 p-6 text-center", conversationId ? "flex" : "hidden md:flex")}>
          <MessageCircle className="size-10 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {!conversationId ? "Select a chat to start messaging." : loading ? "Opening chat…" : "This chat was not found."}
          </p>
        </div>
      )}
    </div>
  )
}
