import { describe, expect, it } from "vitest"
import { operationOf } from "./api-events"

const op = (path: string, method = "POST", args = {}) => operationOf(new URL(`https://x.supabase.co${path}`), method, args)

describe("operationOf", () => {
  it("names writes and ignores reads", () => {
    expect(op("/rest/v1/rpc/break_end")).toBe("break_end")
    expect(op("/functions/v1/admin-employees", "POST", { action: "create" })).toBe("fn:create")
    expect(op("/auth/v1/token?grant_type=password")).toBe("auth:sign-in")
    expect(op("/auth/v1/token?grant_type=refresh_token")).toBeNull()
    expect(op("/storage/v1/object/task-files/a/b.pdf")).toBe("upload:task-files")
    expect(op("/storage/v1/object/sign/task-files/a")).toBeNull()
    expect(op("/rest/v1/task_events", "GET")).toBeNull()
  })
})