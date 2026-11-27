import { describe, expect, test } from "bun:test"
import { AutoMode } from "../../src/permission/auto"

/*
 * Windows drops the dots and spaces at the end of a name: `nikcli.json.` is `nikcli.json`, `.nikcli./agent/x.md` is
 * `.nikcli/agent/x.md`. The guard of auto mode read the name as written, so with the default edit rule (`*: allow`) every
 * one of these was approved without a review. `segments` now reads a name as Windows does (as `windowsPathForm` does for
 * the rules): the dots and spaces at the end of a part go, unless the part is made only of dots.
 */
const rule = { permission: "edit", pattern: "*", action: "allow" as const }
const route = (pattern: string) => AutoMode.route({ permission: "edit", pattern, rule, worktree: "/work", directory: "/work" })

describe("a name with dots or spaces at the end is the protected name", () => {
  for (const file of [
    "nikcli.json.",
    "nikcli.json..",
    "ragu.json.",
    "ragu.jsonc.",
    ".git./config",
    ".nikcli./agent/a.md",
    ".nikcli /agent/a.md",
    ".husky./pre-commit",
    ".ragu./plans/a.md",
    "sub/.ragu.",
    "nikcli.json. .",
    ".git.::$INDEX_ALLOCATION/config",
  ])
    test(file, () => {
      expect(AutoMode.isProtectedPath(file)).toBe(true)
      expect(route(file)).toBe("classify")
    })

  test("names that are not protected stay open, with or without a dot at the end", () => {
    for (const file of ["src/index.ts", "src/index.ts.", "notes.md.", "a../b.ts", "src/.../x.ts"])
      expect([file, AutoMode.isProtectedPath(file)]).toEqual([file, false])
  })
})
