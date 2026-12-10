import type { Tone } from "./types"

const files = {
  success: "success.mp3",
  error: "error.mp3",
  info: "info_notification.mp3",
  warning: "info_notification.mp3",
  deadline: "deadline.mp3",
  chat: "Live_Chat.mp3",
} satisfies Record<Tone | "chat", string>

const MUTE_KEY = "notifications:muted"
const cache = new Map<string, HTMLAudioElement>()
const lastPlayed = new Map<string, number>()
let blocked: keyof typeof files | null = null

export const isMuted = () => localStorage.getItem(MUTE_KEY) === "1"
export const setMuted = (muted: boolean) => localStorage.setItem(MUTE_KEY, muted ? "1" : "0")

export function playSound(tone: keyof typeof files) {
  if (isMuted()) return
  const file = files[tone]
  // Several files uploaded at once should ring once, not five times.
  if (Date.now() - (lastPlayed.get(file) ?? 0) < 800) return
  lastPlayed.set(file, Date.now())

  const audio = cache.get(file) ?? new Audio(`${import.meta.env.BASE_URL}${file}`)
  cache.set(file, audio)
  audio.currentTime = 0
  audio.play().catch((e: unknown) => {
    // Browsers block audio until the person has clicked or typed on the page.
    if (e instanceof DOMException && e.name === "NotAllowedError") {
      lastPlayed.delete(file)
      if (blocked !== "deadline") blocked = tone
    }
  })
}

/** Plays a sound that was blocked, as soon as the person first interacts. */
export function listenForAudioUnlock() {
  const unlock = () => {
    const tone = blocked
    blocked = null
    if (tone) playSound(tone)
  }
  window.addEventListener("pointerdown", unlock)
  window.addEventListener("keydown", unlock)
  return () => {
    window.removeEventListener("pointerdown", unlock)
    window.removeEventListener("keydown", unlock)
  }
}
