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
    return { kind: "home", from, to, status, entries, skipped }
  }

  /** Makes the copy beside, then puts it in place; on any failure the copy beside is removed and `~/.ragu` is not made. */
  export async function copy(plan: Plan, copyDir: (from: string, to: string) => Promise<void>): Promise<Plan> {
    if (plan.status !== "copy" && plan.status !== "merge") return plan
    const beside = path.join(path.dirname(plan.to), `.ragu.copying.${process.pid}`)
    try {
      fs.rmSync(beside, { recursive: true, force: true })
      fs.mkdirSync(beside)
      for (const name of plan.entries) await copyDir(path.join(plan.from, name), path.join(beside, name))
      if (!fs.existsSync(plan.to)) fs.renameSync(beside, plan.to)
      else {
        for (const name of plan.entries) fs.renameSync(path.join(beside, name), path.join(plan.to, name))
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
}
