import { Avatar } from "@/components/ui/avatar"
import { useAvatarUrl } from "@/features/employees/hooks"
import type { Employee } from "@/features/employees/types"

export function EmployeeAvatar({
  employee,
  size,
}: {
  employee: Pick<Employee, "full_name" | "avatar_path">
  size?: "sm" | "md" | "lg"
}) {
  const url = useAvatarUrl(employee.avatar_path)
  return <Avatar name={employee.full_name} src={url} size={size} />
}