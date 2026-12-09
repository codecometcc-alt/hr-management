import { expect, it } from "vitest"
import { summarize } from "./logic"

it("sums posted entries only", () => {
  const row = (amount: number, status = "posted") => ({ amount, status, created_at: "2026-12-05T00:00:00Z" })
  expect(summarize([row(20), row(-5), row(-9, "pending"), row(7, "rejected")], "UTC"))
    .toEqual({ earned: 20, deducted: 5, balance: 15, months: { "2026-12": 15 } })
})