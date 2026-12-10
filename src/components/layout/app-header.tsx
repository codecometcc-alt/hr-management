import { useLocation } from "react-router"
import { MobileNav } from "@/components/layout/mobile-nav"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { appName } from "@/config/app"
import { UserMenu } from "@/components/auth/user-menu"
import { getActiveNavItem, roleLabels, type Role } from "@/config/navigation"
import { NotificationCenter } from "@/features/notifications/notification-center"

export function AppHeader({ role }: { role: Role }) {
  const { pathname } = useLocation()
  const active = getActiveNavItem(role, pathname)

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4 sm:px-6 lg:px-8 print:hidden">
      <title>{`${active.title} · ${roleLabels[role]} · ${appName}`}</title>
      <MobileNav role={role} />
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="text-muted-foreground">{roleLabels[role]}</li>
          <li aria-hidden className="text-muted-foreground">
            /
          </li>
          <li aria-current="page" className="font-medium">
            {active.title}
          </li>
        </ol>
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <NotificationCenter />
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  )
}