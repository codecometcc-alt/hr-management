import { ApiError } from "@/features/employees/api"
import type { Ratings } from "@/features/reviews/logic"
import { runChecks } from "@/features/points/api"
import { supabase } from "@/lib/supabase"

export type Feedback = {
  positive: string
  mistakes: string
  improvements: string
  suggestions: string
}

export type Review = Ratings &
  Feedback & {
    id: number
    task_id: string
    assignee_id: string
    decision: "approved" | "revision"
    overall: number | null
    note: string
    created_at: string
    tasks: { title: string } | null
  }

export async function listReviews(filter: {
  taskId?: string
  employeeId?: string
}) {
  let query = supabase
    .from("task_reviews")
    .select("*, tasks(title)")
    .order("id", { ascending: false })
  if (filter.taskId) query = query.eq("task_id", filter.taskId)
  if (filter.employeeId) query = query.eq("assignee_id", filter.employeeId)
  const { data, error } = await query
  if (error) throw new ApiError("Could not load work reviews.")
  return data as Review[]
}

export async function submitReview(input: {
  taskId: string
  submissionId: number | null
  approve: boolean
  note: string
  points: number | null
  ratings: Ratings
  feedback: Feedback
}) {
  const { error } = await supabase.rpc("task_review_with_quality", {
    p_task: input.taskId,
    p_submission: input.submissionId,
    p_approve: input.approve,
    p_note: input.note,
    p_points: input.points,
    p_ratings: input.ratings,
    p_feedback: input.feedback,
  })
  if (input.approve)
    await runChecks().catch((e) => console.error("Points not credited yet", e))
  if (error)
    throw new ApiError(
      error.code === "P0001" ? error.message : "Could not save the review."
    )
}
