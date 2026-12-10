export type MessageKind = "text" | "image" | "voice" | "system"

export type ChatMessage = {
  id: string
  conversation_id: string
  sender_id: string
  kind: MessageKind
  body: string | null
  media_path: string | null
  duration_seconds: number | null
  reply_to: string | null
  created_at: string
  expires_at: string | null
  deleted_at: string | null
}

/** A message on screen; `status` exists only while it is on its way. */
export type UiMessage = ChatMessage & {
  status?: "sending" | "failed"
  /** Local preview of an image or voice note that is still uploading. */
  localUrl?: string
}

export type ChatPerson = { id: string; full_name: string; avatar_path: string | null }
export type ChatMember = ChatPerson & { last_read_at: string }
export type Contact = ChatPerson & { role: string; designation: string | null }

export type Conversation = {
  id: string
  is_group: boolean
  title: string | null
  disappear_seconds: number | null
  last_message_at: string
  members: ChatMember[]
  last_message: ChatMessage | null
  unread: number
}

export type Outgoing =
  | { kind: "text"; body: string }
  | { kind: "image"; file: Blob; body: string }
  | { kind: "voice"; file: Blob; duration: number }
