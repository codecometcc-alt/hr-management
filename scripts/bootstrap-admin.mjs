// One-off: create the founder's admin login and employee record.
//
//   SUPABASE_URL=https://xxx.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=... \
//   ADMIN_EMAIL=founder@company.com ADMIN_PASSWORD='a-long-password' \
//   ADMIN_NAME='Founder Name' npm run bootstrap-admin
//
// The service-role key is a server secret: run this locally, never put the key
// in the browser app or in a VITE_ variable.
import { createClient } from "@supabase/supabase-js"

const env = process.env

const SUPABASE_URL = env.SUPABASE_URL || env.VITE_SUPABASE_URL
const { SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = env

const missing = Object.entries({
  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME,
}).filter(([, v]) => !v).map(([k]) => k)
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(", ")}`)
  process.exit(1)
}
if (ADMIN_PASSWORD.length < 8 || ADMIN_PASSWORD.length > 72) {
  console.error("ADMIN_PASSWORD must be 8-72 characters.")
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const email = ADMIN_EMAIL.trim().toLowerCase()

const { data: existing, error: lookupError } = await supabase
  .from("employees")
  .select("id")
  .eq("role", "admin")
  .limit(1)
if (lookupError) {
  console.error("Could not read employees (has the migration been applied?):", lookupError.message)
  process.exit(1)
}
if (existing.length > 0) {
  console.error("An admin already exists; nothing to do.")
  process.exit(1)
}

const { data: created, error: createError } = await supabase.auth.admin.createUser({
  email,
  password: ADMIN_PASSWORD,
  email_confirm: true,
})
if (createError) {
  console.error("Could not create the login:", createError.message)
  process.exit(1)
}

const { data: employee, error: insertError } = await supabase
  .from("employees")
  .insert({
    auth_user_id: created.user.id,
    role: "admin",
    full_name: ADMIN_NAME.trim(),
    email,
    designation: "Founder",
    department: "Management",
  })
  .select("employee_code")
  .single()

if (insertError) {
  await supabase.auth.admin.deleteUser(created.user.id)
  console.error("Could not create the employee record:", insertError.message)
  process.exit(1)
}

console.log(`Admin created: ${email} (${employee.employee_code}). You can sign in now.`)