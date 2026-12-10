import type { Role } from "@/config/navigation"
import { useAuth } from "@/features/auth/auth-context"
import { useNotificationWatchers } from "./use-notification-watchers"

function Watch({ userId, role }: { userId: string; role: Role }) {
  useNotificationWatchers(userId, role)
  return null
}

export function NotificationWatchers({ role }: { role: Role }) {
  const { employee } = useAuth()
  return employee ? <Watch userId={employee.id} role={role} /> : null
}