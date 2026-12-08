import * as React from "react"
import type { Session } from "@supabase/supabase-js"
import { TriangleAlert } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { isSupabaseConfigured, supabase } from "@/lib/supabase"
import type { Employee } from "@/features/employees/types"
import { AuthContext, type AuthContextValue } from "@/features/auth/auth-context"

const NOT_ACTIVE =
  "Your account is not active. Please contact your administrator."

function friendlySignInError(message: string) {
  if (/invalid login credentials/i.test(message))
    return "Incorrect email or password."
  if (/banned|deactivated|not active/i.test(message))
    return "This account has been deactivated. Please contact your administrator."
  if (/failed to fetch|network/i.test(message))
    return "Could not reach the server. Check your connection and try again."
  return "Could not sign in. Please try again."
}

function AuthState({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null)
  const [sessionReady, setSessionReady] = React.useState(false)
  // Tagged with the user id so a stale result can never describe a new user.
  const [loaded, setLoaded] = React.useState<{
    userId: string
    employee: Employee | null
  } | null>(null)
  const [notice, setNotice] = React.useState<string | null>(null)

  React.useEffect(() => {
    // Fires once with the stored session, then on every sign-in/out/refresh.
    // Do not call other supabase methods in this callback (deadlock risk).
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setSessionReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null

  React.useEffect(() => {
    if (!userId) return
    let cancelled = false
    void (async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("*")
        .eq("auth_user_id", userId)
        .maybeSingle()
      if (cancelled) return
      if (error || !data) {
        // No readable record = not an active employee (RLS hides inactive rows).
        setNotice(
          error
            ? "Could not load your profile. Please try signing in again."
            : NOT_ACTIVE
        )
        await supabase.auth.signOut({ scope: "local" })
        return
      }
      setLoaded({ userId, employee: data as Employee })
    })()
    return () => {
      cancelled = true
    }
  }, [userId])

  const employee =
    userId && loaded?.userId === userId ? loaded.employee : null

  const status: AuthContextValue["status"] = !sessionReady
    ? "loading"
    : !userId
      ? "signed-out"
      : employee
        ? "ready"
        : "loading"

  const signIn = React.useCallback<AuthContextValue["signIn"]>(
    async (email, password) => {
      setNotice(null)
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })
      return { error: error ? friendlySignInError(error.message) : null }
    },
    []
  )

  const signOut = React.useCallback(async () => {
    setNotice(null)
    setLoaded(null)
    await supabase.auth.signOut({ scope: "local" })
  }, [])

  const value = React.useMemo<AuthContextValue>(
    () => ({
      status,
      employee,
      role: employee?.role ?? null,
      notice,
      signIn,
      signOut,
    }),
    [status, employee, notice, signIn, signOut]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured)
    return (
      <main className="flex min-h-svh items-center justify-center p-6">
        <EmptyState
          className="w-full max-w-md"
          icon={TriangleAlert}
          title="Supabase is not configured"
          description="Copy .env.example to .env and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then restart the dev server."
        />
      </main>
    )
  return <AuthState>{children}</AuthState>
}