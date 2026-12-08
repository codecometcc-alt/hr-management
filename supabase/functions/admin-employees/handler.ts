/**
 * Admin-only employee API. Pure request handling: every side effect goes
 * through `Deps`, so access rules can be unit tested without Supabase.
 * `index.ts` wires the real service-role client.
 *
 * Request:  POST { action, ...payload }  with  Authorization: Bearer <user JWT>
 * Response: { data } on success, { error: { code, message, fields? } } otherwise.
 */
import {
  isUuid,
  parseAvatarPath,
  parsePassword,
  parseProfile,
  parseStatus,
  type EmployeeProfileInput,
  type EmployeeStatus,
  type FieldErrors,
} from "../_shared/employee-validation.ts"

export type Role = "admin" | "employee"

export type EmployeeRow = {
  id: string
  auth_user_id: string
  employee_code: string
  role: Role
  full_name: string
  email: string
  phone: string | null
  avatar_path: string | null
  department: string | null
  designation: string | null
  joining_date: string
  status: EmployeeStatus
  created_at: string
  updated_at: string
}

export type NewEmployee = EmployeeProfileInput & {
  auth_user_id: string
  role: Role
  status: EmployeeStatus
}

export type EmployeePatch = Partial<
  EmployeeProfileInput & { avatar_path: string | null; status: EmployeeStatus }
>

export type Caller = { id: string; role: Role; status: EmployeeStatus }

type Failure = { ok: false; reason: "duplicate_email" | "error"; message?: string }
type Saved = { ok: true; employee: EmployeeRow } | Failure

export interface Deps {
  /** Returns the authenticated user for a JWT, or null if it is invalid/expired. */
  verifyToken(token: string): Promise<{ id: string } | null>
  findEmployeeByAuthId(authUserId: string): Promise<Caller | null>
  getEmployee(id: string): Promise<EmployeeRow | null>
  insertEmployee(row: NewEmployee): Promise<Saved>
  updateEmployee(id: string, patch: EmployeePatch): Promise<Saved>
  createAuthUser(
    email: string,
    password: string
  ): Promise<{ ok: true; id: string } | Failure>
  updateAuthUser(
    id: string,
    attrs: { email?: string; password?: string; banned?: boolean }
  ): Promise<{ ok: true } | Failure>
  /** Used only to roll back a half-created employee. */
  deleteAuthUser(id: string): Promise<void>
}

export type HandlerOptions = { allowedOrigin?: string }

