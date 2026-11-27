import fs from "fs"
import path from "path"

/**
 * `~/.nikcli` to `~/.ragu`, for `ragu migrate`. Ragu reads only the ragu folder when both exist (rule B,
 * `@ragu/util/app-folder`), so the copy has to be whole before `~/.ragu` exists: it is made beside, under a name
 * rule B does not know, and renamed to `~/.ragu` at the end. A copy, never a move: a ragu running from
 * `~/.nikcli/bin` keeps running, and the old folder is the user's to delete.
 *
 * Not copied: `bin` (the installer puts the CLI in `~/.ragu/bin` itself) and `node_modules` (ragu installs its
 * plugin again when it is missing: `Config.needsInstall`). What `~/.ragu` has already is kept, so a second run
 * only adds what `~/.nikcli` gained since.
 */
export namespace MigrateHome {
  /** What migrate leaves in `~/.ragu` to say which entries it copied, so `--rollback` removes only those (review M1). */
  export const MARK = "migrated-from-nikcli.json"

  /** Entries of `~/.nikcli` that are not copied. */
  export const SKIPPED = ["bin", "node_modules"] as const

  /** `copy`: `~/.ragu` is to be made; `merge`: it is there and lacks some; `done`: it has all; `none`: nothing to copy. */
  export type Status = "copy" | "merge" | "done" | "none"

  export interface Plan {
    readonly kind: "home"
    readonly from: string
    readonly to: string
    readonly status: Status
    /** Names (never contents) of the entries to copy. */
    readonly entries: string[]
    /** The entries it leaves: `bin` and `node_modules`, when they are there. */
    readonly skipped: string[]
    /** After `--apply`: what was copied. */
    readonly copied?: string[]
    /** After `--apply`: why the copy failed; `~/.ragu` was not made. */
    readonly error?: string
    /**
     * Files (names, at any depth, at most twenty) that are newer in `~/.nikcli` than in `~/.ragu`, or only there, in the
     * entries both have: a nikcli or an ADE of before the rename still writing the old folder (second pass, M3).
     */
    readonly stale?: string[]
    /** After `--rollback --apply`: the entries removed, and those kept because they are no longer what migrate copied. */
    readonly removed?: string[]
    readonly kept?: string[]
  }

  export function plan(home: string): Plan {
    const from = path.join(home, ".nikcli")
    const to = path.join(home, ".ragu")
    if (!fs.existsSync(from)) return { kind: "home", from, to, status: "none", entries: [], skipped: [] }
    const names = fs.readdirSync(from)
    const skipped = names.filter((name) => (SKIPPED as readonly string[]).includes(name))
    const entries = names.filter((name) => !skipped.includes(name) && !fs.existsSync(path.join(to, name)))
    const there = fs.existsSync(to)
    const status: Status = entries.length === 0 ? (there ? "done" : "none") : there ? "merge" : "copy"
    const stale = there ? gained(from, to, names.filter((name) => !skipped.includes(name))) : []
    return { kind: "home", from, to, status, entries, skipped, ...(stale.length ? { stale } : {}) }
  }

