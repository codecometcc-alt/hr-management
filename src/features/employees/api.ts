import { FunctionsHttpError } from "@supabase/supabase-js"
import type {
  EmployeeProfileInput,
  EmployeeStatus,
} from "@shared/employee-validation.ts"
import { supabase } from "@/lib/supabase"
import type { Employee } from "@/features/employees/types"

export const AVATAR_BUCKET = "avatars"
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"]

export class ApiError extends Error {
  fields: Record<string, string>
  code?: string
  constructor(message: string, fields: Record<string, string> = {}, code?: string) {
    super(message)
    this.name = "ApiError"
    this.fields = fields
    this.code = code
  }
}

// ---- reads: straight from the table, restricted by row-level security -------

export async function listEmployees(): Promise<Employee[]> {
  const { data, error } = await supabase
    .from("employees")
    .select("*")
    .order("full_name", { ascending: true })
  if (error) throw new ApiError("Could not load employees.")
  return data as Employee[]
}

export async function getEmployee(id: string): Promise<Employee | null> {
  const { data, error } = await supabase
    .from("employees")
    .select("*")
    .eq("id", id)
    .maybeSingle()
  if (error) throw new ApiError("Could not load the employee.")
  return data as Employee | null
}

// ---- writes: only through the admin-only Edge Function ----------------------

async function callAdmin<T>(
  action: string,
  payload: Record<string, unknown>
): Promise<T> {
  const { data, error } = await supabase.functions.invoke("admin-employees", {
    body: { action, ...payload },
  })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null)
      throw new ApiError(
        body?.error?.message ?? "The request failed.",
        body?.error?.fields ?? {},
        body?.error?.code
      )
    }
    throw new ApiError("Could not reach the server. Please try again.")
  }
  return (data as { data: T }).data
}

export function createEmployee(
  input: EmployeeProfileInput & { password: string }
) {
  return callAdmin<Employee>("create", input)
}

export function updateEmployee(
  id: string,
  input: EmployeeProfileInput & { avatar_path?: string | null }
) {
  return callAdmin<Employee>("update", { id, ...input })
}

export function setEmployeeStatus(id: string, status: EmployeeStatus) {
  return callAdmin<Employee>("set_status", { id, status })
}

export function setEmployeePassword(id: string, password: string) {
  return callAdmin<{ id: string }>("set_password", { id, password })
}

// ---- profile pictures -------------------------------------------------------

export function validateAvatarFile(file: File): string | null {
  if (!AVATAR_TYPES.includes(file.type)) return "Use a JPG, PNG or WebP image."
  if (file.size > AVATAR_MAX_BYTES) return "The image must be 2 MB or smaller."
  return null
}

export async function uploadAvatar(employeeId: string, file: File) {
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[
    file.type as "image/jpeg"
  ]
  const path = `${employeeId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "3600" })
  if (error) throw new ApiError("The picture could not be uploaded.")
  return path
}

/** Best effort: an orphaned old file is harmless. */
export async function removeAvatar(path: string) {
  await supabase.storage.from(AVATAR_BUCKET).remove([path])
}

const urlCache = new Map<string, { url: string; expiresAt: number }>()
const URL_TTL_SECONDS = 3600

export async function getAvatarUrl(path: string): Promise<string | null> {
  const cached = urlCache.get(path)
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.url
  const { data, error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .createSignedUrl(path, URL_TTL_SECONDS)
  if (error || !data) return null
  urlCache.set(path, {
    url: data.signedUrl,
    expiresAt: Date.now() + URL_TTL_SECONDS * 1000,
  })
  return data.signedUrl
}