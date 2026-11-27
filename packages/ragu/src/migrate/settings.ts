import fs from "fs"
import path from "path"
import { parse as parseJsonc, type ParseError } from "jsonc-parser"

/**
 * The user's own global config files, for `ragu migrate`: `nikcli.json(c)` becomes `ragu.json(c)` in the global
 * config folder, in the home folder, in `~/.ragu` and in any folder named with `--also`.
 *
 * A copy, checked, and the old file stays: ragu reads `ragu.json` first (rule B, `@ragu/util/app-folder`), so the old
 * one is ignored from then on, and it is said. The check is that the copy has the same bytes and that both parse to
 * the same settings. Nothing in a project's own repo is touched (those files are read under both names, forever).
 * The report names files; it never holds what they say.
 */
export namespace MigrateSettings {
  /** `copy`: to be made; `done`: made; `ignored`: a ragu config is there already, so the nikcli one is not read. */
  export type Status = "copy" | "done" | "ignored" | "removed" | "kept"

  export interface Step {
    readonly kind: "settings"
    readonly from: string
    readonly to: string
    readonly status: Status
    /** Why the copy was not made, or was made and removed; the old file is as it was. */
    readonly error?: string
  }

  /** Where a folder is now, and where it will be once the run has renamed it (the same, for most). */
  export interface Place {
    readonly now: string
    readonly final: string
  }

  const exists = (file: string) => fs.existsSync(file)

  export function plan(places: readonly Place[]): Step[] {
    const steps: Step[] = []
    const seen = new Set<string>()
    for (const place of places) {
      if (seen.has(place.now) || !exists(place.now)) continue
      seen.add(place.now)
      const ragu = exists(path.join(place.now, "ragu.json")) || exists(path.join(place.now, "ragu.jsonc"))
      for (const ext of [".json", ".jsonc"]) {
        const from = path.join(place.now, `nikcli${ext}`)
        if (!exists(from)) continue
        steps.push({
          kind: "settings",
          from,
          to: path.join(place.final, `ragu${ext}`),
          status: ragu ? "ignored" : "copy",
        })
      }
    }
    return steps
  }

  function settings(text: string): { value: unknown; ok: boolean } {
    const errors: ParseError[] = []
    const value = parseJsonc(text, errors, { allowTrailingComma: true })
    return { value, ok: errors.length === 0 }
  }

  /**
   * Makes each `copy` step. `from` is where the file is by now (the folders are renamed first): the step's `to` is
   * in the folder it is in then. A copy that does not read back the same is removed.
   */
  export async function copy(steps: Step[], copyFile: (from: string, to: string) => Promise<void>): Promise<Step[]> {
    const out: Step[] = []
    for (const step of steps) {
      if (step.status !== "copy") {
        out.push(step)
        continue
      }
      out.push(await one(step, copyFile))
    }
    return out
  }

  async function one(step: Step, copyFile: (from: string, to: string) => Promise<void>): Promise<Step> {
    const fail = (error: string): Step => ({ ...step, error })
    // Only a file made here is ever removed here: a ragu.json that was there before is the user's.
    let made = false
    try {
      const text = fs.readFileSync(step.from, "utf8")
      const old = settings(text)
      if (!old.ok) return fail(`${step.from} is not valid JSONC: not copied (ragu could not load it as nikcli.json either)`)
      if (exists(step.to)) return { ...step, status: "ignored" }
      await copyFile(step.from, step.to)
      made = true
      const now = fs.readFileSync(step.to, "utf8")
      const same = now === text && JSON.stringify(settings(now).value) === JSON.stringify(old.value)
      if (!same) {
        fs.rmSync(step.to, { force: true })
        return fail(`${step.to} did not read back the same as ${step.from}: the copy is not the same, it was removed`)
      }
      return { ...step, status: "done" }
    } catch (error) {
      if (made) fs.rmSync(step.to, { force: true })
      const code = (error as NodeJS.ErrnoException).code
      const text = error instanceof Error ? error.message : String(error)
      return fail(code && !text.includes(code) ? `${text} (${code})` : text)
    }
  }

  /**
   * `--rollback`: a `ragu.json(c)` beside a `nikcli.json(c)` goes when it has the same bytes, that is when it is still the
   * copy migrate made. One the user changed since stays and is said: it is the one ragu reads. (A copy that stayed would be
   * read by every later ragu, and a rule added to `nikcli.json` after the rollback would be ignored: review M1.)
   */
  export function undoPlan(places: readonly Place[]): Step[] {
    const steps: Step[] = []
    const seen = new Set<string>()
    for (const place of places) {
      if (seen.has(place.now) || !exists(place.now)) continue
      seen.add(place.now)
      for (const ext of [".json", ".jsonc"]) {
        const from = path.join(place.now, `nikcli${ext}`)
        const to = path.join(place.now, `ragu${ext}`)
        if (!exists(from) || !exists(to)) continue
        // Already said by the dry run: the copy that differs is the one `--apply` keeps.
        const same = fs.readFileSync(from).equals(fs.readFileSync(to))
        steps.push(same ? { kind: "settings", from, to, status: "copy" } : { kind: "settings", from, to, status: "kept", error: `${to} differs from ${from} (changed since the copy): kept, it is the one ragu reads` })
      }
    }
    return steps
  }

  export function undo(steps: Step[]): Step[] {
    return steps.map((step) => {
      try {
        if (fs.readFileSync(step.from).equals(fs.readFileSync(step.to))) {
          fs.rmSync(step.to, { force: true })
          return { ...step, status: "removed" as const }
        }
        return { ...step, status: "kept" as const, error: `${step.to} differs from ${step.from} (changed since the copy): kept, it is the one ragu reads` }
      } catch (error) {
        return { ...step, status: "kept" as const, error: error instanceof Error ? error.message : String(error) }
      }
    })
  }
}