  const STALE_LIMIT = 20
  /** Files under `names` in `from` that `to` lacks, or has older (by more than a second: a copy is made after its original). */
  function gained(from: string, to: string, names: string[]): string[] {
    const out: string[] = []
    const walk = (relative: string) => {
      if (out.length >= STALE_LIMIT) return
      const old = path.join(from, relative)
      const now = path.join(to, relative)
      let stat: fs.Stats
      try {
        stat = fs.lstatSync(old)
      } catch {
        return
      }
      if (stat.isDirectory()) {
        if (!fs.existsSync(now)) return void (relative.includes("/") && out.push(relative + "/"))
        for (const name of fs.readdirSync(old)) walk(relative + "/" + name)
        return
      }
      try {
        if (stat.mtimeMs > fs.lstatSync(now).mtimeMs + 1000) out.push(relative)
      } catch {
        out.push(relative)
      }
    }
    for (const name of names) if (fs.existsSync(path.join(to, name))) walk(name)
    return out.map((file) => file.replace(/^\//, ""))
  }

  /** Makes the copy beside, then puts it in place; on any failure the copy beside is removed and `~/.ragu` is not made. */
  export async function copy(plan: Plan, copyDir: (from: string, to: string) => Promise<void>): Promise<Plan> {
    if (plan.status !== "copy" && plan.status !== "merge") return plan
    const beside = path.join(path.dirname(plan.to), `.ragu.copying.${process.pid}`)
    try {
      fs.rmSync(beside, { recursive: true, force: true })
      fs.mkdirSync(beside)
      for (const name of plan.entries) await copyDir(path.join(plan.from, name), path.join(beside, name))
      // The mark goes in with the entries: what this run copied, added to what an earlier run copied.
      const earlier = readMark(path.join(plan.to, MARK))
      fs.writeFileSync(
        path.join(beside, MARK),
        JSON.stringify({ at: new Date().toISOString(), entries: [...new Set([...earlier, ...plan.entries])] }),
      )
      if (!fs.existsSync(plan.to)) fs.renameSync(beside, plan.to)
      else {
        fs.rmSync(path.join(plan.to, MARK), { force: true })
        for (const name of [...plan.entries, MARK]) fs.renameSync(path.join(beside, name), path.join(plan.to, name))
        fs.rmdirSync(beside)
      }
      return { ...plan, copied: plan.entries }
    } catch (error) {
      fs.rmSync(beside, { recursive: true, force: true })
      const code = (error as NodeJS.ErrnoException).code
      const text = error instanceof Error ? error.message : String(error)
      return { ...plan, error: code && !text.includes(code) ? `${text} (${code})` : text }
    }
  }

  function readMark(file: string): string[] {
    try {
      const entries = JSON.parse(fs.readFileSync(file, "utf8")).entries
      return Array.isArray(entries) ? entries.filter((name): name is string => typeof name === "string") : []
    } catch {
      return []
    }
  }

  /** `a` and `b` are the same file, or the same folders holding the same files with the same bytes. */
  function same(a: string, b: string): boolean {
    try {
      const x = fs.lstatSync(a)
      const y = fs.lstatSync(b)
      if (x.isDirectory() !== y.isDirectory()) return false
      if (!x.isDirectory()) return x.size === y.size && fs.readFileSync(a).equals(fs.readFileSync(b))
      const names = fs.readdirSync(a).sort()
      const others = fs.readdirSync(b).sort()
      return (
        names.length === others.length &&
        names.every((name, at) => name === others[at] && same(path.join(a, name), path.join(b, name)))
      )
    } catch {
      return false
    }
  }

  /**
   * `--rollback`: what a migrate copied into `~/.ragu` (named in its mark) goes where it is still the same as the entry in
   * `~/.nikcli`; one changed since stays, and so does the folder with its mark. When nothing else is in the folder, it goes.
   * Without migrate's mark nothing is touched (the installer makes a `~/.ragu` too, with its `bin`). `undefined`: nothing to do.
   */
  export function undoPlan(home: string): Plan | undefined {
    const from = path.join(home, ".nikcli")
    const to = path.join(home, ".ragu")
    if (!fs.existsSync(path.join(to, MARK))) return undefined
    const entries = readMark(path.join(to, MARK)).filter((name) => fs.existsSync(path.join(to, name)))
    const plan: Plan = { kind: "home", from, to, status: "copy", entries, skipped: [] }
    return { ...plan, kept: standingInTheWay(plan) }
  }

  /** What ragu makes again by itself in its home folder (`Config.needsInstall`): not something to keep. */
  const REGENERATED = ["node_modules", "bun.lock", "package.json", ".gitignore"]

  /**
   * All or nothing (second pass, N3): ragu reads `~/.ragu` and not `~/.nikcli` for as long as it is there, so a `~/.ragu` that
   * lost its config and stayed would hide the deny rules of `~/.nikcli`. The folder goes whole when every entry is still what
   * migrate copied, or something ragu makes again. Otherwise nothing is removed, and `kept` says what is in the way.
   */
  /** What would stand in the way of removing `~/.ragu`: the entries that are not what migrate copied, and what else is in it. */
  export function standingInTheWay(plan: Plan): string[] {
    const changed = plan.entries.filter((name) => !REGENERATED.includes(name) && !same(path.join(plan.from, name), path.join(plan.to, name)))
    const other = fs.readdirSync(plan.to).filter((name) => name !== MARK && !plan.entries.includes(name) && !REGENERATED.includes(name))
    return [...changed, ...other]
  }

  export function undo(plan: Plan): Plan {
    const kept = standingInTheWay(plan)
    if (kept.length > 0) return { ...plan, removed: [], kept }
    fs.rmSync(plan.to, { recursive: true, force: true })
    return { ...plan, removed: plan.entries, kept: [] }
  }
}
