import * as React from "react"
import { MAX_VOICE_SECONDS } from "./logic"

// MP4 first: it plays in every browser, Safari included.
const TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/ogg;codecs=opus"]

export function useVoiceRecorder(onDone: (file: Blob, seconds: number) => void) {
  const [recording, setRecording] = React.useState(false)
  const [seconds, setSeconds] = React.useState(0)
  const [error, setError] = React.useState<string | null>(null)
  const recorder = React.useRef<MediaRecorder | null>(null)
  const keep = React.useRef(false)
  const starting = React.useRef(false)
  const alive = React.useRef(true)

  const stop = React.useCallback((send: boolean) => {
    keep.current = send
    if (recorder.current?.state === "recording") recorder.current.stop()
  }, [])

  const start = React.useCallback(async () => {
    if (starting.current || recorder.current?.state === "recording") return
    setError(null)
    const type = typeof MediaRecorder !== "undefined" ? TYPES.find((t) => MediaRecorder.isTypeSupported(t)) : undefined
    if (!type || !navigator.mediaDevices) return setError("This browser cannot record voice messages.")
    starting.current = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const release = () => stream.getTracks().forEach((t) => t.stop())
      if (!alive.current) return release()
      const rec = new MediaRecorder(stream, { mimeType: type })
      const chunks: Blob[] = []
      const startedAt = Date.now()
      const tick = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000)
        setSeconds(elapsed)
        if (elapsed >= MAX_VOICE_SECONDS) stop(true)
      }, 250)
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => {
        window.clearInterval(tick)
        release()
        setRecording(false)
        const length = Math.round((Date.now() - startedAt) / 1000)
        if (keep.current) onDone(new Blob(chunks, { type: type.split(";")[0] }), Math.max(length, 1))
      }
      recorder.current = rec
      keep.current = false
      rec.start()
      setSeconds(0)
      setRecording(true)
    } catch {
      setError("Allow microphone access to record a voice message.")
    } finally {
      starting.current = false
    }
  }, [onDone, stop])

  React.useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      stop(false) // leaving the chat discards the recording
    }
  }, [stop])

  return { recording, seconds, error, start, stop }
}
