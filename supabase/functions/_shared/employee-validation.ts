/**
 * Employee validation rules, shared by the browser form and the
 * `admin-employees` Edge Function. Keep this file dependency-free and use
 * explicit `.ts` import specifiers so both Vite and Deno can load it.
 * The server always re-validates; the browser uses it only for fast feedback.
 */

export const EMPLOYEE_STATUSES = ["active", "inactive"] as const
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number]

export const PASSWORD_MIN_LENGTH = 8
/** bcrypt (used by Supabase Auth) ignores everything past 72 bytes. */
export const PASSWORD_MAX_LENGTH = 72

export type FieldErrors = Record<string, string>
export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: FieldErrors }

export type EmployeeProfileInput = {
  full_name: string
  email: string
  phone: string | null
  department: string
  designation: string
  joining_date: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_RE = /^\+?[0-9\s\-()]{7,20}$/
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const AVATAR_FILE_RE = /^[A-Za-z0-9._-]{1,120}$/

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value)
}

export function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return false
  if (date.toISOString().slice(0, 10) !== value) return false
  const year = date.getUTCFullYear()
  return year >= 1990 && year <= 2100
}

export function parseProfile(input: unknown): ParseResult<EmployeeProfileInput> {
  const source =
    typeof input === "object" && input !== null
      ? (input as Record<string, unknown>)
      : {}
  const errors: FieldErrors = {}

  const full_name = text(source.full_name)
  if (full_name.length < 2) errors.full_name = "Enter the employee's full name."
  else if (full_name.length > 120) errors.full_name = "Use 120 characters or fewer."

  const email = text(source.email).toLowerCase()
  if (!email) errors.email = "Enter an email address."
  else if (email.length > 254 || !EMAIL_RE.test(email))
    errors.email = "Enter a valid email address."

  const phoneRaw = text(source.phone)
  let phone: string | null = null
  if (phoneRaw) {
    if (!PHONE_RE.test(phoneRaw))
      errors.phone = "Use 7-20 digits; spaces, +, - and brackets are allowed."
    else phone = phoneRaw
  }

  const department = text(source.department)
  if (!department) errors.department = "Enter a department."
  else if (department.length > 80) errors.department = "Use 80 characters or fewer."

  const designation = text(source.designation)
  if (!designation) errors.designation = "Enter a designation."
  else if (designation.length > 80)
    errors.designation = "Use 80 characters or fewer."

  const joining_date = text(source.joining_date)
  if (!joining_date) errors.joining_date = "Choose a joining date."
  else if (!isValidDate(joining_date))
    errors.joining_date = "Enter a valid date."

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: { full_name, email, phone, department, designation, joining_date },
  }
}

export function parsePassword(input: unknown): ParseResult<string> {
  if (typeof input !== "string" || input.length === 0)
    return { ok: false, errors: { password: "Enter a password." } }
  if (input.length < PASSWORD_MIN_LENGTH)
    return {
      ok: false,
      errors: {
        password: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
      },
    }
  if (input.length > PASSWORD_MAX_LENGTH)
    return {
      ok: false,
      errors: {
        password: `Use ${PASSWORD_MAX_LENGTH} characters or fewer.`,
      },
    }
  return { ok: true, value: input }
}

export function parseStatus(input: unknown): ParseResult<EmployeeStatus> {
  if (EMPLOYEE_STATUSES.includes(input as EmployeeStatus))
    return { ok: true, value: input as EmployeeStatus }
  return { ok: false, errors: { status: "Choose active or inactive." } }
}

/**
 * Avatars live at `<employee uuid>/<file name>` in the private `avatars`
 * bucket. The path must belong to the employee being edited.
 */
export function parseAvatarPath(
  input: unknown,
  employeeId: string
): ParseResult<string | null> {
  if (input === null) return { ok: true, value: null }
  const bad = { ok: false, errors: { avatar_path: "Invalid profile picture." } } as const
  if (typeof input !== "string") return bad
  const [folder, file, ...rest] = input.split("/")
  if (rest.length > 0 || folder !== employeeId || !AVATAR_FILE_RE.test(file ?? ""))
    return bad
  return { ok: true, value: input }
}