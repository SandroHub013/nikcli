import { afterAll, describe, expect, test } from "bun:test"
import fs from "fs"
import os from "os"
import path from "path"
import { Migrate } from "../../src/migrate/migrate"

/*
 * N2 (branch ragu/migrate-casa): `ragu migrate --apply` copies ~/.nikcli to ~/.ragu, because ragu reads only the
 * ragu one when both exist. A copy, never a move; `bin` is the installer's and `node_modules` is rebuilt by ragu
 * (`Config.needsInstall`), so neither is copied; what ~/.ragu has already is kept. A dry run names the entries and
 * never prints what is in a file. Every test runs on a fake home under the temp folder: never the user's.
 */
const made: string[] = []
afterAll(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true })
})

const OLD_HOME: Record<string, string> = {
  "themes/mine.json": '{"name":"mine"}',
  "habits.md": "- tabs, secret-habit-text\n",
  "remote-sessions/s1.json": "{}",
  "package.json": '{"dependencies":{"@nikcli-ai/plugin":"1.0.0"}}',
  "bun.lock": "lock",
  "node_modules/@nikcli-ai/plugin/index.js": "module.exports = 1",
  "bin/ragu.exe": "old binary",
}

/** A fake Windows home with a ~/.nikcli and the four platform folders, all under the temp folder. */
function machine(files: Record<string, string> = OLD_HOME) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ragu-migrate-home-")))
  made.push(root)
  const home = path.join(root, "home")
  const roots: Migrate.Roots = {
    data: path.join(root, "Local"),
    cache: path.join(root, "Local", "Cache"),
    config: path.join(root, "Roaming"),
    state: path.join(root, "Local", "State"),
    home,
  }
  fs.mkdirSync(home, { recursive: true })
  for (const [file, text] of Object.entries(files)) {
    const full = path.join(home, ".nikcli", file)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, text)
  }
  return { root, home, roots }
}

function tree(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const full = path.join(entry.parentPath, entry.name)
    out[path.relative(dir, full).replaceAll("\\", "/")] = entry.isFile() ? fs.readFileSync(full, "latin1") : "<dir>"
  }
  return out
}

const quiet: Partial<Migrate.Deps> = { livePids: async () => [], processes: async () => [] }

describe("where the home is", () => {
  test("roots() carries the home folder it was given", () => {
    expect(Migrate.roots({ LOCALAPPDATA: "C:/L", APPDATA: "C:/R" }, "win32", "C:/Users/u").home).toBe("C:/Users/u")
    expect(Migrate.roots({}, "linux", "/home/u").home).toBe("/home/u")
  })
})

describe("the dry run", () => {
  test("names what it would copy and what it leaves, and changes nothing", async () => {
    const { root, roots } = machine()
    const before = tree(root)
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    expect(report.home?.status).toBe("copy")
    expect(report.home?.from).toBe(path.join(roots.home!, ".nikcli"))
    expect(report.home?.to).toBe(path.join(roots.home!, ".ragu"))
    expect(report.home?.entries.sort()).toEqual(["bun.lock", "habits.md", "package.json", "remote-sessions", "themes"])
    expect(report.home?.skipped.sort()).toEqual(["bin", "node_modules"])
    // Names only: nothing of what a file holds is in the report.
    expect(JSON.stringify(report)).not.toContain("secret-habit-text")
    expect(tree(root)).toEqual(before)
  })

  test("no ~/.nikcli, or one that holds only bin: nothing to copy", async () => {
    expect((await Migrate.run({ roots: machine({}).roots, apply: false, deps: quiet })).home?.status).toBe("none")
    expect((await Migrate.run({ roots: machine({ "bin/ragu.exe": "x" }).roots, apply: false, deps: quiet })).home?.status).toBe("none")
  })

  test("~/.ragu there with everything already in it: done; with something missing: merge", async () => {
    const { roots, home } = machine()
    fs.cpSync(path.join(home, ".nikcli"), path.join(home, ".ragu"), { recursive: true })
    fs.rmSync(path.join(home, ".ragu", "node_modules"), { recursive: true })
    fs.rmSync(path.join(home, ".ragu", "bin"), { recursive: true })
    expect((await Migrate.run({ roots, apply: false, deps: quiet })).home?.status).toBe("done")
    fs.rmSync(path.join(home, ".ragu", "themes"), { recursive: true })
    const merge = await Migrate.run({ roots, apply: false, deps: quiet })
    expect([merge.home?.status, merge.home?.entries]).toEqual(["merge", ["themes"]])
  })
})

