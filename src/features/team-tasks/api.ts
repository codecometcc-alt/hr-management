import type { PostgrestError } from "@supabase/supabase-js"
import { ApiError } from "@/features/employees/api"
import { runChecks } from "@/features/points/api"
import type { Feedback } from "@/features/reviews/api"
import type { Ratings } from "@/features/reviews/logic"
import type { Team, TeamTaskInput } from "@/features/team-tasks/types"
import { supabase } from "@/lib/supabase"

function toApiError(error: PostgrestError, fallback: string) {
  return new ApiError(error.code === "P0001" ? error.message : fallback)
}

async function rpc<T = void>(fn: string, args: Record<string, unknown>, fallback: string) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw toApiError(error, fallback)
  return data as T
}

/** Null for an individual task. */
export const getTeam = (taskId: string) =>
  rpc<Team | null>("team_task_detail", { p_task: taskId }, "Could not load the team.")

export async function listTeamTaskIds() {
  const { data, error } = await supabase.from("task_group_members").select("task_id")
  if (error) throw toApiError(error, "Could not load team tasks.")
  return new Set((data as { task_id: string }[]).map((r) => r.task_id))
}

export const saveTeamTask = (input: TeamTaskInput) =>
  rpc<{ group_id: string; task_ids: string[] }>(
    "team_task_save",
    {
      p_group: input.groupId,
      p_members: input.memberIds,
      p_leader: input.leaderId,
      p_title: input.title,
      p_description: input.description,
      p_deliverables: input.deliverables,
      p_priority: input.priority,
      p_due: input.due,
      p_reward_mode: input.rewardMode,
      p_reward: input.rewardPoints,
      p_custom: input.customPoints,
      p_submit_mode: input.submitMode,
    },
    "Could not save the team task."
  )

export const setTeamProgress = (taskId: string, progress: number) =>
  rpc("team_task_progress", { p_task: taskId, p_progress: progress }, "Could not update the progress.")

export const addTeamComment = (taskId: string, note: string) =>
  rpc("team_task_comment", { p_task: taskId, p_note: note }, "Could not add the comment.")

export const submitTeamTask = (taskId: string, note: string) =>
  rpc("team_task_submit", { p_task: taskId, p_note: note }, "Could not submit the task.")

export async function reviewTeamTask(input: {
  taskId: string
  submissionId: number | null
  approve: boolean
  note: string
  points: Record<string, number>
  ratings: Ratings
  feedback: Feedback
}) {
  await rpc(
    "team_task_review",
    {
      p_task: input.taskId,
      p_submission: input.submissionId,
      p_approve: input.approve,
      p_note: input.note,
      p_points: input.points,
      p_ratings: input.ratings,
      p_feedback: input.feedback,
    },
    "Could not save the review."
  )
  if (input.approve)
    await runChecks().catch((e) => console.error("Points not credited yet", e))
}
