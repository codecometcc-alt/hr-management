import type { ApiEvent } from "@/lib/api-events"

type Args = ApiEvent["args"]
type Text = [title: string, message?: string]
type ActionMessage = { success?: (args: Args) => Text; failure: string; hint?: string; tone?: "info" }

/**
 * Every write in the app and what to say about it.
 * A new feature only needs one line here.
 */
export const actionMessages: Record<string, ActionMessage> = {
  // sign in
  "auth:sign-in": { success: () => ["Signed in"], failure: "Could not sign in", hint: "Check your email and password." },
  "auth:sign-out": { success: () => ["Signed out", "See you soon."], failure: "Could not sign out", tone: "info" },

  // attendance
  attendance_check_in: { success: () => ["Checked in", "Have a productive day."], failure: "Check-in failed" },
  attendance_check_out: { success: () => ["Checked out", "Your day has been recorded."], failure: "Check-out failed" },
  break_start: { success: () => ["Break started", "You will be alerted when your allowance is used up."], failure: "Could not start the break" },
  break_pause: { success: () => ["Break paused", "Paused time is not counted."], failure: "Could not pause the break", tone: "info" },
  break_resume: { success: () => ["Break resumed"], failure: "Could not resume the break", tone: "info" },
  break_end: { success: () => ["Break ended", "Welcome back."], failure: "Could not end the break" },
  admin_correct_attendance: { success: () => ["Attendance corrected"], failure: "Correction failed" },
  admin_update_attendance_settings: { success: () => ["Settings saved"], failure: "Could not save the settings" },

  // tasks
  task_save: { success: (a) => [a.p_id ? "Task updated" : "Task created", String(a.p_title ?? "")], failure: "Could not save the task" },
  task_set_progress: { success: (a) => ["Progress saved", `${String(a.p_progress)}% done`], failure: "Could not update the progress" },
  task_add_comment: { success: () => ["Comment added"], failure: "Could not add the comment" },
  task_submit: { success: () => ["Work submitted", "An admin will review it."], failure: "Could not submit the task" },
  task_add_file: { success: (a) => ["File attached", String(a.p_name ?? "")], failure: "Could not attach the file" },
  task_remove_file: { success: () => ["File removed"], failure: "Could not remove the file", tone: "info" },
  task_review: { success: (a) => [a.p_approve ? "Task approved" : "Revision requested"], failure: "Could not save the review" },
  task_review_with_quality: { success: (a) => [a.p_approve ? "Task approved" : "Revision requested"], failure: "Could not save the review" },

  // leave
  request_leave: { success: () => ["Leave request sent", "You will be told when it is decided."], failure: "Could not send the request" },
  assign_leave: { success: () => ["Leave assigned"], failure: "Could not assign leave" },
  decide_leave: { success: (a) => [a.p_approve ? "Leave approved" : "Leave rejected"], failure: "Could not save the decision" },
  edit_leave: { success: () => ["Leave updated"], failure: "Could not update the leave" },
  cancel_leave: { success: () => ["Leave cancelled"], failure: "Could not cancel the leave", tone: "info" },
  set_leave_entitlement: { success: (a) => [a.p_days === null ? "Allocation reset to default" : "Allocation saved"], failure: "Could not save the allocation" },
  set_leave_settings: { success: () => ["Leave defaults saved"], failure: "Could not save the defaults" },

  // points
  points_add: { success: () => ["Points recorded"], failure: "Could not save the points" },
  points_decide: { success: (a) => [a.p_approve ? "Points approved" : "Points not counted"], failure: "Could not save the decision" },
  points_reverse: { success: () => ["Entry reversed"], failure: "Could not reverse the entry" },
  points_save_rule: { success: (a) => ["Rule saved", String(a.p_name ?? "")], failure: "Could not save the rule" },
  points_set_rule_active: { success: (a) => [a.p_active ? "Rule switched on" : "Rule switched off"], failure: "Could not switch the rule", tone: "info" },
  points_delete_rule: { success: () => ["Rule deleted"], failure: "Could not delete the rule", tone: "info" },

  // monthly reviews
  monthly_review_save: { success: () => ["Draft saved"], failure: "Could not save the draft" },
  monthly_review_publish: { success: () => ["Review published", "The employee can now see it."], failure: "Could not publish the review" },

  // employees
  "fn:create": { success: (a) => ["Employee added", String(a.full_name ?? "")], failure: "Could not add the employee" },
  "fn:update": { success: () => ["Employee updated"], failure: "Could not update the employee" },
  "fn:set_status": { success: (a) => [a.status === "active" ? "Account activated" : "Account deactivated"], failure: "Could not change the status" },
  "fn:set_password": { success: () => ["Password updated"], failure: "Could not set the password" },

  // uploads: success is reported by the action that follows
  "upload:avatars": { failure: "Picture upload failed" },
  "upload:task-files": { failure: "File upload failed" },
}