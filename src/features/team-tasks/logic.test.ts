import { describe, expect, it } from "vitest"
import { shares, teamProblem } from "@/features/team-tasks/logic"

describe("team rewards", () => {
  it("gives everyone the full reward", () => {
    expect(shares("full", ["a", "b"], "a", 10, {})).toEqual({ a: 10, b: 10 })
  })

  it("splits without losing points, spare to the leader", () => {
    expect(shares("split", ["a", "b", "c"], "b", 100, {})).toEqual({ b: 34, a: 33, c: 33 })
  })

  it("uses custom points", () => {
    expect(shares("custom", ["a", "b"], "a", 0, { a: 7, b: 3 })).toEqual({ a: 7, b: 3 })
  })

  it("validates the team", () => {
    const ok = { memberIds: ["a", "b"], leaderId: "a", rewardMode: "full" as const, reward: 10, custom: {} }
    expect(teamProblem(ok)).toBeNull()
    expect(teamProblem({ ...ok, memberIds: ["a"] })).toMatch(/2 to 20/)
    expect(teamProblem({ ...ok, leaderId: "z" })).toMatch(/leader/)
    expect(teamProblem({ ...ok, rewardMode: "split", reward: 1 })).toMatch(/per member/)
    expect(teamProblem({ ...ok, rewardMode: "custom", custom: { a: 1 } })).toMatch(/every member/)
  })
})