/*
 * Second pass, M3: a nikcli or an ADE of before the rename that goes on running writes into ~/.nikcli after the copy, and
 * ragu reads ~/.ragu. The plan now compares the two folders, file by file and by name, and says which files are newer in
 * ~/.nikcli or only there. Names only, at most twenty; nothing is copied, nothing is printed of what a file holds.
 */
describe("what ~/.nikcli gained after the copy", () => {
  test("a file newer in ~/.nikcli, or only there at any depth, is named; the run does not copy it", async () => {
    const { roots, home } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    const later = new Date(Date.now() + 60_000)
    fs.writeFileSync(path.join(home, ".nikcli", "habits.md"), "- written after the copy, secret-late-text")
    fs.utimesSync(path.join(home, ".nikcli", "habits.md"), later, later)
    fs.writeFileSync(path.join(home, ".nikcli", "remote-sessions", "s2.json"), "{}")
    const dry = await Migrate.run({ roots, apply: false, deps: quiet })
    expect(dry.home?.status).toBe("done")
    expect([...(dry.home?.stale ?? [])].sort()).toEqual(["habits.md", "remote-sessions/s2.json"])
    expect(JSON.stringify(dry)).not.toContain("secret-late-text")
    expect(fs.existsSync(path.join(home, ".ragu", "remote-sessions", "s2.json"))).toBe(false)
  })

  test("nothing gained: nothing is said", async () => {
    const { roots } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    expect((await Migrate.run({ roots, apply: false, deps: quiet })).home?.stale ?? []).toEqual([])
  })
})

describe("--apply", () => {
  test("copies the entries to ~/.ragu, leaves bin and node_modules, and leaves ~/.nikcli as it was", async () => {
    const { roots, home } = machine()
    const before = tree(path.join(home, ".nikcli"))
    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(report.blocked).toBeUndefined()
    expect(report.home?.copied?.sort()).toEqual(["bun.lock", "habits.md", "package.json", "remote-sessions", "themes"])
    const now = tree(path.join(home, ".ragu"))
    expect(Object.keys(now).sort()).toEqual(
      ["bun.lock", "habits.md", "migrated-from-nikcli.json", "package.json", "remote-sessions", "remote-sessions/s1.json", "themes", "themes/mine.json"].sort(),
    )
    expect(now["habits.md"]).toBe(before["habits.md"]!)
    expect(tree(path.join(home, ".nikcli"))).toEqual(before)
    // No half-made copy is left beside it.
    expect(fs.readdirSync(home).filter((name) => name.startsWith(".ragu.copying"))).toEqual([])
  })

  test("what ~/.ragu has already is kept, and what it lacks is added", async () => {
    const { roots, home } = machine()
    fs.mkdirSync(path.join(home, ".ragu"))
    fs.writeFileSync(path.join(home, ".ragu", "habits.md"), "- spaces\n")
    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(report.home?.status).toBe("merge")
    expect(fs.readFileSync(path.join(home, ".ragu", "habits.md"), "utf8")).toBe("- spaces\n")
    expect(fs.readFileSync(path.join(home, ".ragu", "themes", "mine.json"), "utf8")).toBe('{"name":"mine"}')
  })

  test("a copy that fails leaves no ~/.ragu (it would hide ~/.nikcli), no leftover, and is said; the renames stay done", async () => {
    const { roots, home } = machine({ ...OLD_HOME, "nikcli.json": "{}" })
    fs.mkdirSync(path.join(roots.config, "nikcli"), { recursive: true })
    const before = tree(path.join(home, ".nikcli"))
    const copyDir = async () => {
      throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" })
    }
    const report = await Migrate.run({ roots, apply: true, deps: { ...quiet, copyDir } })
    expect(report.moved).toContain("config")
    expect(report.home?.status).toBe("copy")
    expect(report.home?.copied).toBeUndefined()
    expect(report.home?.error).toContain("ENOSPC")
    expect(fs.existsSync(path.join(home, ".ragu"))).toBe(false)
    expect(fs.readdirSync(home).filter((name) => name.startsWith(".ragu"))).toEqual([])
    expect(tree(path.join(home, ".nikcli"))).toEqual(before)
  })

  test("a program running stops it before anything is copied", async () => {
    const { roots, home } = machine()
    const report = await Migrate.run({ roots, apply: true, deps: { ...quiet, processes: async () => [{ pid: 7, name: "ade-desktop.exe" }] } })
    expect(report.blocked).toBeDefined()
    expect(fs.existsSync(path.join(home, ".ragu"))).toBe(false)
  })
})

