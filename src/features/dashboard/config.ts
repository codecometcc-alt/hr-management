/** One place for every "needs attention" threshold. */
export const ATTENTION = {
  /** Quality is "declining" when the latest month is this far below the previous one. */
  decline: 0.5,
  /** Average approved rating below this is flagged. */
  lowQuality: 3,
  /** Share of due tasks completed below this is "low completion". */
  lowCompletion: 0.6,
  /** Completion is only judged once this many tasks have come due. */
  minDueTasks: 3,
  /** Late check-ins in the current month at or above this are flagged. */
  lateMonth: 3,
} as const