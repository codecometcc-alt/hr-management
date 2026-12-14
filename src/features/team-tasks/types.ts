import type { TaskInput } from "@/features/tasks/types"

export type RewardMode = "full" | "split" | "custom"
export type SubmitMode = "any" | "leader"

export type TeamMember = {
  employee_id: string
  full_name: string
  task_id: string
  reward_points: number
  awarded_points: number | null
}

export type TeamFile = {
  event_id: number
  task_id: string
  by: string
  path: string
  name: string
}

export type Team = {
  group_id: string
  reward_mode: RewardMode
  submit_mode: SubmitMode
  leader_id: string
  total_points: number
  members: TeamMember[]
  /** Work files from all members that the next submission will include. */
  files: TeamFile[]
}

export type TeamTaskInput = Omit<TaskInput, "id" | "assigneeId"> & {
  groupId: string | null
  memberIds: string[]
  leaderId: string
  rewardMode: RewardMode
  submitMode: SubmitMode
  customPoints: Record<string, number>
}
