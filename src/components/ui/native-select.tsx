import * as React from "react"
import { cn } from "@/lib/utils"

/** A styled native <select>; pass an aria-label when there is no visible label. */
function NativeSelect({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        "h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30 dark:[&>option]:bg-popover",
        className
      )}
      {...props}
    />
  )
}

export { NativeSelect }