describe("--rollback", () => {
  /*
   * Review M1: what changes in ~/.nikcli after a rollback must not be ignored because a ~/.ragu migrate made still hides it
   * (rule B). The entries migrate copied go when they are still the same as the ones in ~/.nikcli, and the folder with them
   * when nothing else is in it; one the user changed since stays, and is said. A ~/.ragu migrate did not make (the
   * installer's, with no mark) is not touched.
   */
  test("removes the entries migrate copied, and the folder when nothing else is in it", async () => {
    const { roots, home } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    expect(fs.existsSync(path.join(home, ".ragu", "migrated-from-nikcli.json"))).toBe(true)
    const dry = await Migrate.rollback({ roots, apply: false, deps: quiet })
    expect(dry.home?.status).toBe("copy")
    expect(dry.home?.kept).toEqual([])
    expect(fs.existsSync(path.join(home, ".ragu"))).toBe(true)
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.home?.removed?.sort()).toEqual(["bun.lock", "habits.md", "package.json", "remote-sessions", "themes"])
    expect(fs.existsSync(path.join(home, ".ragu"))).toBe(false)
    expect(fs.existsSync(path.join(home, ".nikcli", "habits.md"))).toBe(true)
  })

  /*
   * Second pass, N3: all or nothing. Ragu reads ~/.ragu and not ~/.nikcli as long as it is there, so a ~/.ragu emptied of its
   * config but still there (ragu's first start had put node_modules in it) would hide the deny rules of ~/.nikcli. What ragu
   * makes again by itself (node_modules, bun.lock, package.json, .gitignore) does not count as something to keep.
   */
  test("what ragu made since (node_modules, a package.json bun rewrote) goes with the folder: nothing is left to hide ~/.nikcli", async () => {
    const { roots, home } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    fs.mkdirSync(path.join(home, ".ragu", "node_modules", "x"), { recursive: true })
    fs.writeFileSync(path.join(home, ".ragu", "node_modules", "x", "index.js"), "1")
    fs.writeFileSync(path.join(home, ".ragu", "package.json"), '{"rewritten":true}')
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.home?.kept).toEqual([])
    expect(fs.existsSync(path.join(home, ".ragu"))).toBe(false)
    expect(fs.existsSync(path.join(home, ".nikcli", "habits.md"))).toBe(true)
  })

  test("an entry changed since: nothing is removed, ~/.ragu stays whole, and it is said that ragu reads it", async () => {
    const { roots, home } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    fs.writeFileSync(path.join(home, ".ragu", "habits.md"), "- changed after")
    const before = tree(path.join(home, ".ragu"))
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.home?.kept).toEqual(["habits.md"])
    expect(back.home?.removed).toEqual([])
    expect(tree(path.join(home, ".ragu"))).toEqual(before)
    expect(back.warnings.join(" ")).toContain("stays")
    expect(back.warnings.join(" ")).toContain("ragu reads")
  })

  test("the dry run already names what would stand in the way", async () => {
    const { roots, home } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    fs.writeFileSync(path.join(home, ".ragu", "habits.md"), "- changed after")
    const dry = await Migrate.rollback({ roots, apply: false, deps: quiet })
    expect(dry.home?.kept).toEqual(["habits.md"])
    expect(dry.home?.removed).toBeUndefined()
  })

  test("something else in it (a bin the installer made): nothing is removed, and it is said", async () => {
    const { roots, home } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    fs.mkdirSync(path.join(home, ".ragu", "bin"))
    fs.writeFileSync(path.join(home, ".ragu", "bin", "ragu.exe"), "x")
    const before = tree(path.join(home, ".ragu"))
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.home?.removed).toEqual([])
    expect(tree(path.join(home, ".ragu"))).toEqual(before)
    expect(back.warnings.join(" ")).toContain("stays")
  })

  test("a ~/.ragu without migrate's mark (the installer's, with its bin) is not touched", async () => {
    const { roots, home } = machine()
    fs.mkdirSync(path.join(home, ".ragu", "bin"), { recursive: true })
    fs.writeFileSync(path.join(home, ".ragu", "bin", "ragu.exe"), "x")
    fs.cpSync(path.join(home, ".nikcli", "themes"), path.join(home, ".ragu", "themes"), { recursive: true })
    const before = tree(path.join(home, ".ragu"))
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.home).toBeUndefined()
    expect(tree(path.join(home, ".ragu"))).toEqual(before)
    // Not silent: ragu keeps reading this folder and not ~/.nikcli.
    expect(back.warnings.join(" ")).toContain("stays")
  })
})
