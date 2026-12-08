import type { Role } from "@/config/navigation"

export type AuthStatus = "loading" | "signed-out" | "ready"

export type AccessDecision =
  | { kind: "loading" }
  | { kind: "allow" }
  | { kind: "redirect"; to: string }

export const LOGIN_PATH = "/login"

export function homePath(role: Role) {
  return `/${role}`
}

/** Decides what a protected area (admin or employee) should do for the current user. */
export function decideRoleAccess(
  status: AuthStatus,
  role: Role | null,
  required: Role
): AccessDecision {
  if (status === "loading") return { kind: "loading" }
  if (status === "signed-out" || role === null)
    return { kind: "redirect", to: LOGIN_PATH }
  if (role !== required) return { kind: "redirect", to: homePath(role) }
  return { kind: "allow" }
}

/** The login page: signed-in users are sent to their own area. */
export function decideGuestAccess(
  status: AuthStatus,
  role: Role | null
): AccessDecision {
  if (status === "loading") return { kind: "loading" }
  if (status === "ready" && role) return { kind: "redirect", to: homePath(role) }
  return { kind: "allow" }
}

/** The app root: send everyone to the right place. */
export function decideRootRedirect(
  status: AuthStatus,
  role: Role | null
): AccessDecision {
  if (status === "loading") return { kind: "loading" }
  if (status === "ready" && role)
    return { kind: "redirect", to: homePath(role) }
  return { kind: "redirect", to: LOGIN_PATH }
}