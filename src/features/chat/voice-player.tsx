import * as React from "react"
import { Pause, Play } from "lucide-react"
import { clock } from "./logic"

export function VoicePlayer({ src, seconds }: { src: string | null; seconds: number }) {
  const audio = React.useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = React.useState(false)
  const [at, setAt] = React.useState(0)
  const [rate, setRate] = React.useState(1)
  const total = Math.max(seconds, 1) // recorded files often report no length

  function toggle() {
    const el = audio.current
    if (!el) return
    if (!el.paused) return el.pause()
    // Only one voice note plays at a time.
    document.querySelectorAll<HTMLAudioElement>("audio[data-voice]").forEach((a) => a.pause())
    el.playbackRate = rate
    void el.play().catch(() => setPlaying(false))
  }

  return (
    <div className="flex w-60 max-w-full items-center gap-2 py-1">
      <button type="button" onClick={toggle} disabled={!src} aria-label={playing ? "Pause voice message" : "Play voice message"}
        className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-emerald-600 text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50">
        {playing ? <Pause className="size-4" /> : <Play className="size-4 translate-x-px" />}
      </button>
      <div className="min-w-0 flex-1">
        <input type="range" min={0} max={total} step={0.1} value={Math.min(at, total)} aria-label="Seek"
          className="h-1 w-full cursor-pointer accent-emerald-600"
          onChange={(e) => {
            const next = Number(e.target.value)
            setAt(next)
            if (audio.current) audio.current.currentTime = next
          }} />
        <p className="text-[11px] tabular-nums opacity-70">{clock(playing || at > 0 ? at : seconds)}</p>
      </div>
      <button type="button" aria-label="Playback speed"
        onClick={() => {
          const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1
          setRate(next)
          if (audio.current) audio.current.playbackRate = next
        }}
        className="w-9 shrink-0 cursor-pointer rounded-full bg-black/5 py-0.5 text-[11px] font-semibold dark:bg-white/10">
        {rate}×
      </button>
      <audio ref={audio} data-voice src={src ?? undefined} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onEnded={() => {
          setPlaying(false)
          setAt(0)
        }} />
    </div>
  )
}
