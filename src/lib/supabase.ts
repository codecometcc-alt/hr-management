import { createClient } from "@supabase/supabase-js"
import { observedFetch } from "@/lib/api-events"

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** False until `.env` is filled in; the app then shows a setup notice instead of crashing. */
export const isSupabaseConfigured = Boolean(url && anonKey)

// Only the public anon key is ever used in the browser. What a signed-in user
// can read is enforced by row-level security in the database, not by this client.
export const supabase = createClient(
  url ?? "http://127.0.0.1:54321",
  anonKey ?? "missing-anon-key",
  {
    auth: { persistSession: true, autoRefreshToken: true },
    global: { fetch: observedFetch },
  }
)