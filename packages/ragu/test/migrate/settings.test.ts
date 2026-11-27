import { afterAll, describe, expect, test } from "bun:test"
import fs from "fs"
import os from "os"
import path from "path"
import { Migrate } from "../../src/migrate/migrate"

/*
 * N5 (branch ragu/migrate-casa): the user's own global config files `nikcli.json(c)` become `ragu.json(c)`: in the
 * global config folder, in the home folder, in ~/.ragu, and in a folder named with --also (the user's Favorites
 * holds one). It is a copy, checked (the bytes are the same and both parse to the same settings); the old file
 * stays, and when a ragu one is there already the old is said to be ignored. Never printed: only names.
 */
const made: string[] = []
afterAll(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true })
})

const CONFIG = '{\n  // my model\n  "model": "openrouter/x",\n  "theme": "mine",\n}\n'

function machine(files: Record<string, string> = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ragu-migrate-settings-")))
  made.push(root)
  const home = path.join(root, "home")
  const roots: Migrate.Roots = {
    data: path.join(root, "Local"),
    cache: path.join(root, "Local", "Cache"),
    config: path.join(root, "Roaming"),
    state: path.join(root, "Local", "State"),
    home,
  }
  const all: Record<string, string> = {
    "Roaming/ragu/nikcli.json": CONFIG,
    "Roaming/ragu/tui.json": "{}",
    "home/nikcli.json": '{"model":"home/x"}',
    ...files,
  }
  for (const [file, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  return { root, home, roots }
}

function tree(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const full = path.join(entry.parentPath, entry.name)
    out[path.relative(dir, full).replaceAll("\\", "/")] = fs.readFileSync(full, "latin1")
  }
  return out
}

const quiet: Partial<Migrate.Deps> = { livePids: async () => [], processes: async () => [] }
const by = (report: Migrate.Report) => Object.fromEntries((report.settings ?? []).map((step) => [path.relative(path.dirname(step.from), step.from) + "@" + path.basename(path.dirname(step.from)), step.status]))

describe("the dry run", () => {
  test("lists each nikcli.json(c) it would copy, in the config folder and the home, and changes nothing", async () => {
    const { root, roots } = machine()
    const before = tree(root)
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    expect(by(report)).toEqual({ "nikcli.json@ragu": "copy", "nikcli.json@home": "copy" })
    expect(report.settings?.map((step) => path.basename(step.to)).sort()).toEqual(["ragu.json", "ragu.json"])
    expect(JSON.stringify(report)).not.toContain("openrouter/x")
    expect(tree(root)).toEqual(before)
  })

  test("a ragu.json (or ragu.jsonc) there already: the old one is ignored, and it is said", async () => {
    const { roots } = machine({ "Roaming/ragu/ragu.jsonc": "{}" })
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    expect(by(report)["nikcli.json@ragu"]).toBe("ignored")
  })

  test("the config folder still named nikcli: the copy is planned into the ragu one it is about to become", async () => {
    const { roots } = machine()
    fs.renameSync(path.join(roots.config, "ragu"), path.join(roots.config, "nikcli"))
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    const step = report.settings!.find((one) => one.from.includes("nikcli" + path.sep + "nikcli.json"))!
    expect(step.to).toBe(path.join(roots.config, "ragu", "ragu.json"))
  })

  test("a folder named by --also is looked at too", async () => {
    const { root, roots } = machine({ "Favorites/nikcli.json": '{"model":"fav/x"}', "Favorites/nikcli.json.bak-20261006": "{}" })
    const report = await Migrate.run({ roots: { ...roots, extra: [path.join(root, "Favorites")] }, apply: false, deps: quiet })
    expect(by(report)["nikcli.json@Favorites"]).toBe("copy")
    // A backup that only starts with the name is not a config file.
    expect(report.settings!.some((step) => step.from.endsWith(".bak-20261006"))).toBe(false)
  })
})

describe("--apply", () => {
  test("copies each to ragu.json(c), byte for byte, and the old one stays", async () => {
    const { roots, home } = machine()
    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(report.blocked).toBeUndefined()
    expect(by(report)).toEqual({ "nikcli.json@ragu": "done", "nikcli.json@home": "done" })
    // The config folder was renamed in the same run: the copy is in the ragu folder.
    expect(fs.readFileSync(path.join(roots.config, "ragu", "ragu.json"), "utf8")).toBe(CONFIG)
    expect(fs.readFileSync(path.join(roots.config, "ragu", "nikcli.json"), "utf8")).toBe(CONFIG)
    expect(fs.readFileSync(path.join(home, "ragu.json"), "utf8")).toBe('{"model":"home/x"}')
    expect(fs.existsSync(path.join(home, "nikcli.json"))).toBe(true)
  })

  test("a .jsonc keeps its extension; the second run changes nothing and says the old is ignored", async () => {
    const { roots, home } = machine({ "home/nikcli.jsonc": '{\n  // c\n  "a": 1\n}' })
    fs.rmSync(path.join(home, "nikcli.json"))
    await Migrate.run({ roots, apply: true, deps: quiet })
    expect(fs.readFileSync(path.join(home, "ragu.jsonc"), "utf8")).toBe('{\n  // c\n  "a": 1\n}')
    expect(fs.existsSync(path.join(home, "ragu.json"))).toBe(false)
    fs.writeFileSync(path.join(home, "ragu.jsonc"), '{"a":2}')
    const again = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(by(again)["nikcli.jsonc@home"]).toBe("ignored")
    expect(fs.readFileSync(path.join(home, "ragu.jsonc"), "utf8")).toBe('{"a":2}')
  })

  test("a file that is not valid JSONC is not copied: ragu could not load it as nikcli.json either, and it is said", async () => {
    const { roots, home } = machine({ "home/nikcli.json": '{"model": ' })
    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    const step = report.settings!.find((one) => one.from === path.join(home, "nikcli.json"))!
    expect(step.status).toBe("copy")
    expect(step.error).toContain("not valid")
    expect(fs.existsSync(path.join(home, "ragu.json"))).toBe(false)
  })

  test("a copy that does not read back the same is removed, and the old one stays", async () => {
    const { roots, home } = machine()
    const report = await Migrate.run({
      roots,
      apply: true,
      deps: { ...quiet, copyFile: async (from, to) => fs.writeFileSync(to, fs.readFileSync(from, "utf8") + " ") },
    })
    const step = report.settings!.find((one) => one.from === path.join(home, "nikcli.json"))!
    expect(step.error).toContain("not the same")
    expect(fs.existsSync(path.join(home, "ragu.json"))).toBe(false)
    expect(fs.existsSync(path.join(home, "nikcli.json"))).toBe(true)
  })

  test("a program running stops it before anything is copied", async () => {
    const { roots, home } = machine()
    const report = await Migrate.run({ roots, apply: true, deps: { ...quiet, processes: async () => [{ pid: 7, name: "ragu.exe" }] } })
    expect(report.blocked).toBeDefined()
    expect(fs.existsSync(path.join(home, "ragu.json"))).toBe(false)
  })
})

describe("the nikcli.json that the copy of ~/.nikcli will bring (review L6)", () => {
  test("the dry run lists it when ~/.ragu is not there yet, and --apply does what it said", async () => {
    const { roots, home } = machine({ "home/.nikcli/nikcli.json": '{"model":"in-old-home"}' })
    const dry = await Migrate.run({ roots, apply: false, deps: quiet })
    const line = dry.settings?.find((step) => step.from === path.join(home, ".ragu", "nikcli.json"))
    expect([line?.to, line?.status]).toEqual([path.join(home, ".ragu", "ragu.json"), "copy"])
    expect(fs.existsSync(path.join(home, ".ragu"))).toBe(false)
    const applied = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(applied.settings?.find((step) => step.from === path.join(home, ".ragu", "nikcli.json"))?.status).toBe("done")
    expect(fs.readFileSync(path.join(home, ".ragu", "ragu.json"), "utf8")).toBe('{"model":"in-old-home"}')
  })
})

describe("--rollback", () => {
  /*
   * Review M1: a ragu.json that --rollback left was read by every later ragu, and a rule the user then added to
   * nikcli.json (a deny, say) was ignored. A copy that is still what migrate made goes; the nikcli.json never moved.
   */
  test("removes the ragu.json copies that are still what migrate made, and the old ones stay", async () => {
    const { roots, home } = machine()
    // The config folder is a nikcli one here: migrate renames it, and the rollback renames it back.
    fs.renameSync(path.join(roots.config, "ragu"), path.join(roots.config, "nikcli"))
    await Migrate.run({ roots, apply: true, deps: quiet })
    const dry = await Migrate.rollback({ roots, apply: false, deps: quiet })
    expect(dry.settings?.every((step) => step.status === "copy")).toBe(true)
    expect(fs.existsSync(path.join(home, "ragu.json"))).toBe(true)
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.settings?.map((step) => step.status).sort()).toEqual(["removed", "removed"])
    expect(fs.existsSync(path.join(home, "ragu.json"))).toBe(false)
    expect(fs.existsSync(path.join(home, "nikcli.json"))).toBe(true)
    // The config folder is the nikcli one again, with its own nikcli.json only.
    expect(fs.existsSync(path.join(roots.config, "nikcli", "ragu.json"))).toBe(false)
    expect(fs.readFileSync(path.join(roots.config, "nikcli", "nikcli.json"), "utf8")).toBe(CONFIG)
  })

  test("the dry run already says which copy it would keep (it differs) and which it would remove", async () => {
    const { roots, home } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    fs.writeFileSync(path.join(home, "ragu.json"), '{"model":"changed-after"}')
    const dry = await Migrate.rollback({ roots, apply: false, deps: quiet })
    const by = Object.fromEntries((dry.settings ?? []).map((step) => [path.basename(path.dirname(step.to)) + "/" + path.basename(step.to), step.status]))
    expect(by[path.basename(home) + "/ragu.json"]).toBe("kept")
    expect(Object.values(by).filter((status) => status === "copy").length).toBe(Object.keys(by).length - 1)
  })

  test("a ragu.json the user changed since is kept, and said", async () => {
    const { roots, home } = machine()
    await Migrate.run({ roots, apply: true, deps: quiet })
    fs.writeFileSync(path.join(home, "ragu.json"), '{"model":"changed-after"}')
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    const step = back.settings!.find((one) => one.to === path.join(home, "ragu.json"))!
    expect(step.status).toBe("kept")
    expect(step.error).toContain("differs")
    expect(fs.readFileSync(path.join(home, "ragu.json"), "utf8")).toBe('{"model":"changed-after"}')
  })
})
