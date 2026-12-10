import * as React from "react"
import { Bell, BellOff, CheckCheck, CircleAlert, CircleCheck, Info, Siren, Trash2, TriangleAlert, X } from "lucide-react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { formatDateTime } from "@/features/attendance/format"
import { cn } from "@/lib/utils"
import { isMuted, playSound, setMuted } from "./sounds"
import { clearAll, markAllRead, markRead, useNotifications } from "./store"
import type { Tone } from "./types"

const looks = {
  success: { icon: CircleCheck, className: "bg-success/10 text-success" },
  info: { icon: Info, className: "bg-muted text-foreground" },
  warning: { icon: TriangleAlert, className: "bg-warning/10 text-warning" },
  error: { icon: CircleAlert, className: "bg-destructive/10 text-destructive" },
  deadline: { icon: Siren, className: "bg-destructive/10 text-destructive" },
} satisfies Record<Tone, unknown>

export function NotificationCenter() {
  const items = useNotifications()
  const unread = items.filter((i) => !i.read).length
  const [open, setOpen] = React.useState(false)
  const [sound, setSound] = React.useState(() => !isMuted())
  const [permission, setPermission] = React.useState(() =>
    "Notification" in window ? Notification.permission : "denied"
  )

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        className="relative"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => setOpen(true)}
      >
        {sound ? <Bell /> : <BellOff />}
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full max-w-md bg-background text-foreground">
          <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
            <div>
              <SheetTitle>Notifications</SheetTitle>
              <SheetDescription>{unread ? `${unread} unread` : "You are all caught up."}</SheetDescription>
            </div>
            <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => setOpen(false)}>
              <X />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-b px-4 py-2 text-sm">
            <label className="flex items-center gap-2">
              <Switch
                aria-label="Notification sounds"
                checked={sound}
                onCheckedChange={(on) => {
                  setMuted(!on)
                  setSound(on)
                  if (on) playSound("info")
                }}
              />
              Sound
            </label>
            {permission === "default" && (
              <Button size="sm" variant="outline" onClick={() => void Notification.requestPermission().then(setPermission)}>
                Enable desktop alerts
              </Button>
            )}
            <div className="ml-auto flex gap-1">
              <Button size="icon-sm" variant="ghost" aria-label="Mark all as read" title="Mark all as read" disabled={!unread} onClick={markAllRead}>
                <CheckCheck />
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label="Clear all" title="Clear all" disabled={!items.length} onClick={clearAll}>
                <Trash2 />
              </Button>
            </div>
          </div>

          {items.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            <ul className="flex-1 divide-y overflow-y-auto">
              {items.map((n) => {
                const { icon: Icon, className } = looks[n.tone]
                return (
                  <li key={n.id}>
                    <Link
                      to={n.href ?? "#"}
                      onClick={() => {
                        markRead(n.id)
                        setOpen(false)
                      }}
                      className={cn("flex gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted", !n.read && "bg-muted/30")}
                    >
                      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", className)} aria-hidden>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm", n.read ? "font-medium" : "font-semibold")}>{n.title}</span>
                        <span className="block text-sm break-words text-muted-foreground">{n.message}</span>
                        <span className="block text-xs text-muted-foreground">{formatDateTime(n.at)}</span>
                      </span>
                      {!n.read && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}