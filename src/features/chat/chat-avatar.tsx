import * as React from "react"
import { Users } from "lucide-react"
import { Avatar } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { avatarUrl, mediaUrl } from "./api"

type Props = { name: string; path?: string | null; group?: boolean; online?: boolean; size?: "sm" | "md" | "lg" }

export function ChatAvatar({ name, path, group, online, size = "md" }: Props) {
  const [loaded, setLoaded] = React.useState<{ path: string; url: string | null } | null>(null)

  React.useEffect(() => {
    if (!path) return
    let cancelled = false
    // Group photos live with the chat files; people's pictures with the employees.
    void (group ? mediaUrl : avatarUrl)(path).then((url) => !cancelled && setLoaded({ path, url }))
    return () => {
      cancelled = true
    }
  }, [path, group])

  return (
    <span className="relative shrink-0">
      {group && !path ? (
        <span className={cn("flex items-center justify-center rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300", { sm: "size-8", md: "size-10", lg: "size-20" }[size])}>
          <Users className={size === "lg" ? "size-8" : "size-4"} aria-hidden />
        </span>
      ) : (
        <Avatar name={name} src={loaded && loaded.path === path ? loaded.url : null} size={size} />
      )}
      {online && (
        <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-background" aria-label="Online" />
      )}
    </span>
  )
}