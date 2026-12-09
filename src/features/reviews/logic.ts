export const criteria = [
  { key: "accuracy", label: "Accuracy", question: "Is the work correct?" },
  { key: "completeness", label: "Completeness", question: "Is everything required done?" },
  { key: "quality", label: "Work quality", question: "Does it meet the expected standard?" },
  { key: "creativity", label: "Creativity", question: "Good ideas and problem-solving?" },
  { key: "timeliness", label: "Timeliness", question: "Delivered by the deadline?" },
] as const

export type CriterionKey = (typeof criteria)[number]["key"]
export type Ratings = Record<CriterionKey, number | null>

/** Mean of the applicable (non-null) values, or null when there are none. */
export function average(values: (number | null)[]) {
  const used = values.filter((v): v is number => v !== null)
  return used.length ? used.reduce((a, b) => a + b, 0) / used.length : null
}

export const score = (v: number | null) => (v === null ? "—" : `${Number(v.toFixed(1))}/5`)

/** Average score per `YYYY-MM`, oldest first. */
export function monthly(rows: { overall: number; created_at: string }[], timeZone?: string) {
  const months = new Map<string, number[]>()
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" })
  for (const r of rows) {
    const month = format.format(new Date(r.created_at)).slice(0, 7)
    months.set(month, [...(months.get(month) ?? []), r.overall])
  }
  return [...months]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, score: average(v)!, count: v.length }))
}

/** Approved reviews with a score, `overall` as a number. Analytics use only these. */
export function finalReviews<T extends { decision: string; overall: number | null }>(rows: T[]) {
  return rows.flatMap((r) =>
    r.decision === "approved" && r.overall !== null ? [{ ...r, overall: Number(r.overall) }] : []
  )
}