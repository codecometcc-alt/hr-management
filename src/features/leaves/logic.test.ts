import { describe, expect, it } from "vitest"
import {
  availableBalance,
  countLeaveDays,
  countsAgainstBalance,
  expandLeave,
  hasEnoughBalance,
  isoWeekday,
  leaveConflict,
} from "./logic"

// 2026-12-07 is a Monday.
describe("leave day calculation", () => {
  it("a full day deducts 1", () => expect(countLeaveDays("2026-12-07", "2026-12-07", "full")).toBe(1))
  it("a half day deducts 0.5", () => {
    expect(countLeaveDays("2026-12-07", "2026-12-07", "first_half")).toBe(0.5)
    expect(countLeaveDays("2026-12-07", "2026-12-07", "second_half")).toBe(0.5)
  })
  it("counts a multi-day range and skips the weekend", () => {
    expect(countLeaveDays("2026-12-07", "2026-12-14", "full")).toBe(6) // Mon..Mon
  })
  it("respects configured working days", () => {
    expect(countLeaveDays("2026-12-07", "2026-12-12", "full", [1, 2, 3, 4, 5, 6])).toBe(6)
  })
  it("a range with only non-working days is 0", () => {
    expect(countLeaveDays("2026-12-12", "2026-12-13", "full")).toBe(0)
  })
  it("rejects bad ranges and multi-day half days", () => {
    expect(expandLeave("2026-12-08", "2026-12-07", "full")).toEqual([])
    expect(expandLeave("2026-12-07", "2026-12-08", "first_half")).toEqual([])
    expect(expandLeave("", "", "full")).toEqual([])
  })
  it("iso weekday", () => {
    expect(isoWeekday("2026-12-07")).toBe(1)
    expect(isoWeekday("2026-12-13")).toBe(7)
  })
})

describe("duplicate prevention", () => {
  const full = expandLeave("2026-12-07", "2026-12-08", "full")
  it("overlapping full days conflict", () => {
    expect(leaveConflict(full, expandLeave("2026-12-08", "2026-12-09", "full"))).toBe(true)
  })
  it("a half day conflicts with a full day on the same date", () => {
    expect(leaveConflict(full, expandLeave("2026-12-07", "2026-12-07", "first_half"))).toBe(true)
  })
  it("the two halves of one day do not conflict, the same half does", () => {
    const am = expandLeave("2026-12-07", "2026-12-07", "first_half")
    expect(leaveConflict(am, expandLeave("2026-12-07", "2026-12-07", "second_half"))).toBe(false)
    expect(leaveConflict(am, expandLeave("2026-12-07", "2026-12-07", "first_half"))).toBe(true)
  })
  it("different dates never conflict", () => {
    expect(leaveConflict(full, expandLeave("2026-12-10", "2026-12-10", "full"))).toBe(false)
  })
})

describe("balance", () => {
  it("remaining = allocated - used - pending, never negative", () => {
    expect(availableBalance(12, 4.5, 1)).toBe(6.5)
    expect(availableBalance(2, 3, 0)).toBe(0)
  })
  it("allows exactly the remaining balance and blocks one half-day more", () => {
    expect(hasEnoughBalance(12, 11, 0, 1)).toBe(true)
    expect(hasEnoughBalance(12, 11, 0, 1.5)).toBe(false)
    expect(hasEnoughBalance(12, 10, 1, 1)).toBe(true)
    expect(hasEnoughBalance(12, 10, 1.5, 1)).toBe(false)
  })
  it("unpaid leave does not count against the balance", () => {
    expect(countsAgainstBalance("unpaid")).toBe(false)
    expect(countsAgainstBalance("sick")).toBe(true)
  })
})