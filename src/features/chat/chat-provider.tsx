import * as React from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import type { Role } from "@/config/navigation"
import { useAuth } from "@/features/auth/auth-context"
import { playSound } from "@/features/notifications/sounds"
import { supabase } from "@/lib/supabase"
import { listContacts, listConversations, purgeExpired } from "./api"
import { ChatContext } from "./chat-context"
import { conversationName, previewText } from "./logic"
import { openPrivateChannel } from "./realtime"
import type { ChatMessage, Contact, Conversation } from "./types"

type Props = { role: Role; children: React.ReactNode }

export function ChatProvider({ role, children }: Props) {
  const { employee } = useAuth()
  const me = employee?.id ?? ""
  const navigate = useNavigate()

  const [conversations, setConversations] = React.useState<Conversation[]>([])
  const [contacts, setContacts] = React.useState<Contact[]>([])
  const [online, setOnline] = React.useState<Set<string>>(new Set())
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [connected, setConnected] = React.useState(true)

  const listRef = React.useRef<Conversation[]>([])
  const watchers = React.useRef(new Map<string, (message?: ChatMessage) => void>())

  const running = React.useRef<Promise<void> | null>(null)
  const again = React.useRef(false)
  const snapshot = React.useRef("")

  const load = React.useCallback(async () => {
    try {
      const list = await listConversations()
      // Skip the re-render when nothing changed.
      const next = JSON.stringify(list)
      if (next !== snapshot.current) {
        snapshot.current = next
        listRef.current = list
        setConversations(list)
      }
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your chats.")
    } finally {
      setLoading(false)
    }
  }, [])

  /** Many callers at once share one request, plus one more if something changed meanwhile. */
  const refresh = React.useCallback(() => {
    if (running.current) {
      again.current = true
      return running.current
    }
    running.current = (async () => {
      do {
        again.current = false
        await load()
      } while (again.current)
    })().finally(() => {
      running.current = null
    })
    return running.current
  }, [load])

  const watch = React.useCallback((id: string, onChange: (message?: ChatMessage) => void) => {
    watchers.current.set(id, onChange)
    return () => void watchers.current.delete(id)
  }, [])

  React.useEffect(() => {
    if (!me) return
    let timer = 0
    const refreshSoon = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void refresh(), 200)
    }
    const catchUp = () => {
      void refresh()
      watchers.current.forEach((onChange) => onChange())
    }

    async function announce(message: ChatMessage) {
      if (message.sender_id === me || message.kind === "system") return
      playSound("chat")
      const open = watchers.current.has(message.conversation_id)
      if (open && !document.hidden) return
      await refresh()
      const chat = listRef.current.find((c) => c.id === message.conversation_id)
      if (!chat) return
      const sender = chat.members.find((m) => m.id === message.sender_id)?.full_name ?? "Someone"
      const title = chat.is_group ? `${sender} in ${conversationName(chat, me)}` : sender
      const go = () => void navigate(`/${role}/chat/${chat.id}`)
      toast(title, { id: `chat:${chat.id}`, description: previewText(message), action: { label: "Open", onClick: go } })
      if (document.hidden && "Notification" in window && Notification.permission === "granted") {
        try {
          const note = new Notification(title, { body: previewText(message), tag: `chat:${chat.id}` })
          note.onclick = () => {
            window.focus()
            go()
          }
        } catch {
          // Some mobile browsers only allow this from a service worker.
        }
      }
    }

    // One subscription for everything; row-level security limits it to my chats.
    const channel = supabase
      .channel(`chat-db:${me}:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, (change) => {
        const message = change.new as ChatMessage
        if (message.conversation_id) watchers.current.get(message.conversation_id)?.(message)
        if (change.eventType === "INSERT") void announce(message)
        refreshSoon()
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_members" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_conversations" }, refreshSoon)
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED")
        if (status === "SUBSCRIBED") catchUp() // fetch anything missed while offline
      })

    const closePresence = openPrivateChannel("chat-presence", me, (presence) => {
      presence
        .on("presence", { event: "sync" }, () => {
          const ids = Object.keys(presence.presenceState())
          setOnline((old) => (old.size === ids.length && ids.every((id) => old.has(id)) ? old : new Set(ids)))
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void presence.track({ at: Date.now() })
        })
    })

    void refresh()
    void listContacts().then(setContacts).catch(() => undefined)
    void purgeExpired().catch(() => undefined)
    const purge = window.setInterval(() => void purgeExpired().then(refresh).catch(() => undefined), 5 * 60_000)
    const onVisible = () => !document.hidden && catchUp()
    document.addEventListener("visibilitychange", onVisible)

    return () => {
      window.clearTimeout(timer)
      window.clearInterval(purge)
      document.removeEventListener("visibilitychange", onVisible)
      void supabase.removeChannel(channel)
      closePresence()
    }
  }, [me, role, refresh, navigate])

  const value = React.useMemo(
    () => ({
      me, conversations, contacts, online, loading, error, connected, refresh, watch,
      unread: conversations.reduce((sum, c) => sum + c.unread, 0),
    }),
    [me, conversations, contacts, online, loading, error, connected, refresh, watch]
  )

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}