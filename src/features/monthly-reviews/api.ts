import type { PostgrestError } from "@supabase/supabase-js"
import { ApiError } from "@/features/employees/api"
import type { MonthlyReview, Snapshot } from "@/features/monthly-reviews/types"
import { supabase } from "@/lib/supabase"

/** Business-rule errors are raised as P0001 with a readable message. */
function toApiError(error: PostgrestError, fallback: string) {
  if (error.code === "P0001") return new ApiError(error.message, {}, error.hint ?? undefined)
  if (/failed to fetch|network/i.test(error.message))
    return new ApiError("Could not reach the server. Check your connection and try again.")
  return new ApiError(fallback)
}

/** Row-level security decides what comes back: admins see all, employees their published reviews. */
export async function listMonthlyReviews(filter: { employeeId?: string; month?: string }) {
  let query = supabase.from("monthly_reviews").select("*").order("month", { ascending: false })
  if (filter.employeeId) query = query.eq("employee_id", filter.employeeId)
  if (filter.month) query = query.eq("month", filter.month)
  const { data, error } = await query
  if (error) throw toApiError(error, "Could not load monthly reviews.")
  return data as MonthlyReview[]
}

export async function getMonthlyReview(employeeId: string, month: string) {
  const { data, error } = await supabase
    .from("monthly_reviews")
    .select("*")
    .eq("employee_id", employeeId)
    .eq("month", month)
    .maybeSingle()
  if (error) throw toApiError(error, "Could not load the monthly review.")
  return data as MonthlyReview | null
}

export type ReviewText = { achievements: string; improvements: string; feedback: string }
type ReviewKey = ReviewText & { employeeId: string; month: string }

export async function saveReviewDraft(input: ReviewKey) {
  const { error } = await supabase.rpc("monthly_review_save", {
    p_employee: input.employeeId,
    p_month: input.month,
    p_achievements: input.achievements,
    p_improvements: input.improvements,
    p_feedback: input.feedback,
  })
  if (error) throw toApiError(error, "Could not save the draft.")
}

export async function publishReview(input: ReviewKey & { snapshot: Snapshot }) {
  const { error } = await supabase.rpc("monthly_review_publish", {
    p_employee: input.employeeId,
    p_month: input.month,
    p_achievements: input.achievements,
    p_improvements: input.improvements,
    p_feedback: input.feedback,
    p_snapshot: input.snapshot,
  })
  if (error) throw toApiError(error, "Could not publish the review.")
}