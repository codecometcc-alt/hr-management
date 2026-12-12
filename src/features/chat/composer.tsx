import * as React from "react"
import { ClipboardList, ImagePlus, Mic, SendHorizontal, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { shrinkImage } from "./image"
import { checkImage, clock, IMAGE_TYPES, previewText } from "./logic"
import type { Outgoing, UiMessage } from "./types"
import { useVoiceRecorder } from "./use-voice-recorder"

type Props = {
  replyTo: { name: string; message: UiMessage } | null
  onCancelReply: () => void
  onSend: (content: Outgoing) => void
  onTyping: () => void
  onShareTask: () => void
  /** An image dropped onto the conversation. */
  dropped: File | null
  onDropHandled: () => void
}

export function Composer({ replyTo, onCancelReply, onSend, onTyping, onShareTask, dropped, onDropHandled }: Props) {
  const [text, setText] = React.useState("")
  const [photo, setPhoto] = React.useState<{ file: File; url: string } | null>(null)
  const [problem, setProblem] = React.useState<string | null>(null)
  const picker = React.useRef<HTMLInputElement>(null)
  const voice = useVoiceRecorder(React.useCallback(
    (file: Blob, duration: number) => onSend({ kind: "voice", file, duration }),
    [onSend]
  ))

  const choose = React.useCallback((file: File | undefined | null) => {
    if (!file) return
    const issue = checkImage(file)
    setProblem(issue)
    if (!issue) setPhoto({ file, url: URL.createObjectURL(file) })
  }, [])

  React.useEffect(() => {
    if (!dropped) return
    choose(dropped)
    onDropHandled()
  }, [dropped, choose, onDropHandled])

  React.useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url)
  }, [photo])

  const ready = photo !== null || text.trim() !== ""

  async function submit() {
    if (!ready) return
    const body = text.trim()
    const picture = photo
    setText("")
    setPhoto(null)
    setProblem(null)
    if (picture) onSend({ kind: "image", file: await shrinkImage(picture.file), body })
    else onSend({ kind: "text", body })
  }

  return (
    <div className="border-t bg-background p-2 sm:p-3">
      {(problem ?? voice.error) && <p role="alert" className="mb-2 text-xs text-destructive">{problem ?? voice.error}</p>}

      {replyTo && (
        <div className="mb-2 flex items-start gap-2 rounded-md border-l-4 border-emerald-600 bg-muted px-3 py-1.5 text-xs">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Replying to {replyTo.name}</p>
            <p className="truncate text-muted-foreground">{previewText(replyTo.message)}</p>
          </div>
          <Button variant="ghost" size="icon-xs" aria-label="Cancel reply" onClick={onCancelReply}><X /></Button>
        </div>
      )}

      {photo && (
        <div className="relative mb-2 w-fit">
          <img src={photo.url} alt="Selected" className="h-28 rounded-md object-cover" />
          <Button variant="secondary" size="icon-xs" className="absolute -top-2 -right-2" aria-label="Remove photo" onClick={() => setPhoto(null)}><X /></Button>
        </div>
      )}

      {voice.recording ? (
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" aria-label="Discard recording" onClick={() => voice.stop(false)}><Trash2 className="text-destructive" /></Button>
          <p className="flex flex-1 items-center gap-2 text-sm" role="status">
            <span className="size-2.5 animate-pulse rounded-full bg-destructive" />
            Recording <span className="tabular-nums">{clock(voice.seconds)}</span>
          </p>
          <Button size="icon" className="rounded-full bg-emerald-600 text-white hover:bg-emerald-700" aria-label="Send voice message" onClick={() => voice.stop(true)}><SendHorizontal /></Button>
        </div>
      ) : (
        <div className="flex items-end gap-1.5">
          <input ref={picker} type="file" accept={IMAGE_TYPES.join(",")} className="hidden"
            onChange={(e) => {
              choose(e.target.files?.[0])
              e.target.value = ""
            }} />
          <Button variant="ghost" size="icon" aria-label="Send a photo" onClick={() => picker.current?.click()}><ImagePlus /></Button>
          <Button variant="ghost" size="icon" aria-label="Share a task" onClick={onShareTask}><ClipboardList /></Button>
          <textarea
            value={text}
            rows={1}
            maxLength={4000}
            aria-label="Message"
            placeholder={photo ? "Add a caption" : "Type a message"}
            className="field-sizing-content max-h-32 min-h-9 min-w-0 flex-1 resize-none rounded-2xl border border-input bg-transparent px-4 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm dark:bg-input/30"
            onChange={(e) => {
              setText(e.target.value)
              onTyping()
            }}
            onPaste={(e) => {
              const file = e.clipboardData.files[0]
              if (!file) return
              e.preventDefault()
              choose(file)
            }}
            onKeyDown={(e) => {
              // Enter sends, Shift+Enter adds a line. Ignore Enter while an IME is composing.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void submit()
              }
            }}
          />
          <Button size="icon" className="rounded-full bg-emerald-600 text-white hover:bg-emerald-700"
            aria-label={ready ? "Send" : "Record a voice message"}
            onClick={() => void (ready ? submit() : voice.start())}>
            {ready ? <SendHorizontal /> : <Mic />}
          </Button>
        </div>
      )}
    </div>
  )
}