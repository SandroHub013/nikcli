import { describe, expect, test } from "bun:test"
import { type RecentEntry } from "../host/recent"
import { canForgetSpace, forgetSpace, restoreSpace } from "./forget-space"
import { type Workspace } from "./workspace-tree"

/*
 * «Togli dai progetti» on one row of the column: the entry leaves the recents (the
 * column is built from them), the folder is never touched, and a row with sessions
 * or the project that is open is not offered.
 */

const recents: RecentEntry[] = [
  { root: "C:/x/ragu", name: "ragu", openedAt: 4 },
  { root: "C:/x/vecchia", name: "vecchia", openedAt: 3 },
  { root: "C:/x/zero", name: "zero", openedAt: 2 },
  { root: "C:/x/lavoro", name: "lavoro", openedAt: 1 },
]

const session = { id: "s1", title: "t", status: "working" as const }
const workspaces: Workspace[] = [
  { id: "ragu", name: "ragu", path: "C:/x/ragu", sessions: [session] },
  { id: "vecchia", name: "vecchia", path: "C:/x/vecchia", missing: true, sessions: [] },
  { id: "zero", name: "zero", path: "C:/x/zero", sessions: [] },
  { id: "lavoro", name: "lavoro", path: "C:/x/lavoro", sessions: [] },
]
const open = { root: "C:/x/lavoro", name: "lavoro" }

describe("when a space can be taken out", () => {
  test("a space with no sessions can, whether its folder is there or gone", () => {
    expect(canForgetSpace(workspaces[2]!, undefined)).toBe(true)
    expect(canForgetSpace(workspaces[1]!, undefined)).toBe(true)
  })

  test("a space with an open session cannot: removing it must never close a session", () => {
    expect(canForgetSpace(workspaces[0]!, undefined)).toBe(false)
  })

  test("the project open right now cannot: the column would draw it again and the title would stay", () => {
    expect(canForgetSpace(workspaces[3]!, open)).toBe(false)
    // However the root is spelled.
    expect(canForgetSpace(workspaces[3]!, { root: "C:\\x\\lavoro\\", name: "altro" })).toBe(false)
    expect(canForgetSpace(workspaces[2]!, open)).toBe(true)
  })
})

describe("taking one space out", () => {
  test("removes that root from the recents and leaves the others, in order", () => {
    const done = forgetSpace(recents, workspaces, "zero", open)
    expect(done?.recents.map((entry) => entry.name)).toEqual(["ragu", "vecchia", "lavoro"])
    expect(done?.entry.root).toBe("C:/x/zero")
    expect(done?.index).toBe(2)
  })

  test("a «sparita» row can be removed this way", () => {
    const done = forgetSpace(recents, workspaces, "vecchia", open)
    expect(done?.recents.map((entry) => entry.name)).toEqual(["ragu", "zero", "lavoro"])
  })

  test("refuses a row with sessions, the open project and an unknown id, and changes nothing", () => {
    expect(forgetSpace(recents, workspaces, "ragu", open)).toBeUndefined()
    expect(forgetSpace(recents, workspaces, "lavoro", open)).toBeUndefined()
    expect(forgetSpace(recents, workspaces, "non-c-e", open)).toBeUndefined()
    expect(recents).toHaveLength(4)
  })

  test("a namesake row, whose id is its root, takes out only its own entry", () => {
    const list: RecentEntry[] = [
      { root: "C:/a/app", name: "app", openedAt: 2 },
      { root: "D:/b/app", name: "app", openedAt: 1 },
    ]
    const spaces: Workspace[] = [
      { id: "C:/a/app", name: "app", path: "C:/a/app", sessions: [] },
      { id: "D:/b/app", name: "app", path: "D:/b/app", sessions: [] },
    ]
    const done = forgetSpace(list, spaces, "D:/b/app", undefined)
    expect(done?.recents.map((entry) => entry.root)).toEqual(["C:/a/app"])
  })

  test("a row that is in the column but not in the recents (the open project's own) has nothing to remove", () => {
    const spaces: Workspace[] = [{ id: "fuori", name: "fuori", path: "C:/x/fuori", sessions: [] }]
    expect(forgetSpace(recents, spaces, "fuori", undefined)).toBeUndefined()
  })
})

describe("the undo", () => {
  test("puts the entry back where it was, with its own last-opened time", () => {
    const done = forgetSpace(recents, workspaces, "zero", open)!
    expect(restoreSpace(done.recents, done.entry, done.index)).toEqual(recents)
  })

  test("does not duplicate an entry that came back by other means, and clamps a stale index", () => {
    const done = forgetSpace(recents, workspaces, "zero", open)!
    const reopened = [...done.recents, done.entry]
    expect(restoreSpace(reopened, done.entry, 0)).toEqual(reopened)
    expect(restoreSpace([], done.entry, 7)).toEqual([done.entry])
  })
})
