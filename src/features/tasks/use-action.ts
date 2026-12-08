import * as React from "react"
import { messageOf } from "@/features/tasks/hooks"

export type RunAction = (action: () => Promise<unknown>) => Promise<boolean>

/** Runs a task action with busy and error state, then refreshes the screen. */
export function useAction(onDone: () => void) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const run: RunAction = async (action) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError(messageOf(e))
      return false
    } finally {
      setBusy(false)
      onDone() // also after a failure: the screen may be out of date
    }
  }

  return { run, busy, error }
}