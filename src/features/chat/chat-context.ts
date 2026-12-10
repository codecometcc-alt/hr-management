import * as React from "react"
import type { Contact, Conversation } from "./types"

export type ChatContextValue = {
  me: string
  conversations: Conversation[]
  contacts: Contact[]
  online: Set<string>
  unread: number
  loading: boolean
  error: string | null
  /** False while the live connection is down. */
  connected: boolean
  refresh: () => Promise<void>
  /** The open thread registers itself to hear about its own messages. */
  watch: (conversationId: string, onChange: () => void) => () => void
}

export const ChatContext = React.createContext<ChatContextValue | null>(null)

export function useChat() {
  const value = React.useContext(ChatContext)
  if (!value) throw new Error("useChat must be used within a ChatProvider")
  return value
}
