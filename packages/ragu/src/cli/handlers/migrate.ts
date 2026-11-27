import { Option } from "effect"
import { EOL } from "os"
import path from "path"
import { Runtime } from "../framework/runtime"
import { Commands } from "../commands"
import { Migrate } from "@/migrate/migrate"

const SAY: Record<Migrate.Status, string> = {
  move: "will move",
  done: "already there",
  both: "both names exist: left alone, choose one by hand",
  none: "nothing there",
  unmarked: "not moved by migrate: left alone",
}

/**
 * The programs running, as the tests set them: only with a test home, so the CLI test does not depend on what
 * runs on the machine that runs it.
 */
function testProcesses(): Partial<Migrate.Deps> {
  const running = process.env.RAGU_TEST_HOME ? process.env.RAGU_TEST_MIGRATE_RUNNING : undefined
  if (running === undefined) return {}
  return { processes: async () => JSON.parse(running) as Migrate.Process[] }
}

export default Runtime.handler(Commands.commands["migrate"], async (input) => {
  const apply = Option.getOrUndefined(input["apply"]) === true
  const back = Option.getOrUndefined(input["rollback"]) === true
  const also = Option.getOrUndefined(input["also"])
  const roots = { ...Migrate.roots(), ...(also ? { extra: also.split(path.delimiter).filter(Boolean) } : {}) }
  const deps = testProcesses()
  const report = back ? await Migrate.rollback({ roots, apply, deps }) : await Migrate.run({ roots, apply, deps })
  // A dry run only says what `--apply` would find: it fails nothing.
  const failed = apply && report.blocked !== undefined
  // A copy that could not be made (home folder, config file) leaves the run incomplete: the renames stay done, and a script
  // that checks the exit code must not take it for finished (review L6).
  const copyFailed = apply && !back && (report.home?.error !== undefined || (report.settings ?? []).some((file) => file.error !== undefined))

  if (Option.getOrUndefined(input["json"])) {
    process.stdout.write(JSON.stringify(report, null, 2) + EOL)
    process.exit(failed || copyFailed ? 1 : 0)
  }

  const out = (line: string) => process.stdout.write(line + EOL)
  out(`ragu migrate${back ? " --rollback" : ""}${apply ? " --apply" : " (dry run)"}`)
  for (const step of report.steps) {
    const say = report.moved.includes(step.kind) ? "moved" : step.status === "move" && apply ? "not moved" : SAY[step.status]
    out(`  ${step.kind.padEnd(7)} ${step.from} → ${step.to}: ${say}`)
    if (step.fresh)
      out(
        `          ${step.to} was made after migrate (only empty folders or newer files), likely by an old nikcli or ADE:` +
          ` check it, move it aside by hand, then run ragu migrate --rollback --apply again`,
      )
  }
  const db = report.database
  if (db && db.status !== "none") {
    const both = "both names exist, or a -wal or -shm of the other name is there: left alone, choose one by hand (a -wal and a -shm always move with their file)"
    const say = report.moved.includes("db") ? "moved" : db.status === "move" && apply ? "not moved" : db.status === "both" ? both : SAY[db.status]
    out(`  ${db.kind.padEnd(7)} ${db.from} → ${db.to}: ${say}`)
  }
  const home = report.home
  if (home && home.status !== "none") {
    const names = home.entries.length ? home.entries.join(", ") : "nothing missing"
    const left = home.skipped.length ? `; not copied: ${home.skipped.join(", ")}` : ""
    if (back) {
      const way = home.kept?.length ? `${apply ? "stays" : "would stay"}, whole (not what migrate copied: ${home.kept.join(", ")})` : undefined
      const done = way ?? (home.removed ? `removed ${home.removed.join(", ") || "nothing"}` : `will remove the copy of ${names}`)
      out(`  ${home.kind.padEnd(7)} ${home.to}: ${done}`)
    } else {
      const say = home.copied ? "copied" : home.error ? "NOT copied" : home.status === "done" ? "already there" : "will copy"
      out(`  ${home.kind.padEnd(7)} ${home.from} → ${home.to}: ${say} (${names}${left})`)
    }
  }
  if (home?.stale?.length)
    out(`  home    CHECK: ${home.stale.join(", ")} is newer in ${home.from} or only there, and ragu reads ${home.to}: something still writes the old folder (nikcli or ADE of before the rename). Close it; migrate copies nothing of this.`)
  for (const file of report.settings ?? []) {
    if (back) {
      out(`  settings ${file.to}: ${file.status === "removed" ? "removed (it was the copy)" : file.status === "kept" ? "KEPT, it changed since the copy: it is the one ragu reads" : "will remove (the copy of nikcli.json)"}`)
      continue
    }
    const say = file.error
      ? "NOT copied"
      : file.status === "done"
        ? "copied"
        : file.status === "ignored"
          ? `ignored: ${path.basename(file.to)} is read, this one is not`
          : "will copy"
    out(`  settings ${file.from} → ${file.to}: ${say}`)
  }
  for (const left of report.leftovers ?? []) {
    out(`  leftover ${left.path} (the ragu one is read): ${left.verdict === "can-go" ? "can go" : "check first"}: ${left.why}`)
  }
  if (report.leftovers?.length) out("note: migrate deletes none of these; delete one by hand when you have looked at it")
  for (const warning of report.warnings) out(`note: ${warning}`)
  if (report.backup)
    out(`  backup of auth.json and the configs: ${report.backup} (it holds secrets: delete it once you have checked)`)
  if (report.blocked) {
    if (!apply) out(`--apply would stop now: ${report.blocked.reason}`)
    else if (report.moved.length === 0) out(`stopped, nothing moved: ${report.blocked.reason}`)
    else {
      out(`stopped: ${report.blocked.reason}`)
      out(`  these folders ARE moved and could not be put back: ${report.moved.join(", ")}`)
      for (const stuck of report.stuck ?? []) out(`    ${stuck.path}: ${stuck.reason}`)
      out(`  ${back ? "run ragu migrate --apply" : "undo with: ragu migrate --rollback --apply"} once the cause is gone`)
    }
    if (report.blocked.pids?.length) out(`  processes: ${report.blocked.pids.join(", ")}`)
    if (failed) process.exit(1)
    return
  }
  const homeTodo = report.home?.status === "copy" || report.home?.status === "merge"
  if (!apply && back && (report.settings?.length || report.home))
    out("--apply removes only the copies migrate made, and keeps any that changed since")
  if (!apply && (report.steps.some((step) => step.status === "move") || report.database?.status === "move" || homeTodo || report.settings?.some((file) => file.status === "copy")))
    out(`run it again with --apply to ${back ? "rename them back" : "move them"}; undo with: ragu migrate --rollback --apply`)
  if (report.applied && !back && copyFailed) {
    out("NOT complete: a copy failed (see the notes above); the folders that were renamed stay renamed. To undo: ragu migrate --rollback --apply")
    process.exit(1)
  }
  if (report.applied && !back) out("done. To undo: ragu migrate --rollback --apply")
})
