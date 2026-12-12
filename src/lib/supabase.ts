import { createClient } from "@supabase/supabase-js"
<<<<<<< HEAD
import { observedFetch } from "@/lib/api-events"
=======
import { clearQueries, invalidateQueries } from "@/lib/query-cache"
>>>>>>> 2f5ac9d (dashboard metrics and diagrams added)

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** False until `.env` is filled in; the app then shows a setup notice instead of crashing. */
export const isSupabaseConfigured = Boolean(url && anonKey)

/** Database functions that only read. Every other function call counts as a save. */
const READ_ONLY_RPC = ["attendance_my_state", "leave_summary", "leave_balances", "points_run_checks"]

/** Watches every request and marks cached data as out of date after a successful save. */
const trackingFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init)
  const method = (init?.method ?? "GET").toUpperCase()
  if (response.ok && method !== "GET" && method !== "HEAD") {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname
    const rpc = path.match(/\/rest\/v1\/rpc\/([^/]+)/)?.[1]
    const saved = rpc ? !READ_ONLY_RPC.includes(rpc) : /\/(rest|functions)\/v1\//.test(path)
    if (saved) invalidateQueries()
  }
  return response
}

// Only the public anon key is ever used in the browser. What a signed-in user
// can read is enforced by row-level security in the database, not by this client.
export const supabase = createClient(
  url ?? "http://127.0.0.1:54321",
  anonKey ?? "missing-anon-key",
<<<<<<< HEAD
  {
    auth: { persistSession: true, autoRefreshToken: true },
    global: { fetch: observedFetch },
  }
)
=======
  { auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: trackingFetch } }
)

supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") clearQueries()
})
>>>>>>> 2f5ac9d (dashboard metrics and diagrams added)
