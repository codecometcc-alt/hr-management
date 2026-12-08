import { describe, expect, it } from "vitest"
import { average, monthly, score } from "./logic"

describe("quality ratings", () => {
  it("averages the five criteria", () => expect(score(average([5, 4, 4, 5, 3]))).toBe("4.2/5"))
  it("ignores Not Applicable", () => expect(average([5, 4, null, null, 3])).toBe(4))
  it("has no score when nothing applies", () => expect(average([null])).toBeNull())
  it("groups months in the company time zone", () => {
    const rows = [{ overall: 4, created_at: "2026-11-30T20:00:00Z" }]
    expect(monthly(rows, "Asia/Kolkata")[0].month).toBe("2026-12")
  })
})