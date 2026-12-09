import { describe, expect, it } from "vitest"
import {
  balancesByEmployee,
  entrySource,
  entryTitle,
  filterEntries,
  monthlyBars,
  ruleCondition,
  rulePointsText,
  signed,
  summarize,
  workDaysText,
  emptyFilter,
} from "./logic"
import type { LedgerEntry, Rule } from "./types"

const row = (amount: number, status = "posted", created_at = "2026-12-05T00:00:00Z") => ({ amount, status, created_at })

const entry = (over: Partial<LedgerEntry>): LedgerEntry => ({
  id: 1, employee_id: "e1", amount: 10, category: "task", reason: "r", status: "posted", source_key: "k",
  task_id: null, attendance_id: null, review_id: null, rule_id: null, reverses_id: null, details: {},
  created_by: null, created_at: "2026-12-05T00:00:00Z", decided_by: null, decided_at: null, decision_note: null,
  rule_name: "Completing a task", rule_trigger: "task_completed", task_title: null, work_date: null,
  review_overall: null, employee_name: "Ravi", created_by_name: null, decided_by_name: null, reversed_by_id: null,
  ...over,
})

const rule = (over: Partial<Rule>): Rule => ({
  id: "r", name: "Rule", description: "", points: 10, kind: "award", category: "task", active: true,
  requires_approval: false, trigger: null, threshold: null, options: {}, active_since: null, sort_order: 1,
  ...over,
})

describe("balances", () => {
  it("sums posted entries only", () => {
    expect(summarize([row(20), row(-5), row(-9, "pending"), row(7, "rejected")], "UTC"))
      .toEqual({ earned: 20, deducted: 5, balance: 15, months: { "2026-12": 15 } })
  })

  it("a reversal cancels the original", () => {
    expect(summarize([row(-20), row(20)], "UTC").balance).toBe(0)
  })

  it("groups months in the company time zone", () => {
    expect(summarize([row(5, "posted", "2026-11-30T20:00:00Z")], "Asia/Kolkata").months).toEqual({ "2026-12": 5 })
  })

  it("builds monthly bars including empty months", () => {
    const bars = monthlyBars([row(30), row(-10), row(4, "posted", "2026-10-10T00:00:00Z"), row(50, "pending")], 3, "UTC", new Date("2026-12-09T00:00:00Z"))
    expect(bars).toEqual([
      { month: "2026-10", earned: 4, deducted: 0, net: 4 },
      { month: "2026-11", earned: 0, deducted: 0, net: 0 },
      { month: "2026-12", earned: 30, deducted: 10, net: 20 },
    ])
  })

  it("totals per employee, with this month and pending count", () => {
    const rows = [
      entry({ employee_id: "a", amount: 10 }),
      entry({ employee_id: "a", amount: -3 }),
      entry({ employee_id: "a", amount: 7, created_at: "2026-10-01T00:00:00Z" }),
      entry({ employee_id: "a", amount: -15, status: "pending" }),
      entry({ employee_id: "b", amount: 5, status: "rejected" }),
    ]
    const map = balancesByEmployee(rows, "UTC", new Date("2026-12-09T00:00:00Z"))
    expect(map.get("a")).toEqual({ earned: 17, deducted: 3, balance: 14, month: 7, pending: 1 })
    expect(map.get("b")).toEqual({ earned: 0, deducted: 0, balance: 0, month: 0, pending: 0 })
  })
})

describe("explanations", () => {
  it("describes automatic rules from their settings", () => {
    expect(ruleCondition(rule({ trigger: "quality_high", threshold: 4 }))).toBe("An approved work review is rated 4/5 or higher.")
    expect(ruleCondition(rule({ trigger: "late_month", threshold: 3 }))).toBe("Late check-ins reach 3 in a month. Deducted once per month.")
    expect(ruleCondition(rule({ trigger: "absence", options: { work_days: [1, 2, 3, 4, 5] } }))).toContain("Mon–Fri")
    expect(ruleCondition(rule({ trigger: "attendance_month", threshold: 0, options: { min_days: 22 } })))
      .toBe("A month with at least 22 days present, no unauthorized absences and no late arrivals.")
  })

  it("shows manual rules by their description", () => {
    expect(ruleCondition(rule({ description: "Helping others" }))).toBe("Helping others")
  })

  it("says where task points come from", () => {
    expect(rulePointsText(rule({ trigger: "task_completed", points: 10 }))).toBe("Task's reward points (+10 if none set)")
    expect(rulePointsText(rule({ kind: "deduction", points: 15 }))).toBe("−15 points")
  })

  it("names the source of an entry", () => {
    expect(entrySource(entry({}))).toBe("Automatic")
    expect(entrySource(entry({ created_by: "x", created_by_name: "Asha" }))).toBe("Added by Asha")
    expect(entryTitle(entry({ reverses_id: 4 }))).toBe("Reversal")
  })

  it("lists work days compactly", () => {
    expect(workDaysText([1, 2, 3, 4, 5, 6])).toBe("Mon–Sat")
    expect(workDaysText([1, 3, 5])).toBe("Mon, Wed, Fri")
  })

  it("signs amounts", () => {
    expect([signed(5), signed(-5), signed(0)]).toEqual(["+5", "−5", "0"])
  })
})

describe("history filter", () => {
  const rows = [
    entry({ id: 1, amount: 10, employee_id: "a" }),
    entry({ id: 2, amount: -5, employee_id: "b", category: "attendance" }),
    entry({ id: 3, amount: -15, status: "pending", employee_id: "b", created_at: "2026-11-02T00:00:00Z" }),
  ]
  const ids = (f: Partial<typeof emptyFilter>) => filterEntries(rows, { ...emptyFilter, ...f }, "UTC").map((e) => e.id)
  it("filters by employee, type, category and month", () => {
    expect(ids({ employeeId: "b" })).toEqual([2, 3])
    expect(ids({ type: "awards" })).toEqual([1])
    expect(ids({ type: "deductions" })).toEqual([2, 3])
    expect(ids({ type: "pending" })).toEqual([3])
    expect(ids({ category: "attendance" })).toEqual([2])
    expect(ids({ month: "2026-11" })).toEqual([3])
  })
})

describe("reversals", () => {
  it("cancel out without inflating earned or deducted", () => {
    const rows = [
      { amount: 30, status: "posted", created_at: "2026-12-05T00:00:00Z" },
      { amount: -20, status: "posted", created_at: "2026-12-05T00:00:00Z", reversed_by_id: 9 },
      { amount: 20, status: "posted", created_at: "2026-12-06T00:00:00Z", reverses_id: 8 },
    ]
    expect(summarize(rows, "UTC")).toEqual({ earned: 30, deducted: 0, balance: 30, months: { "2026-12": 30 } })
  })
})