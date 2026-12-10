import * as React from "react"
import { Toaster, toast } from "sonner"
import { useTheme } from "@/components/theme-provider"
import { onApiEvent } from "@/lib/api-events"
import { actionMessages } from "./action-messages"
import { notify } from "./notify"
import { listenForAudioUnlock } from "./sounds"

/** Mounted once at the root: shows toasts and reports every action's result. */
export function AppToaster() {
  const { theme } = useTheme()

  React.useEffect(() => {
    const offUnlock = listenForAudioUnlock()
    const offApi = onApiEvent(({ operation, ok, args, message }) => {
      const entry = actionMessages[operation]
      if (!entry) return
      // Nobody's alerts should stay on a shared screen after sign out.
      if (ok && operation === "auth:sign-out") toast.dismiss()
      if (!ok) return notify.error(entry.failure, message ?? entry.hint ?? "Please try again.", operation)
      if (!entry.success) return
      const [title, text] = entry.success(args)
      notify[entry.tone ?? "success"](title, text, operation)
    })
    return () => {
      offUnlock()
      offApi()
    }
  }, [])

  return <Toaster theme={theme} position="top-right" richColors closeButton />
}