export type MonthMetrics = {
  version: 1
  employeeId: string
  /** `YYYY-MM` in the company time zone. */
  month: string
  attendance: {
    expectedDays: number
    presentDays: number
    leaveDays: number
    /** 0 to 1, null when no working days were expected. */
    percentage: number | null
    lateArrivals: number
    workSeconds: number
    avgBreakSeconds: number | null
    /** Sessions never closed; left out of hours and breaks. */
    openSessions: number
  }
  tasks: {
    total: number
    completed: number
    overdue: number
    onTime: number
    onTimeRate: number | null
    completionRate: number | null
  }
  quality: {
    average: number | null
    reviews: number
    accuracy: number | null
    completeness: number | null
    quality: number | null
    creativity: number | null
    timeliness: number | null
  }
  points: {
    start: number
    earned: number
    deducted: number
    net: number
    end: number
    pendingEntries: number
  }
}

/** What is stored when a review is published. It never changes afterwards. */
export type Snapshot = {
  version: 1
  generatedAt: string
  current: MonthMetrics
  previous: MonthMetrics
}

export type MonthlyReview = {
  id: string
  employee_id: string
  month: string
  status: "draft" | "published"
  achievements: string
  improvements: string
  feedback: string
  snapshot: Snapshot | null
  published_at: string | null
  published_by: string | null
  published_by_name: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}