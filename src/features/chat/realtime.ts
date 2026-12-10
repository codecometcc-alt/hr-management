import type { RealtimeChannel } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"

/**
 * Joins a private channel that other people share by name. Waits for an older
 * copy to close first, which React's double mount in development needs.
 */
export function openPrivateChannel(
  topic: string,
  presenceKey: string,
  setup: (channel: RealtimeChannel) => void
) {
  let channel: RealtimeChannel | null = null
  let closed = false
  void (async () => {
    const old = supabase.getChannels().filter((c) => c.topic === `realtime:${topic}`)
    await Promise.all(old.map((c) => supabase.removeChannel(c)))
    await supabase.realtime.setAuth()
    if (closed) return
    channel = supabase.channel(topic, { config: { private: true, presence: { key: presenceKey } } })
    setup(channel)
  })()
  return () => {
    closed = true
    if (channel) void supabase.removeChannel(channel)
  }
}
