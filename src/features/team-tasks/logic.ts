import type { RewardMode } from "@/features/team-tasks/types"

export const rewardModeLabels: Record<RewardMode, string> = {
  full: "Everyone gets the full reward",
  split: "Split one reward between members",
  custom: "Set points for each member",
}

const isPoints = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1000

/** Preview of what team_task_save stores. The leader gets the spare points of a split. */
export function shares(
  mode: RewardMode,
  memberIds: string[],
  leaderId: string,
  reward: number,
  custom: Record<string, number>
): Record<string, number> {
  const ordered = [...memberIds].sort(
    (a, b) => Number(b === leaderId) - Number(a === leaderId)
  )
  const base = Math.floor(reward / ordered.length)
  const spare = reward % ordered.length
  return Object.fromEntries(
    ordered.map((id, i) => [
      id,
      mode === "full"
        ? reward
        : mode === "split"
          ? base + (i < spare ? 1 : 0)
          : (custom[id] ?? 0),
    ])
  )
}

/** The first problem with the team part of the form, or null. */
export function teamProblem(input: {
  memberIds: string[]
  leaderId: string
  rewardMode: RewardMode
  reward: number
  custom: Record<string, number>
}) {
  const { memberIds, leaderId, rewardMode, reward, custom } = input
  if (memberIds.length < 2 || memberIds.length > 20)
    return "Choose 2 to 20 team members."
  if (!memberIds.includes(leaderId)) return "Choose a team leader."
  if (rewardMode === "custom")
    return memberIds.every((id) => isPoints(custom[id]))
      ? null
      : "Enter 0 to 1000 points for every member."
  if (!isPoints(reward))
    return "Reward points must be a whole number from 0 to 1000."
  if (rewardMode === "split" && reward < memberIds.length)
    return "A split needs at least 1 point per member."
  return null
}
