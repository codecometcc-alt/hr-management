import { Outlet } from "react-router"
import { AppHeader } from "@/components/layout/app-header"
import { AppSidebar } from "@/components/layout/app-sidebar"
import type { Role } from "@/config/navigation"
import { ChatProvider } from "@/features/chat/chat-provider"
import { NotificationWatchers } from "@/features/notifications/notification-watchers"

export function AppShell({ role }: { role: Role }) {
  return (
    <ChatProvider role={role}>
      <div className="flex min-h-svh bg-background">
        <NotificationWatchers role={role} />
        <aside className="sticky top-0 hidden h-svh w-64 shrink-0 border-r bg-sidebar text-sidebar-foreground lg:block print:hidden">
          <AppSidebar role={role} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader role={role} />
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">
            <div className="mx-auto w-full max-w-6xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </ChatProvider>
  )
}
