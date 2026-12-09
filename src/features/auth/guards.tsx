import * as React from "react"
import { Navigate } from "react-router"
import { LoadingScreen } from "@/components/shared/loading-screen"
import type { Role } from "@/config/navigation"
import {
  decideGuestAccess,
  decideRoleAccess,
  decideRootRedirect,
  type AccessDecision,
} from "@/features/auth/access"
import { useAuth } from "@/features/auth/auth-context"

function render(decision: AccessDecision, children?: React.ReactNode) {
if (decision.kind === "loading") return <LoadingScreen fullScreen />
  if (decision.kind === "redirect") return <Navigate to={decision.to} replace />
  return <>{children}</>
}

/** Wraps an area so only the given role can see it. Everyone else is redirected. */
export function RequireRole({
  role,
  children,
}: {
  role: Role
  children: React.ReactNode
}) {
  const auth = useAuth()
  return render(decideRoleAccess(auth.status, auth.role, role), children)
}

export function GuestOnly({ children }: { children: React.ReactNode }) {
  const auth = useAuth()
  return render(decideGuestAccess(auth.status, auth.role), children)
}

export function RootRedirect() {
  const auth = useAuth()
  return render(decideRootRedirect(auth.status, auth.role))
}