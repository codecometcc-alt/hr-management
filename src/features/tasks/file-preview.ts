import { ApiError } from "@/features/employees/api"
import { TASK_BUCKET } from "@/features/tasks/api"
import { supabase } from "@/lib/supabase"

export type PreviewKind = "image" | "pdf" | "text" | "video" | "audio"

type Info = { kind: PreviewKind; mime: string }

/**
 * What can be shown in the browser, by file extension. The MIME type is fixed
 * here rather than taken from the stored file, so an uploaded .html can never
 * be rendered inside the app.
 */
const byExtension: Record<string, Info> = {
  png: { kind: "image", mime: "image/png" },
  jpg: { kind: "image", mime: "image/jpeg" },
  jpeg: { kind: "image", mime: "image/jpeg" },
  gif: { kind: "image", mime: "image/gif" },
  webp: { kind: "image", mime: "image/webp" },
  avif: { kind: "image", mime: "image/avif" },
  bmp: { kind: "image", mime: "image/bmp" },
  svg: { kind: "image", mime: "image/svg+xml" }, // shown through <img>, so scripts never run
  pdf: { kind: "pdf", mime: "application/pdf" },
  txt: { kind: "text", mime: "text/plain" },
  md: { kind: "text", mime: "text/plain" },
  csv: { kind: "text", mime: "text/plain" },
  json: { kind: "text", mime: "text/plain" },
  log: { kind: "text", mime: "text/plain" },
  mp4: { kind: "video", mime: "video/mp4" },
  webm: { kind: "video", mime: "video/webm" },
  mov: { kind: "video", mime: "video/quicktime" },
  mp3: { kind: "audio", mime: "audio/mpeg" },
  wav: { kind: "audio", mime: "audio/wav" },
  ogg: { kind: "audio", mime: "audio/ogg" },
  m4a: { kind: "audio", mime: "audio/mp4" },
}

/** Text files larger than this are cut off in the preview (download for the rest). */
export const TEXT_LIMIT = 200_000

/** Null when the browser cannot show this file (Word, Excel, zip, ...). */
export function previewInfo(name: string): Info | null {
  const dot = name.lastIndexOf(".")
  if (dot < 0) return null
  return byExtension[name.slice(dot + 1).toLowerCase()] ?? null
}

/** Reads the file with the signed-in user's permissions and tags it with a safe type. */
export async function loadPreviewBlob(path: string, mime: string) {
  const { data, error } = await supabase.storage.from(TASK_BUCKET).download(path)
  if (error || !data) throw new ApiError("Could not open the file.")
  return new Blob([data], { type: mime })
}