import { AVATAR_BUCKET } from "@/features/employees/api"
import { supabase } from "@/lib/supabase"
import { shrinkImage } from "./image"
import { extensionOf } from "./logic"
import type { ChatMessage, Contact, Conversation, Outgoing } from "./types"

export const CHAT_BUCKET = "chat-media"
export const PAGE_SIZE = 40

function unwrap<T>(result: { data: unknown; error: { code?: string; message: string } | null }, fallback: string) {
  if (result.error)
    // P0001 is a rule from the database and is written for people.
    throw new Error(result.error.code === "P0001" ? result.error.message : fallback)
  return result.data as T
}

export const listConversations = async () =>
  unwrap<Conversation[]>(await supabase.rpc("chat_list"), "Could not load your chats.")

export const listContacts = async () =>
  unwrap<Contact[]>(await supabase.rpc("chat_contacts"), "Could not load contacts.")

export const openDirect = async (employeeId: string) =>
  unwrap<string>(await supabase.rpc("chat_open_direct", { p_other: employeeId }), "Could not open the chat.")

export const createGroup = async (title: string, members: string[]) =>
  unwrap<string>(await supabase.rpc("chat_create_group", { p_title: title, p_members: members }), "Could not create the group.")

/** Newest page first from the server, returned oldest first for the screen. */
export async function listMessages(conversationId: string, before?: string) {
  let query = supabase.from("chat_messages").select("*").eq("conversation_id", conversationId)
    .order("created_at", { ascending: false }).limit(PAGE_SIZE)
  if (before) query = query.lt("created_at", before)
  return unwrap<ChatMessage[]>(await query, "Could not load messages.").reverse()
}

export async function sendMessage(
  id: string, conversationId: string, me: string, content: Outgoing, replyTo: string | null
) {
  if (content.kind === "task")
    return unwrap<ChatMessage>(
      await supabase.rpc("chat_share_task", { p_id: id, p_conversation: conversationId, p_task: content.taskId }),
      "Could not share the task."
    )
  let path: string | null = null
  if (content.kind !== "text") {
    const type = content.file.type.split(";")[0]
    path = `${conversationId}/${me}/${id}.${extensionOf(type)}`
    const { error } = await supabase.storage.from(CHAT_BUCKET).upload(path, content.file, { contentType: type })
    // "Already exists" means an earlier attempt uploaded it; carry on.
    if (error && !/exists|duplicate/i.test(error.message)) throw new Error("The file could not be uploaded.")
  }
  return unwrap<ChatMessage>(
    await supabase.rpc("chat_send", {
      p_id: id,
      p_conversation: conversationId,
      p_kind: content.kind,
      p_body: content.kind === "voice" ? null : content.body,
      p_media_path: path,
      p_duration: content.kind === "voice" ? content.duration : null,
      p_reply_to: replyTo,
    }),
    "Could not send the message."
  )
}

export const deleteMessage = async (id: string) =>
  unwrap<void>(await supabase.rpc("chat_delete_message", { p_id: id }), "Could not delete the message.")

export const markRead = async (conversationId: string) =>
  unwrap<void>(await supabase.rpc("chat_mark_read", { p_conversation: conversationId }), "Could not mark as read.")

export const setDisappearing = async (conversationId: string, seconds: number | null) =>
  unwrap<void>(
    await supabase.rpc("chat_set_disappearing", { p_conversation: conversationId, p_seconds: seconds }),
    "Could not change disappearing messages."
  )

/** Removes expired messages and their files. Safe to call often. */
export async function purgeExpired() {
  const { data } = await supabase.rpc("chat_purge")
  const paths = (data ?? []) as string[]
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(CHAT_BUCKET).remove(paths)
  if (!error) await supabase.rpc("chat_trash_done", { p_paths: paths })
}

export const addMembers = async (conversationId: string, members: string[]) =>
  unwrap<void>(await supabase.rpc("chat_add_members", { p_conversation: conversationId, p_members: members }), "Could not add people.")

export const removeMember = async (conversationId: string, member: string) =>
  unwrap<void>(await supabase.rpc("chat_remove_member", { p_conversation: conversationId, p_member: member }), "Could not remove this person.")

export const leaveGroup = async (conversationId: string) =>
  unwrap<void>(await supabase.rpc("chat_leave_group", { p_conversation: conversationId }), "Could not leave the group.")

export const renameGroup = async (conversationId: string, title: string) =>
  unwrap<void>(await supabase.rpc("chat_update_group", { p_conversation: conversationId, p_title: title }), "Could not rename the group.")

export const setPinned = async (conversationId: string, pinned: boolean) =>
  unwrap<void>(await supabase.rpc("chat_set_pinned", { p_conversation: conversationId, p_pinned: pinned }), "Could not change the pin.")

export async function setGroupPhoto(conversationId: string, file: File) {
  const photo = await shrinkImage(file, 512)
  const path = `${conversationId}/group/${crypto.randomUUID()}.${extensionOf(photo.type)}`
  const { error } = await supabase.storage.from(CHAT_BUCKET).upload(path, photo, { contentType: photo.type })
  if (error) throw new Error("The picture could not be uploaded.")
  unwrap<void>(
    await supabase.rpc("chat_update_group", { p_conversation: conversationId, p_avatar_path: path }),
    "Could not set the group photo."
  )
  void purgeExpired().catch(() => undefined) // removes the previous photo
}

const urls = new Map<string, { url: Promise<string | null>; until: number }>()

function signedUrl(bucket: string, path: string) {
  const key = `${bucket}/${path}`
  const hit = urls.get(key)
  if (hit && hit.until > Date.now()) return hit.url
  const url = supabase.storage.from(bucket).createSignedUrl(path, 3600)
    .then(({ data }) => {
      if (!data) urls.delete(key)
      return data?.signedUrl ?? null
    })
  urls.set(key, { url, until: Date.now() + 55 * 60_000 })
  return url
}

export const mediaUrl = (path: string) => signedUrl(CHAT_BUCKET, path)
export const avatarUrl = (path: string) => signedUrl(AVATAR_BUCKET, path)