import * as React from "react"
import type { RealtimeChannel } from "@supabase/supabase-js"
import { listMessages, markRead, PAGE_SIZE, sendMessage } from "./api"
import { useChat } from "./chat-context"
import { isExpired, mergeMessages } from "./logic"
import { openPrivateChannel } from "./realtime"
import type { Outgoing, UiMessage } from "./types"

type Pending = { content: Outgoing; replyTo: string | null }

/** Everything one open conversation needs. Mount it with `key={conversationId}`. */
export function useThread(conversationId: string, myName: string) {
  const { me, watch } = useChat()
  const [messages, setMessages] = React.useState<UiMessage[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [hasMore, setHasMore] = React.useState(false)
  const [typing, setTyping] = React.useState<string | null>(null)
  const [now, setNow] = React.useState(() => Date.now())
  const outbox = React.useRef(new Map<string, Pending>())
  const typingChannel = React.useRef<RealtimeChannel | null>(null)
  const lastTyped = React.useRef(0)

  const seen = React.useCallback(() => {
    // The list updates itself through the live subscription.
    if (!document.hidden) void markRead(conversationId).catch(() => undefined)
  }, [conversationId])

  const sync = React.useCallback(
    async (first = false) => {
      try {
        const latest = await listMessages(conversationId)
        setMessages((current) => mergeMessages(current, latest))
        if (first) setHasMore(latest.length === PAGE_SIZE)
        setError(null)
        seen()
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load messages.")
      } finally {
        setLoading(false)
      }
    },
    [conversationId, seen]
  )

  React.useEffect(() => {
    void sync(true)
    const stop = watch(conversationId, (message) => {
      if (!message) return void sync()
      // Use the row that arrived instead of downloading the whole page again.
      setMessages((current) => mergeMessages(current, [message]))
      if (message.sender_id !== me) seen()
    })
    let hide = 0
    const close = openPrivateChannel(`chat-typing:${conversationId}`, me, (channel) => {
      typingChannel.current = channel
      channel
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          setTyping(String(payload.name))
          window.clearTimeout(hide)
          hide = window.setTimeout(() => setTyping(null), 3000)
        })
        .subscribe()
    })
    // Removes disappearing messages from the screen as their time runs out.
    const tick = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => {
      stop()
      close()
      typingChannel.current = null
      window.clearTimeout(hide)
      window.clearInterval(tick)
    }
  }, [conversationId, me, sync, watch, seen])

  const notifyTyping = React.useCallback(() => {
    if (Date.now() - lastTyped.current < 2000) return
    lastTyped.current = Date.now()
    void typingChannel.current?.send({ type: "broadcast", event: "typing", payload: { name: myName } })
  }, [myName])

  const deliver = React.useCallback(
    async (id: string) => {
      const pending = outbox.current.get(id)
      if (!pending) return
      const mark = (status: "sending" | "failed") =>
        setMessages((list) => list.map((m) => (m.id === id ? { ...m, status } : m)))
      mark("sending")
      try {
        const saved = await sendMessage(id, conversationId, me, pending.content, pending.replyTo)
        outbox.current.delete(id)
        setMessages((list) => mergeMessages(list, [saved]))
        setError(null)
      } catch (e) {
        mark("failed")
        setError(e instanceof Error ? e.message : "Could not send the message.")
      }
    },
    [conversationId, me]
  )

  const send = React.useCallback(
    (content: Outgoing, replyTo: string | null) => {
      const id = crypto.randomUUID()
      outbox.current.set(id, { content, replyTo })
      const file = content.kind === "image" || content.kind === "voice" ? content.file : null
      const draft: UiMessage = {
        id,
        conversation_id: conversationId,
        sender_id: me,
        kind: content.kind,
        body: content.kind === "voice" ? null : content.kind === "task" ? content.title : content.body,
        media_path: null,
        duration_seconds: content.kind === "voice" ? content.duration : null,
        reply_to: replyTo,
        created_at: new Date().toISOString(),
        expires_at: null,
        deleted_at: null,
        meta: null,
        status: "sending",
        localUrl: file ? URL.createObjectURL(file) : undefined,
      }
      setMessages((list) => mergeMessages(list, [draft]))
      void deliver(id)
    },
    [conversationId, me, deliver]
  )

  const loadOlder = React.useCallback(async () => {
    const oldest = messages[0]
    if (!oldest) return
    try {
      const older = await listMessages(conversationId, oldest.created_at)
      setMessages((list) => mergeMessages(list, older))
      setHasMore(older.length === PAGE_SIZE)
    } catch {
      setError("Could not load older messages.")
    }
  }, [conversationId, messages])

  const visible = React.useMemo(() => messages.filter((m) => !isExpired(m, now)), [messages, now])

  return { messages: visible, loading, error, hasMore, loadOlder, typing, notifyTyping, send, retry: deliver, sync }
}