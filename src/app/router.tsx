import type { ReactElement } from "react"
import { createBrowserRouter, type RouteObject } from "react-router"
import { AppShell } from "@/components/layout/app-shell"
import { navigation, type Role } from "@/config/navigation"
import { GuestOnly, RequireRole, RootRedirect } from "@/features/auth/guards"
import { AdminAttendancePage } from "@/pages/admin/attendance"
import { AdminEmployeeDetailPage } from "@/pages/admin/employee-detail"
import { AdminEmployeesPage } from "@/pages/admin/employees"
import { AdminOverviewPage } from "@/pages/admin/overview"
import { AdminSettingsPage } from "@/pages/admin/settings"
import { EmployeeAttendancePage } from "@/pages/employee/attendance"
import { EmployeeOverviewPage } from "@/pages/employee/overview"
import { EmployeeProfilePage } from "@/pages/employee/profile"
import { AdminLeavesPage, EmployeeLeavesPage } from "@/pages/leaves"
import { ChatPage } from "@/pages/chat-lazy"
import { LoginPage } from "@/pages/login"
import { ModulePage } from "@/pages/module-page"
import { NotFoundPage } from "@/pages/not-found"
import { AdminPointsPage, EmployeePointsPage } from "@/pages/points"
import { AdminWorkReviewsPage, EmployeePerformancePage } from "@/pages/quality"
import { TaskDetailPage } from "@/pages/task-detail"
import { AdminTasksPage, EmployeeTasksPage } from "@/pages/tasks"
import {
  AdminMonthlyReviewPage,
  AdminMonthlyReviewsPage,
} from "@/pages/admin/monthly-reviews"
import {
  EmployeeMonthlyReviewPage,
  EmployeeMonthlyReviewsPage,
} from "@/pages/employee/monthly-reviews"

const overviewPages: Record<Role, ReactElement> = {
  admin: <AdminOverviewPage />,
  employee: <EmployeeOverviewPage />,
}

/** Real pages, keyed by role then nav path. Anything missing falls back to ModulePage. */
const modulePages: Record<Role, Record<string, RouteObject[]>> = {
  admin: {
    chat: [
      { index: true, element: <ChatPage role="admin" /> },
      { path: ":conversationId", element: <ChatPage role="admin" /> },
    ],
    employees: [
      { index: true, element: <AdminEmployeesPage /> },
      { path: ":employeeId", element: <AdminEmployeeDetailPage /> },
    ],
    attendance: [{ index: true, element: <AdminAttendancePage /> }],
    tasks: [
      { index: true, element: <AdminTasksPage /> },
      { path: ":taskId", element: <TaskDetailPage /> },
    ],
    "work-reviews": [{ index: true, element: <AdminWorkReviewsPage /> }],
    points: [{ index: true, element: <AdminPointsPage /> }],
    leaves: [{ index: true, element: <AdminLeavesPage /> }],
    settings: [{ index: true, element: <AdminSettingsPage /> }],
    "monthly-reviews": [
      { index: true, element: <AdminMonthlyReviewsPage /> },
      { path: ":employeeId/:month", element: <AdminMonthlyReviewPage /> },
    ],
  },
  employee: {
    chat: [
      { index: true, element: <ChatPage role="employee" /> },
      { path: ":conversationId", element: <ChatPage role="employee" /> },
    ],
    profile: [{ index: true, element: <EmployeeProfilePage /> }],
    "monthly-reviews": [
      { index: true, element: <EmployeeMonthlyReviewsPage /> },
      { path: ":month", element: <EmployeeMonthlyReviewPage /> },
    ],
    attendance: [{ index: true, element: <EmployeeAttendancePage /> }],
    tasks: [
      { index: true, element: <EmployeeTasksPage /> },
      { path: ":taskId", element: <TaskDetailPage /> },
    ],
    points: [{ index: true, element: <EmployeePointsPage /> }],
    performance: [{ index: true, element: <EmployeePerformancePage /> }],
    leaves: [{ index: true, element: <EmployeeLeavesPage /> }],
  },
}

/**
 * Routes are generated from the navigation config so the sidebar and the
 * router can never disagree. To build a module, add its pages to `modulePages`.
 * Each role's area is wrapped in RequireRole.
 */
function roleRoutes(role: Role): RouteObject {
  return {
    path: role,
    element: (
      <RequireRole role={role}>
        <AppShell role={role} />
      </RequireRole>
    ),
    children: navigation[role].map((item): RouteObject => {
      if (item.path === "") return { index: true, element: overviewPages[role] }
      const children = modulePages[role][item.path]
      return children
        ? { path: item.path, children }
        : { path: item.path, element: <ModulePage item={item} /> }
    }),
  }
}

export const router = createBrowserRouter([
  { index: true, element: <RootRedirect /> },
  {
    path: "login",
    element: (
      <GuestOnly>
        <LoginPage />
      </GuestOnly>
    ),
  },
  roleRoutes("admin"),
  roleRoutes("employee"),
  { path: "*", element: <NotFoundPage /> },
])