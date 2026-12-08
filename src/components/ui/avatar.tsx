import * as React from "react"
import { initialsOf } from "@/lib/format"
import { cn } from "@/lib/utils"

const sizes = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-20 text-xl",
} as const

type AvatarProps = {
  name: string
  src?: string | null
  size?: keyof typeof sizes
  className?: string
}

/** Shows the picture when there is one, otherwise the person's initials. */
export function Avatar({ name, src, size = "md", className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null)
  const showImage = Boolean(src) && failedSrc !== src

  return (
    <span
      data-slot="avatar"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-medium text-muted-foreground",
        sizes[size],
        className
      )}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt=""
          className="size-full object-cover"
          onError={() => setFailedSrc(src ?? null)}
        />
      ) : (
        <span aria-hidden>{initialsOf(name)}</span>
      )}
      <span className="sr-only">{name}</span>
    </span>
  )
}