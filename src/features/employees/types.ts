import type { EmployeeStatus } from "@shared/employee-validation.ts"
import type { Role } from "@/config/navigation"

export type { EmployeeStatus }

/**
 * The one employee record (table `public.employees`). Future modules should
 * store `employees.id` as a foreign key and read names/photos through this
 * type instead of duplicating employee data.
 */
export type Employee = {
  id: string
  auth_user_id: string
  employee_code: string
  role: Role
  full_name: string
  email: string
  phone: string | null
  avatar_path: string | null
  department: string | null
  designation: string | null
  joining_date: string
  status: EmployeeStatus
  created_at: string
  updated_at: string
}