export function createHandler(deps: Deps, options: HandlerOptions = {}) {
  const cors = {
    "Access-Control-Allow-Origin": options.allowedOrigin ?? "*",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  }

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    })
  const ok = (data: unknown, status = 200) => json(status, { data })
  const fail = (
    status: number,
    code: string,
    message: string,
    fields?: FieldErrors
  ) => json(status, { error: { code, message, fields } })
  const invalid = (fields: FieldErrors) =>
    fail(422, "validation_failed", "Some fields need attention.", fields)

  return async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors })
    if (req.method !== "POST")
      return fail(405, "method_not_allowed", "Use POST.")

    // 1. Authenticate.
    const header = req.headers.get("Authorization") ?? ""
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : ""
    if (!token) return fail(401, "unauthenticated", "Sign in to continue.")
    const user = await deps.verifyToken(token)
    if (!user) return fail(401, "unauthenticated", "Your session has expired.")

    // 2. Authorize: active admin only. Everything below runs with elevated rights.
    const caller = await deps.findEmployeeByAuthId(user.id)
    if (!caller || caller.status !== "active" || caller.role !== "admin")
      return fail(403, "forbidden", "Only an active admin can do this.")

    let body: Record<string, unknown>
    try {
      const parsed = await req.json()
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
        throw new Error("not an object")
      body = parsed as Record<string, unknown>
    } catch {
      return fail(400, "bad_request", "Send a JSON object.")
    }

    switch (body.action) {
      case "create":
        return create(body)
      case "update":
        return update(body)
      case "set_status":
        return setStatus(body, caller)
      case "set_password":
        return setPassword(body)
      default:
        return fail(400, "unknown_action", "Unknown action.")
    }
  }

  // ---- actions -------------------------------------------------------------

  async function create(body: Record<string, unknown>) {
    const profile = parseProfile(body)
    const password = parsePassword(body.password)
    const errors: FieldErrors = {
      ...(profile.ok ? {} : profile.errors),
      ...(password.ok ? {} : password.errors),
    }
    if (!profile.ok || !password.ok) return invalid(errors)

    const account = await deps.createAuthUser(profile.value.email, password.value)
    if (!account.ok) {
      if (account.reason === "duplicate_email")
        return fail(409, "duplicate_email", "That email is already in use.", {
          email: "That email is already in use.",
        })
      return fail(500, "create_failed", account.message ?? "Could not create the account.")
    }

    // The role is fixed server-side: this endpoint only ever creates employees.
    const saved = await deps.insertEmployee({
      ...profile.value,
      auth_user_id: account.id,
      role: "employee",
      status: "active",
    })
    if (!saved.ok) {
      await deps.deleteAuthUser(account.id) // do not leave an orphaned login
      if (saved.reason === "duplicate_email")
        return fail(409, "duplicate_email", "That email is already in use.", {
          email: "That email is already in use.",
        })
      return fail(500, "create_failed", saved.message ?? "Could not save the employee.")
    }
    return ok(saved.employee, 201)
  }

  async function update(body: Record<string, unknown>) {
    if (!isUuid(body.id)) return fail(400, "bad_request", "Missing employee id.")
    const profile = parseProfile(body)
    if (!profile.ok) return invalid(profile.errors)

    const target = await deps.getEmployee(body.id)
    if (!target) return fail(404, "not_found", "Employee not found.")

    const patch: EmployeePatch = { ...profile.value }
    if (body.avatar_path !== undefined) {
      const avatar = parseAvatarPath(body.avatar_path, target.id)
      if (!avatar.ok) return invalid(avatar.errors)
      patch.avatar_path = avatar.value
    }

    const emailChanged = profile.value.email !== target.email.toLowerCase()
    if (emailChanged) {
      const res = await deps.updateAuthUser(target.auth_user_id, {
        email: profile.value.email,
      })
      if (!res.ok) {
        if (res.reason === "duplicate_email")
          return fail(409, "duplicate_email", "That email is already in use.", {
            email: "That email is already in use.",
          })
        return fail(500, "update_failed", res.message ?? "Could not update the login email.")
      }
    }

    const saved = await deps.updateEmployee(target.id, patch)
    if (!saved.ok) {
      if (emailChanged)
        await deps.updateAuthUser(target.auth_user_id, { email: target.email })
      if (saved.reason === "duplicate_email")
        return fail(409, "duplicate_email", "That email is already in use.", {
          email: "That email is already in use.",
        })
      return fail(500, "update_failed", saved.message ?? "Could not save changes.")
    }
    return ok(saved.employee)
  }

  async function setStatus(body: Record<string, unknown>, caller: Caller) {
    if (!isUuid(body.id)) return fail(400, "bad_request", "Missing employee id.")
    const status = parseStatus(body.status)
    if (!status.ok) return invalid(status.errors)

    const target = await deps.getEmployee(body.id)
    if (!target) return fail(404, "not_found", "Employee not found.")
    if (target.id === caller.id || target.role === "admin")
      return fail(
        409,
        "protected_account",
        "The admin account cannot be deactivated."
      )
    if (target.status === status.value) return ok(target)

    // Ban/unban the login first so a deactivated person cannot sign in, then
    // record the status (RLS also hides an inactive employee's data).
    const banned = status.value === "inactive"
    const auth = await deps.updateAuthUser(target.auth_user_id, { banned })
    if (!auth.ok)
      return fail(500, "update_failed", auth.message ?? "Could not update the login.")

    const saved = await deps.updateEmployee(target.id, { status: status.value })
    if (!saved.ok) {
      await deps.updateAuthUser(target.auth_user_id, { banned: !banned })
      return fail(500, "update_failed", saved.message ?? "Could not save the status.")
    }
    return ok(saved.employee)
  }

  async function setPassword(body: Record<string, unknown>) {
    if (!isUuid(body.id)) return fail(400, "bad_request", "Missing employee id.")
    const password = parsePassword(body.password)
    if (!password.ok) return invalid(password.errors)

    const target = await deps.getEmployee(body.id)
    if (!target) return fail(404, "not_found", "Employee not found.")

    const res = await deps.updateAuthUser(target.auth_user_id, {
      password: password.value,
    })
    if (!res.ok)
      return fail(500, "update_failed", res.message ?? "Could not set the password.")
    return ok({ id: target.id })
  }
}