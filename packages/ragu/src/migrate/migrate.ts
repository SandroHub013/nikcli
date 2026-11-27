import { Database } from "bun:sqlite"
import fs from "fs"
import os from "os"
import path from "path"
import { MigrateHome } from "./home"
import { MigrateLeftovers } from "./leftovers"
import { MigrateSettings } from "./settings"

/**
 * `ragu migrate`: renames a user's nikcli folders (data, cache, config, state) to ragu, once. Until it runs,
 * rule B (`@ragu/util/app-folder`) reads the nikcli ones; nothing else ever moves them.
 *
 * - A dry run by default: it says what it would move and changes nothing. `--apply` moves.
 * - Before moving: nothing may have them open or be able to make them again. A nikcli, ragu, ADE or ADE Test
 *   program running (by the name of its executable), a service whose registered pid is alive, or (macOS,
 *   Linux) a process holding nikcli.db, stops it; so does not being able to tell. On Windows a folder with an
 *   open file cannot be renamed, and the rename is the last lock check. The check runs again right before
 *   every rename. Then nikcli.db's WAL is checkpointed into the database (a read open in another connection
 *   makes that fail, and stops it), and auth.json and the small configs are copied to `migrate-backup-<time>`
 *   in the data folder, which is ragu once it has moved.
 * - Each folder is renamed inside its own parent, so on the same volume: a rename, never a copy (the data
 *   folder is gigabytes). Each carries migrate's mark (`MARK`), written before its rename, so a folder moved
 *   by a run that died halfway is still found by `--rollback`. A rename that fails undoes the ones before it;
 *   a rename back that fails too is said, folder by folder, and that folder stays moved with its mark.
 * - A folder that has both names is left alone and reported: which one is right is the user's call.
 * - The database file is renamed too: `nikcli.db` (and its `-wal` and `-shm`) to `ragu.db`, inside the data folder
 *   wherever that is by then, after the folders and under the same checks; a mark (`DB_MARK`) makes `--rollback`
 *   rename back only a file this migrate renamed. Both names there: left alone and said. Ragu reads `ragu.db`
 *   if it exists, else `nikcli.db` (`Database.path`).
 * - `~/.nikcli` is copied to `~/.ragu` (`MigrateHome`), after the renames, never moved: its `bin/` is the installed
 *   CLI on the PATH, and the installer puts the new one in `~/.ragu/bin` (copying the same entries first).
 *   `--rollback` leaves `~/.ragu` alone: it is a copy, and ragu reads it.
 *
 * Undo: `ragu migrate --rollback` (a dry run) and `ragu migrate --rollback --apply` rename back every folder
 * migrate moved, found by its mark; a ragu folder without it is not touched.
 */
export namespace Migrate {
  export type Kind = "data" | "cache" | "config" | "state"
  export const KINDS: readonly Kind[] = ["data", "cache", "config", "state"]

  /** The parent of each folder: where `nikcli` and `ragu` sit side by side. */
  export type Roots = Record<Kind, string> & {
    /** The user's home: `~/.nikcli` is copied to `~/.ragu` there. */
    readonly home?: string
    /** Other folders the user's own global config files are in (`--also`): `nikcli.json` is copied to `ragu.json` there too. */
    readonly extra?: string[]
  }

  export type Status = "move" | "done" | "both" | "none" | "unmarked"
  /** What a rename moves: one of the folders, or a file of the database (`nikcli.db`, `-wal`, `-shm`). */
  export type MoveKind = Kind | "db"
  export interface Move {
    readonly kind: MoveKind
    readonly from: string
    readonly to: string
  }
  /** The database file of the data folder: `nikcli.db` becomes `ragu.db` (its `-wal` and `-shm` go with it). */
  export interface DbStep {
    readonly kind: "db"
    readonly from: string
    readonly to: string
    readonly status: Status
  }
  export interface Step extends Move {
    readonly kind: Kind
    readonly status: Status
    /**
     * `--rollback` with both names: the nikcli folder holds only empty folders or files newer than the
     * migrate, so a program without rule B made it after. Said, never merged or deleted.
     */
    readonly fresh?: boolean
  }

