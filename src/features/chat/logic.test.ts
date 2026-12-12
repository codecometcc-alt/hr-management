import { describe, expect, it } from "vitest"
import { checkImage, clock, fitWithin, isExpired, isRead, mergeMessages, previewText, taskOwnerLabel } from "./logic"
import type { Conversation, UiMessage } from "./types"

const msg = (id: string, at: string, extra: Partial<UiMessage> = {}): UiMessage => ({
  id, conversation_id: "c", sender_id: "me", kind: "text", body: id, media_path: null,
  duration_seconds: null, reply_to: null, created_at: at, expires_at: null, deleted_at: null, meta: null, ...extra,
})

describe("chat logic", () => {
  it("merges without duplicates and keeps order", () => {
    const pending = msg("b", "2026-12-10T10:01:00Z", { status: "sending" })
    const out = mergeMessages([pending], [msg("a", "2026-12-10T10:00:00Z"), msg("b", "2026-12-10T10:01:00Z")])
    expect(out.map((m) => m.id)).toEqual(["a", "b"])
    expect(out[1].status).toBeUndefined()
  })
  it("knows when a message has disappeared", () => {
    const now = Date.parse("2026-12-10T10:00:00Z")
    expect(isExpired({ expires_at: "2026-12-10T09:59:59Z" }, now)).toBe(true)
    expect(isExpired({ expires_at: null }, now)).toBe(false)
  })
  it("shows read only when everyone else has seen it", () => {
    const c = { members: [
      { id: "me", last_read_at: "2026-12-10T12:00:00Z" },
      { id: "x", last_read_at: "2026-12-10T11:00:00Z" },
      { id: "y", last_read_at: "2026-12-10T09:00:00Z" },
    ] } as Conversation
    expect(isRead(msg("a", "2026-12-10T10:00:00Z"), c, "me")).toBe(false)
    expect(isRead(msg("a", "2026-12-10T08:00:00Z"), c, "me")).toBe(true)
  })
  it("shrinks big pictures but never enlarges small ones", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(300, 200, 1600)).toEqual({ width: 300, height: 200 })
    expect(previewText(msg("a", "2026-12-10T10:00:00Z", { kind: "task", body: "Report" }))).toContain("Report")
  })
  it("says whose task it is", () => {
    expect(taskOwnerLabel("me", "Asha", "me")).toBe("Your task")
    expect(taskOwnerLabel("p2", "Rahul", "me")).toBe("Rahul's task")
    expect(taskOwnerLabel("p2", null, "me")).toBe("Another person's task")
  })
  it("describes messages and rejects bad files", () => {
    expect(previewText(msg("a", "2026-12-10T10:00:00Z", { kind: "voice", duration_seconds: 65 }))).toContain("1:05")
    expect(clock(0)).toBe("0:00")
    expect(checkImage({ type: "application/pdf", size: 1 })).toBeTruthy()
    expect(checkImage({ type: "image/png", size: 100 })).toBeNull()
  })
})