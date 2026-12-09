export type Entry = { amount: number; status: string; created_at: string }

/** Totals come from posted ledger entries only; no balance is ever stored. */
export function summarize(rows: Entry[], timeZone?: string) {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" })
  const months: Record<string, number> = {}
  let earned = 0
  let deducted = 0
  for (const r of rows.filter((r) => r.status === "posted")) {
    if (r.amount > 0) earned += r.amount
    else deducted -= r.amount
    const m = format.format(new Date(r.created_at)).slice(0, 7)
    months[m] = (months[m] ?? 0) + r.amount
  }
  return { earned, deducted, balance: earned - deducted, months }
}