  export interface Blocked {
    readonly reason: string
    readonly pids?: number[]
    readonly path?: string
  }

  export interface Report {
    readonly steps: Step[]
    /** The database file, inside the data folder (a step apart: it is a file, and it is renamed after the folders). */
    readonly database?: DbStep
    /** `~/.nikcli` to `~/.ragu`: a copy, after the renames; a step apart because it is not a rename. */
    readonly home?: MigrateHome.Plan
    /** The user's own global `nikcli.json(c)` files and their `ragu.json(c)` copies: a copy, checked, after the renames. */
    readonly settings?: MigrateSettings.Step[]
    /** The nikcli folders that sit beside a ragu one: left alone, and said whether they can go (never deleted here). */
    readonly leftovers?: MigrateLeftovers.Leftover[]
    readonly applied: boolean
    /** The folders and the database under their new name when it returned; after a stop, those it could not put back. */
    readonly moved: MoveKind[]
    readonly blocked?: Blocked
    /** The renames back that failed after a stop: each folder stays moved, with its mark. */
    readonly stuck?: { readonly path: string; readonly reason: string }[]
    readonly backup?: string
    readonly warnings: string[]
  }

  export interface Process {
    readonly pid: number
    readonly name: string
  }

  export interface Deps {
    /** Processes other than this one holding one of `files` open; `undefined` when it cannot tell. */
    livePids(files: string[]): Promise<number[] | undefined>
    /** Every running process; `undefined` when they cannot be listed. */
    processes(): Promise<Process[] | undefined>
    rename(from: string, to: string): Promise<void>
    /** Copies a file or a folder with all it holds (`~/.nikcli` entries to `~/.ragu`). */
    copyDir(from: string, to: string): Promise<void>
    /** Copies one file (`nikcli.json` to `ragu.json`). */
    copyFile(from: string, to: string): Promise<void>
    isAlive(pid: number): boolean
    now(): Date
  }

  /** The mark migrate leaves in each folder it moves, so `--rollback` moves back only those. */
  export const MARK = "migrated-from-nikcli.json"
  /** The same for the database, in the data folder: `--rollback` renames back only a `ragu.db` that has it. */
  export const DB_MARK = "migrated-db-from-nikcli.json"
  const DB_SUFFIXES = ["", "-wal", "-shm"] as const
  /** The programs that read or write these folders: running, they stop `--apply`. */
  export const PROGRAMS = /^(?:nikcli|ragu|ade-desktop|ade-test)(?:\.exe)?$/i
  /** Said on every run: these versions do not know the ragu folders. */
  export const OLD_PROGRAMS =
    "nikcli up to 1.431.0 (fork.13) and ADE up to 0.13.0 do not know the ragu folders: started after migrate, " +
    "they make new empty nikcli folders and you look signed out with no sessions. After migrate use only ragu " +
    "and an ADE newer than 0.13.0."
  const OLD = "nikcli"
  const NEW = "ragu"
  /** A config file bigger than this is not a small config: it is not backed up. */
  const SMALL = 1024 * 1024

  /** Where the folders are, as `@ragu/util/global` works them out. */
  export function roots(
    env: Record<string, string | undefined> = process.env,
    platform: NodeJS.Platform = process.platform,
    home: string = os.homedir(),
  ): Roots {
    if (platform === "win32") {
      const local = env["LOCALAPPDATA"] || path.join(home, "AppData", "Local")
      return {
        data: local,
        cache: path.join(local, "Cache"),
        config: env["APPDATA"] || path.join(home, "AppData", "Roaming"),
        state: path.join(local, "State"),
        home,
      }
    }
    return {
      data: env["XDG_DATA_HOME"] || path.join(home, ".local", "share"),
      cache: env["XDG_CACHE_HOME"] || path.join(home, ".cache"),
      config: env["XDG_CONFIG_HOME"] || path.join(home, ".config"),
      state: env["XDG_STATE_HOME"] || path.join(home, ".local", "state"),
      home,
    }
  }

