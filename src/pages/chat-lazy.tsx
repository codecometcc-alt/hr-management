import * as React from "react"
import { LoadingScreen } from "@/components/shared/loading-screen"
import type { Role } from "@/config/navigation"

// The chat screens are downloaded only when someone opens Chat.
const Page = React.lazy(() => import("@/pages/chat").then((m) => ({ default: m.ChatPage })))

export function ChatPage({ role }: { role: Role }) {
  return (
    <React.Suspense fallback={<LoadingScreen label="Loading chat…" />}>
      <Page role={role} />
    </React.Suspense>
  )
}