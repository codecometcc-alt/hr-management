import {
  CalendarCheck,
  CalendarOff,
  ClipboardCheck,
  LayoutDashboard,
  ListChecks,
  MessageCircle,
  Settings,
  TrendingUp,
  Trophy,
  Users,
  UserRound,
  FileText,
  type LucideIcon,
} from "lucide-react"

export type Role = "admin" | "employee"

export type NavItem = {
  title: string
  description: string
  /** Path relative to the role root. An empty string is the overview page. */
  path: string
  icon: LucideIcon
}

export const roleLabels: Record<Role, string> = {
  admin: "Admin",
  employee: "Employee",
}

export const navigation: Record<Role, NavItem[]> = {
  admin: [
    {
      title: "Overview",
      description:
        "Company-wide snapshot of attendance, tasks and performance.",
      path: "",
      icon: LayoutDashboard,
    },
    {
      title: "Chat",
      description: "Message your team in real time.",
      path: "chat",
      icon: MessageCircle,
    },
    {
      title: "Employees",
      description: "Manage employee profiles and accounts.",
      path: "employees",
      icon: Users,
    },
    {
      title: "Attendance",
      description: "Daily attendance and break records.",
      path: "attendance",
      icon: CalendarCheck,
    },
    {
      title: "Tasks",
      description: "Assign and track employee tasks.",
      path: "tasks",
      icon: ListChecks,
    },
    {
      title: "Work Reviews",
      description: "Rate the quality of completed work.",
      path: "work-reviews",
      icon: ClipboardCheck,
    },
    {
      title: "Points",
      description: "Points awarded to employees.",
      path: "points",
      icon: Trophy,
    },
    {
      title: "Leaves",
      description: "Review and manage leave requests.",
      path: "leaves",
      icon: CalendarOff,
    },
    {
      title: "Monthly Reviews",
      description: "Monthly performance reviews and reports.",
      path: "monthly-reviews",
      icon: FileText,
    },
    {
      title: "Settings",
      description: "Company and application settings.",
      path: "settings",
      icon: Settings,
    },
  ],
  employee: [
    {
      title: "Overview",
      description: "Your day and performance at a glance.",
      path: "",
      icon: LayoutDashboard,
    },
    {
      title: "Chat",
      description: "Message your team in real time.",
      path: "chat",
      icon: MessageCircle,
    },
    {
      title: "My Profile",
      description: "Your personal and employment details.",
      path: "profile",
      icon: UserRound,
    },
    {
      title: "My Tasks",
      description: "Your assigned and personal tasks.",
      path: "tasks",
      icon: ListChecks,
    },
    {
      title: "Attendance",
      description: "Your attendance and break history.",
      path: "attendance",
      icon: CalendarCheck,
    },
    {
      title: "My Performance",
      description: "Your ratings, reviews and trends.",
      path: "performance",
      icon: TrendingUp,
    },
    {
      title: "My Points",
      description: "Points you have earned.",
      path: "points",
      icon: Trophy,
    },
    {
      title: "My Leaves",
      description: "Your leave requests and balance.",
      path: "leaves",
      icon: CalendarOff,
    },
    {
      title: "My Monthly Reviews",
      description: "Your published monthly performance reviews.",
      path: "monthly-reviews",
      icon: FileText,
    },
  ],
}

export function getRolePath(role: Role, path = "") {
  return path ? `/${role}/${path}` : `/${role}`
}

/** Finds the nav item for a URL, matching on the first path segment so nested pages still resolve. */
export function getActiveNavItem(role: Role, pathname: string): NavItem {
  const items = navigation[role]
  const rest = pathname.slice(`/${role}`.length).replace(/^\/+|\/+$/g, "")
  const segment = rest.split("/")[0]
  return items.find((item) => item.path === segment) ?? items[0]
}