  const exists = (file: string) => fs.existsSync(file)
  const message = (error: unknown) => {
    const code = (error as NodeJS.ErrnoException).code
    const text = error instanceof Error ? error.message : String(error)
    return code && !text.includes(code) ? `${text} (${code})` : text
  }

  function forward(roots: Roots): Step[] {
    return KINDS.map((kind) => {
      const from = path.join(roots[kind], OLD)
      const to = path.join(roots[kind], NEW)
      const status: Status = exists(from) ? (exists(to) ? "both" : "move") : exists(to) ? "done" : "none"
      return { kind, from, to, status }
    })
  }

  function backward(roots: Roots): Step[] {
    return KINDS.map((kind) => {
      const from = path.join(roots[kind], NEW)
      const to = path.join(roots[kind], OLD)
      if (!exists(from)) return { kind, from, to, status: exists(to) ? "done" : "none" }
      if (exists(to)) return { kind, from, to, status: "both", fresh: fresh(to, path.join(from, MARK)) }
      return { kind, from, to, status: exists(path.join(from, MARK)) ? "move" : "unmarked" }
    })
  }

  /**
   * The database of the data folder as `--apply` finds it: `nikcli.db` where the data folder is now (the nikcli
   * folder when that one is still to move, else the ragu one), to `ragu.db` in the ragu one.
   */
  function databaseForward(steps: Step[]): DbStep {
    const data = steps.find((step) => step.kind === "data")!
    const dir = data.status === "move" ? data.from : data.to
    const from = path.join(dir, "nikcli.db")
    const to = path.join(data.to, "ragu.db")
    // A -wal or -shm of the target name belongs to some other database: SQLite would pair it with the renamed file (review M2).
    const target = exists(path.join(dir, "ragu.db"))
    const status: Status = exists(from) ? (target || leftoverOf(dir, "ragu.db") ? "both" : "move") : target ? "done" : "none"
    return { kind: "db", from, to, status }
  }

  /** Whether `dir` has a `-wal` or `-shm` named for `db`. */
  const leftoverOf = (dir: string, db: string) => DB_SUFFIXES.some((suffix) => suffix !== "" && exists(path.join(dir, db + suffix)))

  /** `--rollback`: `ragu.db` back to `nikcli.db`, in the ragu data folder, when this migrate renamed it (its mark). */
  function databaseBackward(steps: Step[]): DbStep {
    const data = steps.find((step) => step.kind === "data")!
    const from = path.join(data.from, "ragu.db")
    const to = path.join(data.from, "nikcli.db")
    if (!exists(from)) return { kind: "db", from, to, status: exists(to) ? "done" : "none" }
    if (exists(to) || leftoverOf(data.from, "nikcli.db")) return { kind: "db", from, to, status: "both" }
    return { kind: "db", from, to, status: exists(path.join(data.from, DB_MARK)) ? "move" : "unmarked" }
  }

  /** The renames of the database files that are there (after the checkpoint the `-wal` and `-shm` are usually gone). */
  function databaseMoves(step: DbStep, back: boolean): Move[] {
    const [fromName, toName] = back ? ["ragu.db", "nikcli.db"] : ["nikcli.db", "ragu.db"]
    const now = path.dirname(step.from)
    const toDir = path.dirname(step.to)
    // Forward, they are renamed after the data folder: from the folder it will be in then. Back, before it.
    const fromDir = back ? now : toDir
    return DB_SUFFIXES.filter((suffix) => exists(path.join(now, fromName + suffix))).map((suffix) => ({
      kind: "db" as const,
      from: path.join(fromDir, fromName + suffix),
      to: path.join(toDir, toName + suffix),
    }))
  }

