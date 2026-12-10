/**
 * Watches the writes the app sends to Supabase, so features can react to them
 * without every screen having to report what it did.
 */
export type ApiEvent = {
  /** RPC name, `fn:<action>`, `auth:sign-in`, `auth:sign-out` or `upload:<bucket>`. */
  operation: string
  ok: boolean
  args: Record<string, unknown>
  /** A server message that is safe to show. */
  message?: string
}

type Listener = (event: ApiEvent) => void
const listeners = new Set<Listener>()

export function onApiEvent(listener: Listener) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

const emit = (event: ApiEvent) => listeners.forEach((l) => l(event))

function parseArgs(body: unknown): Record<string, unknown> {
  if (typeof body !== "string") return {}
  try {
    const args = JSON.parse(body) as Record<string, unknown>
    delete args.password // never hand secrets to listeners
    return args
  } catch {
    return {}
  }
}

export function operationOf(url: URL, method: string, args: Record<string, unknown>) {
  const path = url.pathname
  if (method === "GET" || method === "HEAD") return null
  if (path.includes("/rest/v1/rpc/")) return path.split("/rpc/")[1]
  if (path.endsWith("/functions/v1/admin-employees")) return `fn:${String(args.action)}`
  if (path.endsWith("/auth/v1/token"))
    return url.searchParams.get("grant_type") === "password" ? "auth:sign-in" : null
  if (path.endsWith("/auth/v1/logout")) return "auth:sign-out"
  const upload = method === "POST" && path.match(/\/storage\/v1\/object\/([^/]+)\//)
  if (upload && !["sign", "list", "info", "move", "copy"].includes(upload[1])) return `upload:${upload[1]}`
  return null
}

async function safeMessage(response: Response) {
  const body = await response.clone().json().catch(() => null)
  if (body?.code === "P0001") return String(body.message) // business rule from the database
  if (typeof body?.error?.message === "string") return body.error.message as string // Edge Function
  return undefined
}

export const observedFetch: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase()
  const args = parseArgs(init?.body)
  const operation = operationOf(url, method, args)
  if (!operation) return fetch(input, init)

  try {
    const response = await fetch(input, init)
    emit({ operation, args, ok: response.ok, message: response.ok ? undefined : await safeMessage(response) })
    return response
  } catch (error) {
    emit({ operation, args, ok: false, message: "Could not reach the server. Check your connection." })
    throw error
  }
}