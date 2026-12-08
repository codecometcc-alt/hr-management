import * as React from "react"
import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorNote } from "@/features/tasks/badges"
import {
  TEXT_LIMIT,
  loadPreviewBlob,
  previewInfo,
} from "@/features/tasks/file-preview"
import { messageOf } from "@/features/tasks/hooks"
import type { TaskFile } from "@/features/tasks/types"

type Props = {
  file: TaskFile | null
  onClose: () => void
  onDownload: (file: TaskFile) => void
}

export function FilePreviewDialog({ file, onClose, onDownload }: Props) {
  return (
    <Dialog open={file !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        {/* Keyed so every file starts from a fresh load. */}
        {file && <Preview key={file.path} file={file} onDownload={onDownload} />}
      </DialogContent>
    </Dialog>
  )
}

type Loaded = {
  url?: string
  text?: string
  truncated?: boolean
  error?: string
}

function Preview({
  file,
  onDownload,
}: {
  file: TaskFile
  onDownload: (file: TaskFile) => void
}) {
  const info = previewInfo(file.name)
  const [loaded, setLoaded] = React.useState<Loaded | null>(null)

  React.useEffect(() => {
    if (!info) return
    let cancelled = false
    let objectUrl: string | null = null
    loadPreviewBlob(file.path, info.mime).then(
      async (blob) => {
        if (cancelled) return
        if (info.kind === "text") {
          const text = await blob.slice(0, TEXT_LIMIT).text()
          if (!cancelled) setLoaded({ text, truncated: blob.size > TEXT_LIMIT })
          return
        }
        objectUrl = URL.createObjectURL(blob)
        setLoaded({ url: objectUrl })
      },
      (e: unknown) => !cancelled && setLoaded({ error: messageOf(e) })
    )
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [file.path, info])

  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate pr-8">{file.name}</DialogTitle>
      </DialogHeader>

      {!info && (
        <p className="text-sm text-muted-foreground">
          This kind of file cannot be previewed in the browser. Download it to open it.
        </p>
      )}
      {info && !loaded && <p className="text-sm text-muted-foreground">Loading preview…</p>}
      <ErrorNote>{loaded?.error ?? null}</ErrorNote>

      {info?.kind === "image" && loaded?.url && (
        <img
          src={loaded.url}
          alt={file.name}
          className="max-h-[65svh] w-full rounded-md bg-muted/40 object-contain"
        />
      )}
      {info?.kind === "pdf" && loaded?.url && (
        <iframe
          src={loaded.url}
          title={file.name}
          className="h-[65svh] w-full rounded-md border"
        />
      )}
      {info?.kind === "video" && loaded?.url && (
        <video src={loaded.url} controls className="max-h-[65svh] w-full rounded-md" />
      )}
      {info?.kind === "audio" && loaded?.url && (
        <audio src={loaded.url} controls className="w-full" />
      )}
      {info?.kind === "text" && loaded?.text !== undefined && (
        <>
          <pre className="max-h-[65svh] overflow-auto rounded-md border bg-muted/40 p-3 text-xs break-words whitespace-pre-wrap">
            {loaded.text}
          </pre>
          {loaded.truncated && (
            <p className="text-xs text-muted-foreground">
              Showing the beginning of the file. Download it to see everything.
            </p>
          )}
        </>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={() => onDownload(file)}>
          <Download data-icon="inline-start" /> Download
        </Button>
      </DialogFooter>
    </>
  )
}