  /** `dir` holds only folders and files no older than the migrate that left `mark`. */
  function fresh(dir: string, mark: string): boolean {
    let at: number
    try {
      at = Date.parse(JSON.parse(fs.readFileSync(mark, "utf8")).at)
    } catch {
      return false
    }
    if (!Number.isFinite(at)) return false
    for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (entry.isDirectory()) continue
      if (fs.statSync(path.join(entry.parentPath, entry.name)).mtimeMs < at) return false
    }
    return true
  }

  function defaults(): Deps {
    return {
      livePids: async (files) => openers(files),
      processes: async () => listProcesses(),
      rename: (from, to) => fs.promises.rename(from, to),
      copyDir: (from, to) => fs.promises.cp(from, to, { recursive: true, errorOnExist: true }),
      copyFile: (from, to) => fs.promises.copyFile(from, to, fs.constants.COPYFILE_EXCL),
      isAlive: (pid) => {
        try {
          process.kill(pid, 0)
          return true
        } catch (error) {
          return (error as NodeJS.ErrnoException).code === "EPERM"
        }
      },
      now: () => new Date(),
    }
  }

  /** `tasklist` on Windows, `ps` elsewhere; `undefined` when neither answers. */
  function listProcesses(): Process[] | undefined {
    try {
      if (process.platform === "win32") {
        const run = Bun.spawnSync(["tasklist", "/fo", "csv", "/nh"], { stderr: "ignore" })
        if (run.exitCode !== 0) return undefined
        return run.stdout
          .toString()
          .split(/\r?\n/)
          .flatMap((line) => {
            const cells = line.match(/"([^"]*)"/g)?.map((cell) => cell.slice(1, -1))
            const pid = Number(cells?.[1])
            return cells && Number.isInteger(pid) ? [{ pid, name: cells[0]! }] : []
          })
      }
      const run = Bun.spawnSync(["ps", "-A", "-o", "pid=,comm="], { stderr: "ignore" })
      if (run.exitCode !== 0) return undefined
      return run.stdout
        .toString()
        .split("\n")
        .flatMap((line) => {
          const found = line.trim().match(/^(\d+)\s+(.+)$/)
          return found ? [{ pid: Number(found[1]), name: path.basename(found[2]!) }] : []
        })
    } catch {
      return undefined
    }
  }

  /**
   * Who holds `files` open: `lsof` when it answers, else `/proc`; `undefined` when neither can tell. `lsof`
   * exits 1 both when nobody holds them and on some errors: only an empty answer with 1 counts as nobody.
   */
  export function openersFrom(
    files: string[],
    ask: { lsof(files: string[]): { code: number; out: string } | undefined; proc(files: string[]): number[] | undefined },
  ): number[] | undefined {
    const lsof = ask.lsof(files)
    if (lsof && (lsof.code === 0 || lsof.code === 1)) {
      const pids = lsof.out.split(/\s+/).filter(Boolean).map(Number)
      if (lsof.code === 0 || pids.length === 0) return pids.filter((pid) => pid !== process.pid)
    }
    return ask.proc(files)
  }

  /** On Windows nobody is asked: a folder with an open file cannot be renamed there, and the rename says it. */
  function openers(files: string[]): number[] | undefined {
    const present = files.filter(exists)
    if (process.platform === "win32" || present.length === 0) return []
    return openersFrom(present, {
      lsof: (files) => {
        try {
          const run = Bun.spawnSync(["lsof", "-t", "--", ...files], { stderr: "ignore" })
          return { code: run.exitCode ?? -1, out: run.stdout.toString() }
        } catch {
          return undefined
        }
      },
      proc: (files) => {
        if (!exists("/proc/self/fd")) return undefined
        const wanted = new Set(files.map((file) => fs.realpathSync(file)))
        const pids: number[] = []
        for (const entry of fs.readdirSync("/proc")) {
          const pid = Number(entry)
          if (!Number.isInteger(pid) || pid === process.pid) continue
          try {
            for (const fd of fs.readdirSync(`/proc/${pid}/fd`))
              if (wanted.has(fs.readlinkSync(`/proc/${pid}/fd/${fd}`))) {
                pids.push(pid)
                break
              }
          } catch {
            // A process gone or not ours to read.
          }
        }
        return pids
      },
    })
  }

  /** Services registered in the state folder (`service*.json`) whose pid is alive. */
  function liveServices(stateDir: string, deps: Deps): number[] {
    if (!exists(stateDir)) return []
    const pids: number[] = []
    for (const name of fs.readdirSync(stateDir)) {
      if (!/^service.*\.json$/.test(name)) continue
      try {
        const pid = JSON.parse(fs.readFileSync(path.join(stateDir, name), "utf8"))?.pid
        if (Number.isInteger(pid) && deps.isAlive(pid)) pids.push(pid)
      } catch {
        // Not a registration.
      }
    }
    return pids
  }

  /** Moves nikcli's WAL into the database; `undefined` when done, the reason when another connection holds it. */
  function checkpoint(file: string): string | undefined {
    if (!exists(file)) return undefined
    const db = new Database(file)
    try {
      db.exec("PRAGMA busy_timeout=0")
      const row = db.query("PRAGMA wal_checkpoint(TRUNCATE)").get() as { busy: number } | null
      if (row && row.busy !== 0) return `${file} is in use (a read or a write is open in another connection)`
      return undefined
    } catch (error) {
      return `${file}: ${message(error)}`
    } finally {
      db.close()
    }
  }

  /**
   * auth.json and the small configs, to `migrate-backup-<time>` in the data folder that is ragu after the run:
   * written into the nikcli one when that is the one moving, so it travels with it.
   */
  function backup(roots: Roots, steps: Step[], now: Date): string {
    const data = steps.find((step) => step.kind === "data")!
    const name = `migrate-backup-${now.toISOString().replace(/[:.]/g, "-")}`
    const dir = path.join(data.status === "move" ? data.from : data.to, name)
    const copy = (from: string, kind: Kind) => {
      fs.mkdirSync(path.join(dir, kind), { recursive: true })
      fs.copyFileSync(from, path.join(dir, kind, path.basename(from)))
    }
    const auth = path.join(roots.data, OLD, "auth.json")
    if (exists(auth)) copy(auth, "data")
    const config = path.join(roots.config, OLD)
    for (const name of exists(config) ? fs.readdirSync(config) : []) {
      const file = path.join(config, name)
      if (/\.jsonc?$/.test(name) && fs.statSync(file).isFile() && fs.statSync(file).size <= SMALL) copy(file, "config")
    }
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, "migrate.json"), JSON.stringify({ at: now.toISOString(), steps }, null, 2))
    return name
  }

  /**
   * Renames `steps` in order, checking again right before each. On a stop or a failed rename, renames the
   * ones before it back, and says which could not be.
   */
  async function renameAll(
    steps: Move[],
    deps: Deps,
    hooks: {
      check(): Promise<Blocked | undefined>
      /** Before a rename. */
      prepare?(step: Move): void
      /** After a rename that did not happen, or was undone. */
      unprepare?(step: Move): void
    },
  ) {
    const done: Move[] = []
    const stop = async (blocked: Blocked) => {
      const stuck: { path: string; reason: string }[] = []
      for (const back of done.toReversed()) {
        try {
          await deps.rename(back.to, back.from)
          done.splice(done.indexOf(back), 1)
          hooks.unprepare?.(back)
        } catch (error) {
          stuck.push({ path: back.to, reason: message(error) })
        }
      }
      return { blocked, moved: done, stuck }
    }
    for (const step of steps) {
      const blocked = await hooks.check()
      if (blocked) return stop(blocked)
      try {
        hooks.prepare?.(step)
        await deps.rename(step.from, step.to)
        done.push(step)
      } catch (error) {
        if (!exists(step.to)) hooks.unprepare?.(step)
        return stop({ reason: `${step.from} could not be renamed: ${message(error)}`, path: step.from })
      }
    }
    return { blocked: undefined, moved: done, stuck: [] }
  }

  /** The database files wherever they may be: in either data folder, under either name. */
  function databaseFiles(roots: Roots) {
    const names = [path.join(OLD, "nikcli.db"), path.join(NEW, "nikcli.db"), path.join(NEW, "ragu.db")]
    return names.flatMap((name) => DB_SUFFIXES.map((suffix) => path.join(roots.data, name) + suffix))
  }

  /** What stops `--apply`: a program running, a live service, a process holding the db, or not knowing. */
  function liveCheck(roots: Roots, deps: Deps) {
    return async (): Promise<Blocked | undefined> => {
      const services = liveServices(path.join(roots.state, OLD), deps).concat(liveServices(path.join(roots.state, NEW), deps))
      if (services.length > 0) return { reason: "a ragu service is running: stop it (ragu service stop), and close ADE", pids: services }
      const all = await deps.processes()
      if (!all) return { reason: "cannot tell which programs are running (the process list did not answer)" }
      const running = all.filter((proc) => proc.pid !== process.pid && PROGRAMS.test(proc.name))
      if (running.length > 0)
        return {
          reason: `close these first, they read and write the folders: ${running.map((proc) => `${proc.name} (${proc.pid})`).join(", ")}`,
          pids: running.map((proc) => proc.pid),
        }
      const holders = await deps.livePids(databaseFiles(roots))
      if (!holders) return { reason: "cannot tell whether the database is open (lsof did not answer and there is no /proc)" }
      if (holders.length > 0) return { reason: "the database (nikcli.db or ragu.db) is open in another process: close ragu, nikcli and ADE", pids: holders }
      return undefined
    }
  }

  /** The folders that may hold the user's own config files, where they are now and where they will be after the run. */
  function settingsPlaces(roots: Roots, steps: Step[]): MigrateSettings.Place[] {
    const config = steps.find((step) => step.kind === "config")!
    const places: MigrateSettings.Place[] = [{ now: config.status === "move" ? config.from : config.to, final: config.to }]
    if (roots.home) {
      places.push({ now: roots.home, final: roots.home })
      places.push({ now: path.join(roots.home, ".ragu"), final: path.join(roots.home, ".ragu") })
    }
    for (const dir of roots.extra ?? []) places.push({ now: dir, final: dir })
    return places
  }

  const kinds = (steps: Move[]) => [...new Set(steps.map((step) => step.kind))]

  export async function run(input: { roots: Roots; apply: boolean; deps?: Partial<Deps> }): Promise<Report> {
    const deps = { ...defaults(), ...input.deps }
    const warnings = [OLD_PROGRAMS]
    const steps = forward(input.roots)
    const database = databaseForward(steps)
    const home = input.roots.home ? MigrateHome.plan(input.roots.home) : undefined
    const homeTodo = home?.status === "copy" || home?.status === "merge"
    const moves = steps.filter((step) => step.status === "move")
    const places = settingsPlaces(input.roots, steps)
    // The nikcli.json the copy of ~/.nikcli is about to bring into ~/.ragu is not there yet to be seen: said all the same (review L6).
    const coming = (home?.entries ?? [])
      .filter((name) => name === "nikcli.json" || name === "nikcli.jsonc")
      .filter((name) => input.roots.home && !exists(path.join(input.roots.home, ".ragu", name.replace("nikcli", "ragu"))))
      .map((name): MigrateSettings.Step => ({
        kind: "settings",
        from: path.join(input.roots.home!, ".ragu", name),
        to: path.join(input.roots.home!, ".ragu", name.replace("nikcli", "ragu")),
        status: "copy",
      }))
    const settings = [...MigrateSettings.plan(places), ...coming]
    const settingsTodo = settings.some((step) => step.status === "copy")
    // What every return carries: the plan of the steps that are not renames.
    const leftovers = MigrateLeftovers.find(steps, deps.now())
    const extras = { ...(home ? { home } : {}), settings, leftovers }
    const check = liveCheck(input.roots, deps)
    const blocked = await check()
    if (blocked) return { steps, database, ...extras, applied: false, moved: [], blocked, warnings }
    if (!input.apply || (moves.length === 0 && database.status !== "move" && !homeTodo && !settingsTodo))
      return { steps, database, ...extras, applied: false, moved: [], warnings }

    const busy = checkpoint(database.from)
    if (busy) return { steps, database, ...extras, applied: false, moved: [], blocked: { reason: busy }, warnings }
    // The backup is of what the folders' rename carries along: with only the database to rename there is none.
    const saved = moves.length > 0 ? backup(input.roots, steps, deps.now()) : undefined
    const dbMark = path.join(path.dirname(database.to), DB_MARK)
    const mark = (step: Move) => (step.kind === "db" ? dbMark : path.join(step.from, MARK))
    const result = await renameAll([...moves, ...(database.status === "move" ? databaseMoves(database, false) : [])], deps, {
      check,
      prepare: (step) => fs.writeFileSync(mark(step), JSON.stringify({ from: step.from, at: deps.now().toISOString() })),
      // The database's mark goes only when no file of it is under the new name (review L2): a -wal that could not be renamed
      // must not take the mark of a ragu.db that is already renamed, or --rollback would call it "unmarked".
      unprepare: (step) => {
        if (step.kind !== "db" || !exists(database.to)) fs.rmSync(mark(step), { force: true })
      },
    })
    const data = steps.find((step) => step.kind === "data")!
    const backupAt = saved
      ? path.join(data.status !== "move" || result.moved.some((moved) => moved.kind === "data") ? data.to : data.from, saved)
      : undefined
    if (result.blocked)
      return {
        steps,
        database,
        ...extras,
        applied: false,
        moved: kinds(result.moved),
        blocked: result.blocked,
        ...(result.stuck.length ? { stuck: result.stuck } : {}),
        ...(backupAt ? { backup: backupAt } : {}),
        warnings,
      }
    // The copy of ~/.nikcli comes last: a rename that failed and was undone leaves no ~/.ragu, and a copy that fails
    // leaves the renames done (they are the user's data, safe) and ~/.ragu not made, so nothing is hidden.
    const copied = home && homeTodo ? await MigrateHome.copy(home, deps.copyDir) : home
    if (copied?.error)
      warnings.push(`${copied.from} was not copied to ${copied.to}: ${copied.error}. ${copied.to} was not made, so ${copied.from} is still the one ragu reads: run migrate again once the cause is gone.`)
    // The config files last: the folders are renamed by now, so they are read where they are, and ~/.ragu is made.
    const copiedSettings = await MigrateSettings.copy(MigrateSettings.plan(settingsPlaces(input.roots, steps).map((place) => ({ now: place.final, final: place.final }))), deps.copyFile)
    for (const step of copiedSettings)
      if (step.error) warnings.push(`${step.from} was not copied to ${step.to}: ${step.error}`)
    return {
      steps,
      database,
      ...(copied ? { home: copied } : {}),
      settings: copiedSettings,
      leftovers,
      applied: true,
      moved: kinds(result.moved),
      ...(backupAt ? { backup: backupAt } : {}),
      warnings,
    }
  }

  export async function rollback(input: { roots: Roots; apply: boolean; deps?: Partial<Deps> }): Promise<Report> {
    const deps = { ...defaults(), ...input.deps }
    const warnings = [OLD_PROGRAMS]
    const steps = backward(input.roots)
    const database = databaseBackward(steps)
    const moves = steps.filter((step) => step.status === "move")
    // The copies migrate made (review M1): the ragu.json files that are still what it copied, and ~/.ragu when it holds only
    // what migrate copied. Seen where the folders are now; looked at again once the config folder is the nikcli one.
    const undoPlaces = (after: boolean): MigrateSettings.Place[] => {
      const config = steps.find((step) => step.kind === "config")!
      // The config folder is the ragu one until it is renamed back. When it is not (no mark, or a nikcli one beside it) the ragu
      // one stays the user's, and its ragu.json with it: only a folder that goes back to nikcli loses its copy.
      const dirs = config.status === "move" ? [after ? config.to : config.from] : []
      const here = input.roots.home
      const list = [...dirs, ...(here ? [here, path.join(here, ".ragu")] : []), ...(input.roots.extra ?? [])]
      return list.map((now) => ({ now, final: now }))
    }
    const settingsUndo = MigrateSettings.undoPlan(undoPlaces(false))
    const homeUndo = input.roots.home ? MigrateHome.undoPlan(input.roots.home) : undefined
    const undoes = { ...(settingsUndo.length ? { settings: settingsUndo } : {}), ...(homeUndo ? { home: homeUndo } : {}) }
    // A ~/.ragu with no mark (the installer's) is not touched, and it is said: ragu reads it and not ~/.nikcli (second pass, N3).
    const oldHome = input.roots.home
    if (oldHome && !homeUndo && exists(path.join(oldHome, ".ragu")) && exists(path.join(oldHome, ".nikcli")))
      warnings.push(
        `${path.join(oldHome, ".ragu")} stays: it has no mark of migrate (the installer made it), and ragu reads it and not ${path.join(oldHome, ".nikcli")}: look at what is only in ${path.join(oldHome, ".nikcli")}`,
      )
    const check = liveCheck(input.roots, deps)
    const blocked = await check()
    if (blocked) return { steps, database, ...undoes, applied: false, moved: [], blocked, warnings }
    if (!input.apply || (moves.length === 0 && database.status !== "move" && !settingsUndo.length && !homeUndo))
      return { steps, database, ...undoes, applied: false, moved: [], warnings }

    // The database goes back first, while its folder is still the ragu one. The marks stay until every folder is
    // back, so a stop leaves each one where a later rollback finds it.
    const busy = database.status === "move" ? checkpoint(database.from) : undefined
    if (busy) return { steps, database, ...undoes, applied: false, moved: [], blocked: { reason: busy }, warnings }
    const result = await renameAll([...(database.status === "move" ? databaseMoves(database, true) : []), ...moves], deps, { check })
    if (result.blocked)
      return {
        steps,
        database,
        ...undoes,
        applied: false,
        moved: kinds(result.moved),
        blocked: result.blocked,
        ...(result.stuck.length ? { stuck: result.stuck } : {}),
        warnings,
      }
    // The folder is the nikcli one again by now when it moved back (review L1): the mark is where it went with it.
    const dataStep = steps.find((step) => step.kind === "data")!
    if (database.status === "move") fs.rmSync(path.join(dataStep.status === "move" ? dataStep.to : dataStep.from, DB_MARK), { force: true })
    // Back under nikcli, the marks go; so does one a run that died left in a folder it never renamed.
    for (const kind of KINDS) {
      const old = path.join(input.roots[kind], OLD)
      if (!exists(path.join(input.roots[kind], NEW))) fs.rmSync(path.join(old, MARK), { force: true })
    }
    // The copies last, once the folders are back: each ragu.json is compared with the nikcli.json beside it.
    const settingsDone = MigrateSettings.undo(MigrateSettings.undoPlan(undoPlaces(true)))
    for (const step of settingsDone) if (step.status === "kept") warnings.push(step.error!)
    const homeNow = input.roots.home ? MigrateHome.undoPlan(input.roots.home) : undefined
    const homeDone = homeNow ? MigrateHome.undo(homeNow) : undefined
    if (homeDone?.kept?.length)
      warnings.push(
        `${homeDone.to} stays, whole: ${homeDone.kept.join(", ")} is not what migrate copied (changed, or made since), and ragu reads ${homeDone.to} and not ${homeDone.from} for as long as it is there: look at it, then delete ${homeDone.to} by hand`,
      )

    return {
      steps,
      database,
      ...(settingsDone.length ? { settings: settingsDone } : {}),
      ...(homeDone ? { home: homeDone } : {}),
      applied: true,
      moved: kinds(result.moved),
      warnings,
    }
  }
}
