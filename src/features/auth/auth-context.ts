import * as React from "react"
import type { Role } from "@/config/navigation"
import type { Employee } from "@/features/employees/types"
import type { AuthStatus } from "@/features/auth/access"

export type AuthContextValue = {
  status: AuthStatus
  /** The signed-in person's employee record (their role lives here). */
  employee: Employee | null
  role: Role | null
  /** Why the last session ended, e.g. a deactivated account. */
  notice: string | null
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

export const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined
)

export function useAuth() {
  const context = React.useContext(AuthContext)
  if (context === undefined)
    throw new Error("useAuth must be used within an AuthProvider")
  return context
}