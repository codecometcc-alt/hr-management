import * as React from "react"
import { useResource } from "@/features/tasks/hooks"
import { getTeam, listTeamTaskIds } from "@/features/team-tasks/api"

/**
 * Reloads in place when `version` changes (an upload, submission or review), so
 * the panels stay mounted and keep what the user has typed.
 */
export function useTeam(taskId: string, version: number) {
  const team = useResource(`team:${taskId}`, () => getTeam(taskId))
  const { reload } = team
  React.useEffect(() => reload(), [version, reload])
  return team
}

export const useTeamTaskIds = () => useResource("team-task-ids", listTeamTaskIds)
