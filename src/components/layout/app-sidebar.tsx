import { Link, NavLink } from "react-router"
import { appName } from "@/config/app"
import {
  getRolePath,
  navigation,
  roleLabels,
  type Role,
} from "@/config/navigation"
import { useChat } from "@/features/chat/chat-context"
import { cn } from "@/lib/utils"

type AppSidebarProps = {
  role: Role
  /** Called after a link is chosen, so the mobile drawer can close. */
  onNavigate?: () => void
}

export function AppSidebar({ role, onNavigate }: AppSidebarProps) {
  const { unread } = useChat()
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center border-b px-4">
        <Link
          to={getRolePath(role)}
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <img
            src={`${import.meta.env.BASE_URL}For_WhiteMode.svg`}
            alt=""
            className="size-8 shrink-0 object-contain dark:hidden"
          />
          <img
            src={`${import.meta.env.BASE_URL}For_DarkMode.svg`}
            alt=""
            className="hidden size-8 shrink-0 object-contain dark:block"
          />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold">{appName}</span>
            <span className="text-xs text-muted-foreground">
              {roleLabels[role]}
            </span>
          </span>
        </Link>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-3">
        <ul className="flex flex-col gap-1">
          {navigation[role].map((item) => {
            const Icon = item.icon
            return (
              <li key={item.path}>
                <NavLink
                  to={getRolePath(role, item.path)}
                  end={item.path === ""}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex h-9 items-center gap-2.5 rounded-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{item.title}</span>
                  {item.path === "chat" && unread > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1 text-[11px] font-semibold text-white">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
