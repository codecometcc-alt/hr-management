// Deno entry point for the `admin-employees` Edge Function.
// Deploy:  supabase functions deploy admin-employees --no-verify-jwt
// The service-role key never leaves the server.
import type { Deps, EmployeeRow } from "./handler.ts"

const CORS = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  Vary: "Origin",
}

const BAN_FOREVER = "876000h" // ~100 years

function isDuplicateEmail(error: { code?: string; status?: number; message?: string }) {
  return (
    error.code === "email_exists" ||
    error.code === "23505" ||
    /already (been )?registered|duplicate/i.test(error.message ?? "")
  )
}

let cached: ((req: Request) => Promise<Response>) | null = null

// Everything is loaded on the first request, so a startup problem becomes a
// readable error response instead of a silent WORKER_ERROR.
async function load() {
  if (cached) return cached

  const { createClient } = await import("npm:@supabase/supabase-js@2")
  const { createHandler } = await import("./handler.ts")

  const url = Deno.env.get("SUPABASE_URL")
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  if (!url || !serviceKey) {
    throw new Error(
      `Missing config: SUPABASE_URL=${Boolean(url)}, SUPABASE_SERVICE_ROLE_KEY=${Boolean(serviceKey)}`
    )
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const deps: Deps = {
    async verifyToken(token) {
      const { data, error } = await admin.auth.getUser(token)
      return error || !data.user ? null : { id: data.user.id }
    },

    async findEmployeeByAuthId(authUserId) {
      const { data } = await admin
        .from("employees")
        .select("id, role, status")
        .eq("auth_user_id", authUserId)
        .maybeSingle()
      return data
    },

    async getEmployee(id) {
      const { data } = await admin
        .from("employees")
        .select("*")
        .eq("id", id)
        .maybeSingle()
      return data as EmployeeRow | null
    },

    async insertEmployee(row) {
      const { data, error } = await admin
        .from("employees")
        .insert(row)
        .select("*")
        .single()
      if (error)
        return {
          ok: false,
          reason: isDuplicateEmail(error) ? "duplicate_email" : "error",
          message: error.message,
        }
      return { ok: true, employee: data as EmployeeRow }
    },

    async updateEmployee(id, patch) {
      const { data, error } = await admin
        .from("employees")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single()
      if (error)
        return {
          ok: false,
          reason: isDuplicateEmail(error) ? "duplicate_email" : "error",
          message: error.message,
        }
      return { ok: true, employee: data as EmployeeRow }
    },

    async createAuthUser(email, password) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      })
      if (error || !data.user)
        return {
          ok: false,
          reason: error && isDuplicateEmail(error) ? "duplicate_email" : "error",
          message: error?.message,
        }
      return { ok: true, id: data.user.id }
    },

    async updateAuthUser(id, attrs) {
      const { error } = await admin.auth.admin.updateUserById(id, {
        ...(attrs.email !== undefined && { email: attrs.email, email_confirm: true }),
        ...(attrs.password !== undefined && { password: attrs.password }),
        ...(attrs.banned !== undefined && {
          ban_duration: attrs.banned ? BAN_FOREVER : "none",
        }),
      })
      if (error)
        return {
          ok: false,
          reason: isDuplicateEmail(error) ? "duplicate_email" : "error",
          message: error.message,
        }
      return { ok: true }
    },

    async deleteAuthUser(id) {
      await admin.auth.admin.deleteUser(id)
    },
  }

  cached = createHandler(deps, { allowedOrigin: CORS["Access-Control-Allow-Origin"] })
  return cached
}

Deno.serve(async (req) => {
  // Answer the browser's CORS check first, before anything can fail.
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: CORS })

  try {
    return await (await load())(req)
  } catch (error) {
    console.error("admin-employees failed:", error)
    return new Response(
      JSON.stringify({
        error: {
          code: "server_error",
          message: error instanceof Error ? error.message : String(error),
        },
      }),
      { status: 500, headers: { ...CORS, "Content-Type": "application/json" } }
    )
  }
})