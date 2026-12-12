import type { DisplayStatus, TaskPriority } from "@/features/tasks/types"

export type MessageKind = "text" | "image" | "voice" | "task" | "system"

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
  /** Details of a shared task, as they were when it was shared. */
  meta: TaskCard | null
}

export type TaskCard = {
  task_id: string
  assignee_id: string
  assignee_name?: string | null
  priority: TaskPriority
  status: DisplayStatus
  due_at: string
  progress: number
  is_personal: boolean
}

/** A message on screen; `status` exists only while it is on its way. */
export type UiMessage = ChatMessage & {
  status?: "sending" | "failed"
  /** Local preview of an image or voice note that is still uploading. */
  localUrl?: string
}

export type ChatPerson = { id: string; full_name: string; avatar_path: string | null }
export type ChatMember = ChatPerson & { last_read_at: string; is_admin: boolean }
export type Contact = ChatPerson & { role: string; designation: string | null }

export type Conversation = {
  id: string
  is_group: boolean
  title: string | null
  /** Group photo; direct chats show the other person's picture. */
  avatar_path: string | null
  pinned_at: string | null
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
  | { kind: "task"; taskId: string; title: string }