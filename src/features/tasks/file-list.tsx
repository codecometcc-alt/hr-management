import * as React from "react"
import { Download, Eye, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getFileUrl } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { FilePreviewDialog } from "@/features/tasks/file-preview-dialog"
import { previewInfo } from "@/features/tasks/file-preview"
import { messageOf } from "@/features/tasks/hooks"
import type { TaskFile } from "@/features/tasks/types"

type Item = TaskFile & { onRemove?: () => void }

export function FileList({ files, empty }: { files: Item[]; empty?: string }) {
  const [error, setError] = React.useState<string | null>(null)
  const [previewing, setPreviewing] = React.useState<TaskFile | null>(null)

  async function download(file: TaskFile) {
    setError(null)
    try {
      window.location.assign(await getFileUrl(file.path, file.name))
    } catch (e) {
      setError(messageOf(e))
    }
  }

  if (files.length === 0)
    return empty ? <p className="text-sm text-muted-foreground">{empty}</p> : null
  return (
    <>
      <ul className="grid gap-1">
        {files.map((f) => (
          <li key={f.path} className="flex min-w-0 items-center gap-1">
            <Button variant="link" size="sm" className="min-w-0 justify-start px-0" onClick={() => void download(f)}>
              <Download data-icon="inline-start" />
              <span className="truncate">{f.name}</span>
            </Button>
            {f.path && previewInfo(f.name) && (
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Preview ${f.name}`}
                title="Preview"
                onClick={() => setPreviewing({ path: f.path, name: f.name })}
              >
                <Eye />
              </Button>
            )}
            {f.onRemove && (
              <Button variant="ghost" size="icon-xs" aria-label={`Remove ${f.name}`} onClick={f.onRemove}>
                <X />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <ErrorNote>{error}</ErrorNote>
      <FilePreviewDialog
        file={previewing}
        onClose={() => setPreviewing(null)}
        onDownload={(file) => void download(file)}
      />
    </>
  )
}