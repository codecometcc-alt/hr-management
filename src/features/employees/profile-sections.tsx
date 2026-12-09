import type * as React from "react"
import {
  CalendarCheck,
  CalendarOff,
  ClipboardCheck,
  ListChecks,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react"
import { useAuth } from "@/features/auth/auth-context"
import type { Employee } from "@/features/employees/types"
import { PointsPanel } from "@/features/points/panel"
import { QualityDashboard } from "@/features/reviews/review-views"
import { ProfileTasks } from "@/features/tasks/profile-tasks"
import { AttendanceHistory } from "@/features/dashboard/attendance-history"
import { LeaveHistory } from "@/features/dashboard/leave-history"
import { PerformanceProfile } from "@/features/dashboard/performance-profile"

export type ProfileSection = {
  value: string
  label: string
  icon: LucideIcon
  /** Shown in the placeholder until the module provides `render`. */
  emptyTitle: string
  emptyDescription: string
  /**
   * Future modules: set this to render the section for the given employee,
   * e.g. `render: (employee) => <AttendanceHistory employeeId={employee.id} />`.
   * Query your own table by `employee.id` (a foreign key to public.employees).
   */
  render?: (employee: Employee) => React.ReactNode
}

function ProfileReviews({ employee }: { employee: Employee }) {
  const { role } = useAuth()
  return <QualityDashboard employeeId={employee.id} basePath={`/${role}/tasks`} />
}

/** The profile's tabs after "Personal", in display order. */
export const profileSections: ProfileSection[] = [
  {
    value: "attendance",
    label: "Attendance",
    icon: CalendarCheck,
    emptyTitle: "No attendance yet",
    emptyDescription: "Attendance and break records will appear here once the module is available.",
    render: (employee) => <AttendanceHistory employee={employee} />,
  },
  {
    value: "tasks",
    label: "Tasks",
    icon: ListChecks,
    emptyTitle: "No tasks yet",
    emptyDescription: "Assigned and completed tasks will appear here once the module is available.",
    render: (employee) => <ProfileTasks employee={employee} />,
  },
  {
    value: "work-reviews",
    label: "Work Reviews",
    icon: ClipboardCheck,
    emptyTitle: "No reviews yet",
    emptyDescription: "Work quality ratings will appear here once the module is available.",
    render: (employee) => <ProfileReviews employee={employee} />,
  },
  {
    value: "points",
    label: "Points",
    icon: Trophy,
    emptyTitle: "No points yet",
    emptyDescription: "Points awarded will appear here once the module is available.",
    render: (employee) => <PointsPanel employeeId={employee.id} />,
  },
  {
    value: "leaves",
    label: "Leaves",
    icon: CalendarOff,
    emptyTitle: "No leave records yet",
    emptyDescription: "Leave requests and balance will appear here once the module is available.",
    render: (employee) => <LeaveHistory employee={employee} />,
  },
  {
    value: "performance",
    label: "Performance",
    icon: TrendingUp,
    emptyTitle: "No performance data yet",
    emptyDescription: "Ratings and trends will appear here once the modules are available.",
    render: (employee) => <PerformanceProfile employee={employee} />,
  },
]