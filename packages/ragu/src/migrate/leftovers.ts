import fs from "fs"
import path from "path"
import type { Migrate } from "./migrate"

/**
 * The «both» leftovers of `ragu migrate`: a nikcli folder that sits beside the ragu one. migrate leaves it alone, as it
 * always did (which one is right is the user's call), and now says whether it can go and why. It deletes nothing, ever:
 * the verdict is for the user, who deletes it by hand. The report holds names (never what a file holds) and a time.
 *
 * - the data folder: never `can-go`, it is the user's data;
 * - a cache: `can-go`, ragu makes it again;
 * - state and config: `can-go` only when everything in it is a name the ragu folder has, or (config) a plugin install
 *   that ragu makes again (`node_modules`, `package.json`, `bun.lock`, `.gitignore`), and nothing has written it for a
 *   day. A newer write means a program still writes the old name (a ragu of before the rename, or ADE installing the
 *   plugin): find it first.
 */
export namespace MigrateLeftovers {
  export interface Leftover {
    readonly kind: Migrate.Kind
    readonly path: string
    /** The ragu folder that is read instead. */
    readonly keptAs: string
    readonly verdict: "can-go" | "check"
    readonly why: string
    /** Names, at the top level only. */
    readonly entries: string[]
    /** The newest write at the top level, as an ISO time. */
    readonly newest?: string
  }

  /** What an installed plugin leaves in a config folder: ragu installs it again when it is missing. */
  const PLUGIN_FILES = ["node_modules", "package.json", "bun.lock", ".gitignore"]
  const QUIET_FOR_MS = 24 * 3600_000

  export function find(steps: readonly Migrate.Step[], now: Date): Leftover[] {
    return steps.filter((step) => step.status === "both").map((step) => one(step, now))
  }

  function one(step: Migrate.Step, now: Date): Leftover {
    const entries = fs.readdirSync(step.from)
    const times = [fs.statSync(step.from).mtimeMs, ...entries.map((name) => fs.lstatSync(path.join(step.from, name)).mtimeMs)]
    const latest = Math.max(...times)
    const newest = new Date(latest).toISOString()
    const base = { kind: step.kind, path: step.from, keptAs: step.to, entries, newest }
    if (step.kind === "data")
      return { ...base, verdict: "check", why: "your data folder: ragu reads the ragu one and ignores this one; look at what is only here before you choose" }
    if (step.kind === "cache") return { ...base, verdict: "can-go", why: "a cache: ragu makes it again" }

    const there = new Set(fs.readdirSync(step.to))
    const lacks = entries.filter((name) => !there.has(name) && !(step.kind === "config" && PLUGIN_FILES.includes(name)))
    if (lacks.length > 0)
      return { ...base, verdict: "check", why: `holds ${lacks.join(", ")}, which the ragu folder does not have` }
    if (now.getTime() - latest < QUIET_FOR_MS)
      return {
        ...base,
        verdict: "check",
        why: `written ${newest}: a program still writes it (a ragu of before the rename, or ADE installing the plugin); find it first`,
      }
    const what = step.kind === "config" ? "only plugin installs (ragu makes them again) and what the ragu folder has" : "only what the ragu folder has"
    return { ...base, verdict: "can-go", why: `${what}; not written since ${newest}` }
  }
}
