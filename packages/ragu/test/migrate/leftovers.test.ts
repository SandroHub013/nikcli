import { afterAll, describe, expect, test } from "bun:test"
import fs from "fs"
import os from "os"
import path from "path"
import { Migrate } from "../../src/migrate/migrate"

/*
 * The «both» leftovers (branch ragu/migrate-casa): a nikcli folder that sits beside the ragu one. migrate leaves it,
 * as it always did, but now says whether it can go and why; it deletes nothing, ever. The user's data folder is never
 * called deletable. A cache is made again by ragu; a state folder that holds only what the ragu one has already, and
 * a config folder that holds only plugin installs (rebuilt), can go once nothing has written them for a day.
 */
const made: string[] = []
afterAll(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true })
})

const NOW = new Date("2026-11-27T20:00:00.000Z")
const quiet: Partial<Migrate.Deps> = { livePids: async () => [], processes: async () => [], now: () => NOW }

/** A machine like the user's: every folder is ragu already, and cache, state and config also have a nikcli one. */
function machine(files: Record<string, string>, ageHours = 72) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ragu-migrate-left-")))
  made.push(root)
  const roots: Migrate.Roots = {
    data: path.join(root, "Local"),
    cache: path.join(root, "Local", "Cache"),
    config: path.join(root, "Roaming"),
    state: path.join(root, "Local", "State"),
  }
  const all: Record<string, string> = {
    "Local/ragu/storage/a.json": "{}",
    "Local/Cache/ragu/models.json": "{}",
    "Roaming/ragu/ragu.json": "{}",
    "Local/State/ragu/kv.json": "{}",
    ...files,
  }
  const then = new Date(NOW.getTime() - ageHours * 3600_000)
  for (const [file, text] of Object.entries(all)) {
    const full = path.join(root, file)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, text)
    // The file and every folder between it and the nikcli folder are as old: a folder's own time moves when something is
    // made in it.
    if (file.includes("nikcli")) {
      const parts = file.split("/")
      for (let at = parts.indexOf("nikcli") + 1; at <= parts.length; at++) {
        const old = path.join(root, ...parts.slice(0, at))
        fs.utimesSync(old, then, then)
      }
    }
  }
  return { root, roots }
}

function tree(dir: string): string[] {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).map((entry) => path.join(entry.parentPath, entry.name)).sort()
}

const verdicts = (report: Migrate.Report) => Object.fromEntries((report.leftovers ?? []).map((one) => [one.kind, one.verdict]))

describe("a nikcli folder beside the ragu one", () => {
  test("a cache can go; a state folder with only what ragu has can go; plugin installs can go once a day has passed", async () => {
    const { roots } = machine({
      "Local/Cache/nikcli/models.json": "{}",
      "Local/State/nikcli/kv.json": "{}",
      "Roaming/nikcli/node_modules/@nikcli-ai/plugin/index.js": "x",
      "Roaming/nikcli/package.json": "{}",
      "Roaming/nikcli/bun.lock": "x",
      "Roaming/nikcli/.gitignore": "node_modules",
    })
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    expect(verdicts(report)).toEqual({ cache: "can-go", config: "can-go", state: "can-go" })
    for (const one of report.leftovers!) expect([one.kind, one.keptAs]).toEqual([one.kind, path.join(path.dirname(one.path), "ragu")])
  })

  test("written in the last day: check what writes it first, and say when", async () => {
    const { roots } = machine(
      { "Roaming/nikcli/node_modules/x/index.js": "x", "Roaming/nikcli/package.json": "{}" },
      2,
    )
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    const config = report.leftovers!.find((one) => one.kind === "config")!
    expect(config.verdict).toBe("check")
    expect(config.why).toContain("2026-11-27T18:00")
  })

  test("something in it that ragu does not have: check, and the names are said, never what they hold", async () => {
    const { roots } = machine({ "Local/State/nikcli/service.json": '{"secret":"do-not-print"}' })
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    const state = report.leftovers!.find((one) => one.kind === "state")!
    expect(state.verdict).toBe("check")
    expect(state.why).toContain("service.json")
    expect(JSON.stringify(report)).not.toContain("do-not-print")
  })

  test("the data folder is never called deletable", async () => {
    const { roots } = machine({ "Local/nikcli/storage/old.json": "{}" })
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    expect(report.leftovers!.find((one) => one.kind === "data")?.verdict).toBe("check")
  })

  test("no leftover when a nikcli folder is alone (it is to be moved) or absent", async () => {
    const { roots } = machine({})
    expect(((await Migrate.run({ roots, apply: false, deps: quiet })).leftovers ?? []).length).toBe(0)
  })

  test("it deletes nothing, dry run or --apply, and --rollback has none to say", async () => {
    const { root, roots } = machine({
      "Local/Cache/nikcli/models.json": "{}",
      "Roaming/nikcli/package.json": "{}",
    })
    const before = tree(root)
    const dry = await Migrate.run({ roots, apply: false, deps: quiet })
    const applied = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(dry.leftovers!.length).toBeGreaterThan(0)
    expect(applied.leftovers!.length).toBe(dry.leftovers!.length)
    // The renames that could happen did not (both names exist), and the leftovers are where they were.
    for (const file of before) expect([file, fs.existsSync(file)]).toEqual([file, true])
    expect((await Migrate.rollback({ roots, apply: false, deps: quiet })).leftovers).toBeUndefined()
  })
})
