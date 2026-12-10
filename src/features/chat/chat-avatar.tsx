import * as React from "react"
import { Users } from "lucide-react"
import { Avatar } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { avatarUrl } from "./api"

type Props = { name: string; path?: string | null; group?: boolean; online?: boolean; size?: "sm" | "md" }

export function ChatAvatar({ name, path, group, online, size = "md" }: Props) {
  const [loaded, setLoaded] = React.useState<{ path: string; url: string | null } | null>(null)

  React.useEffect(() => {
    if (!path) return
    let cancelled = false
    void avatarUrl(path).then((url) => !cancelled && setLoaded({ path, url }))
    return () => {
      cancelled = true
    }
  }, [path])

  return (
    <span className="relative shrink-0">
      {group ? (
        <span className={cn("flex items-center justify-center rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300", size === "sm" ? "size-8" : "size-10")}>
          <Users className="size-4" aria-hidden />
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
