import { Database } from "bun:sqlite"
import { afterAll, describe, expect, test } from "bun:test"
import fs from "fs"
import os from "os"
import path from "path"
import { Migrate } from "../../src/migrate/migrate"

/*
 * N4 (branch ragu/migrate-casa): the database file is `ragu.db`. `migrate --apply` renames `nikcli.db` and its
 * `-wal` and `-shm` inside the data folder, wherever the data folder is by then; it is a rename (the file is
 * gigabytes), after a WAL checkpoint, and `--rollback` puts it back. Both names there: nothing is touched.
 * Every test runs on a fake home under the temp folder: never the user's folders.
 */
const made: string[] = []
afterAll(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true })
})

/** A fake home with the nikcli folders of a Windows machine. */
function home(files: Record<string, string> = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ragu-migrate-db-")))
  made.push(root)
  const roots = {
    data: path.join(root, "Local"),
    cache: path.join(root, "Local", "Cache"),
    config: path.join(root, "Roaming"),
    state: path.join(root, "Local", "State"),
  } satisfies Migrate.Roots
  const all: Record<string, string> = {
    "Local/nikcli/storage/session/a.json": "{}",
    "Local/nikcli/auth.json": '{"openrouter":{"key":"finta"}}',
    "Local/Cache/nikcli/models.json": "{}",
    "Roaming/nikcli/nikcli.json": '{"theme":"x"}',
    "Local/State/nikcli/kv.json": "{}",
    ...files,
  }
  for (const [file, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  return { root, roots }
}

/** Every file under `root` with its content, without the backup. */
function tree(root: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const full = path.join(entry.parentPath, entry.name)
    const name = path.relative(root, full).replaceAll("\\", "/")
    if (!name.includes("migrate-backup-")) out[name] = fs.readFileSync(full, "latin1")
  }
  return out
}

const quiet: Partial<Migrate.Deps> = { livePids: async () => [], processes: async () => [] }

/** A database left in WAL mode with three rows, the way a program closed with a read open leaves it. */
function makeDb(file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const db = new Database(file)
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE t (x); INSERT INTO t VALUES (1), (2)")
  db.exec("PRAGMA wal_autocheckpoint=0; INSERT INTO t VALUES (3)")
  db.close(false)
}

function rows(file: string) {
  const read = new Database(file, { readonly: true })
  try {
    return (read.query("SELECT count(*) AS n FROM t").get() as { n: number }).n
  } finally {
    read.close()
  }
}

/** A machine like the user's: the data folder is ragu already, and the database in it is still nikcli.db. */
function raguFolderWithOldDb() {
  const made = home({ "Local/ragu/storage/x.json": "{}" })
  for (const root of Object.values(made.roots)) fs.rmSync(path.join(root, "nikcli"), { recursive: true, force: true })
  makeDb(path.join(made.roots.data, "ragu", "nikcli.db"))
  return made
}

describe("the database name (nikcli.db becomes ragu.db)", () => {
  test("the dry run says it would rename it, in the folder that is ragu already, and changes nothing", async () => {
    const { root, roots } = raguFolderWithOldDb()
    const before = tree(root)
    const report = await Migrate.run({ roots, apply: false, deps: quiet })
    expect(report.database).toEqual({
      kind: "db",
      from: path.join(roots.data, "ragu", "nikcli.db"),
      to: path.join(roots.data, "ragu", "ragu.db"),
      status: "move",
    })
    expect(tree(root)).toEqual(before)
  })

  test("--apply renames the three files, with the rows of the WAL in the database, and says so", async () => {
    const { roots } = raguFolderWithOldDb()
    const old = path.join(roots.data, "ragu", "nikcli.db")
    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(report.blocked).toBeUndefined()
    expect(report.applied).toBe(true)
    expect(report.moved).toEqual(["db"])
    const now = path.join(roots.data, "ragu", "ragu.db")
    for (const suffix of ["", "-wal", "-shm"]) expect([suffix, fs.existsSync(old + suffix)]).toEqual([suffix, false])
    expect(fs.existsSync(`${now}-wal`) ? fs.statSync(`${now}-wal`).size : 0).toBe(0)
    expect(rows(now)).toBe(3)
    expect(fs.existsSync(path.join(roots.data, "ragu", "migrated-db-from-nikcli.json"))).toBe(true)
  })

  test("with the folders moving too, the database ends as ragu/ragu.db, and a rename that fails puts every folder back", async () => {
    const { root, roots } = home()
    makeDb(path.join(roots.data, "nikcli", "nikcli.db"))
    const before = tree(root)
    const rename = async (from: string, to: string) => {
      if (path.basename(to) === "ragu.db") throw Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" })
      fs.renameSync(from, to)
    }
    const failed = await Migrate.run({ roots, apply: true, deps: { ...quiet, rename } })
    expect(failed.applied).toBe(false)
    expect(failed.blocked?.reason).toContain("EBUSY")
    expect(failed.moved).toEqual([])
    expect(tree(root)).toEqual(before)

    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(report.moved).toEqual(["data", "cache", "config", "state", "db"])
    expect(rows(path.join(roots.data, "ragu", "ragu.db"))).toBe(3)
    expect(fs.existsSync(path.join(roots.data, "ragu", "nikcli.db"))).toBe(false)
  })

  test("both names there: nothing is touched and it is said", async () => {
    const { root, roots } = raguFolderWithOldDb()
    makeDb(path.join(roots.data, "ragu", "ragu.db"))
    const before = tree(root)
    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(report.database?.status).toBe("both")
    expect(report.moved).toEqual([])
    expect(tree(root)).toEqual(before)
  })

  test("ragu.db alone is done; no database at all is none", async () => {
    const { roots } = home({ "Local/ragu/ragu.db": "x" })
    fs.rmSync(path.join(roots.data, "nikcli"), { recursive: true })
    expect((await Migrate.run({ roots, apply: false, deps: quiet })).database?.status).toBe("done")
    fs.rmSync(path.join(roots.data, "ragu", "ragu.db"))
    expect((await Migrate.run({ roots, apply: false, deps: quiet })).database?.status).toBe("none")
  })

  test("a database held open in another connection stops it before the rename", async () => {
    const { root, roots } = raguFolderWithOldDb()
    const old = path.join(roots.data, "ragu", "nikcli.db")
    const before = tree(root)
    const holder = new Database(old)
    holder.exec("BEGIN; SELECT * FROM t")
    try {
      const report = await Migrate.run({ roots, apply: true, deps: quiet })
      expect(report.applied).toBe(false)
      expect(report.moved).toEqual([])
    } finally {
      holder.close(false)
    }
    expect(fs.existsSync(old)).toBe(true)
    expect(fs.existsSync(path.join(roots.data, "ragu", "ragu.db"))).toBe(false)
    expect(Object.keys(tree(root)).sort()).toEqual(Object.keys(before).sort())
  })

  test("--rollback puts the three files back under their old name, and only when migrate renamed them", async () => {
    const { roots } = raguFolderWithOldDb()
    await Migrate.run({ roots, apply: true, deps: quiet })
    const dry = await Migrate.rollback({ roots, apply: false, deps: quiet })
    expect(dry.database?.status).toBe("move")
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.moved).toContain("db")
    expect(rows(path.join(roots.data, "ragu", "nikcli.db"))).toBe(3)
    expect(fs.existsSync(path.join(roots.data, "ragu", "ragu.db"))).toBe(false)
    expect(fs.existsSync(path.join(roots.data, "ragu", "migrated-db-from-nikcli.json"))).toBe(false)

    // A ragu.db that migrate did not rename (no mark) stays where it is. (Reading the rows left a -wal and a -shm: they go
    // with their file, as migrate moves them.)
    for (const suffix of ["-wal", "-shm"]) fs.rmSync(path.join(roots.data, "ragu", "nikcli.db" + suffix), { force: true })
    fs.renameSync(path.join(roots.data, "ragu", "nikcli.db"), path.join(roots.data, "ragu", "ragu.db"))
    const left = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(left.database?.status).toBe("unmarked")
    expect(fs.existsSync(path.join(roots.data, "ragu", "ragu.db"))).toBe(true)
  })
})

/*
 * Review M2: a -wal or -shm left next to the TARGET name belongs to some other database (a ragu.db a dead process left
 * frames for). SQLite pairs a file with the -wal of its name, so renaming nikcli.db to ragu.db would open the
 * foreign frames, and the first checkpoint would write them over the user's database. Treated as both: nothing moves.
 */
describe("a -wal or -shm left next to the target", () => {
  test("ragu.db-wal beside nikcli.db, no ragu.db: both, nothing is touched, and it is said", async () => {
    const { root, roots } = raguFolderWithOldDb()
    fs.writeFileSync(path.join(roots.data, "ragu", "ragu.db-wal"), "frames of another database")
    const before = tree(root)
    const dry = await Migrate.run({ roots, apply: false, deps: quiet })
    expect(dry.database?.status).toBe("both")
    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(report.database?.status).toBe("both")
    expect(report.moved).toEqual([])
    expect(tree(root)).toEqual(before)
    expect(fs.existsSync(path.join(roots.data, "ragu", "ragu.db"))).toBe(false)
  })

  test("the same for ragu.db-shm, and with the data folder still to move", async () => {
    const { root, roots } = home()
    makeDb(path.join(roots.data, "nikcli", "nikcli.db"))
    fs.writeFileSync(path.join(roots.data, "nikcli", "ragu.db-shm"), "x")
    const before = tree(root)
    const report = await Migrate.run({ roots, apply: true, deps: quiet })
    expect(report.database?.status).toBe("both")
    expect(report.moved).not.toContain("db")
    // The folders still move; the database files stay as they were, together.
    expect(fs.existsSync(path.join(roots.data, "ragu", "nikcli.db"))).toBe(true)
    expect(fs.existsSync(path.join(roots.data, "ragu", "ragu.db"))).toBe(false)
    expect(fs.readFileSync(path.join(roots.data, "ragu", "ragu.db-shm"), "utf8")).toBe("x")
    expect(Object.keys(before).length).toBeGreaterThan(0)
  })

  test("--rollback: a nikcli.db-wal beside the name it would go back to is both too", async () => {
    const { roots } = raguFolderWithOldDb()
    await Migrate.run({ roots, apply: true, deps: quiet })
    fs.writeFileSync(path.join(roots.data, "ragu", "nikcli.db-wal"), "frames of another database")
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.database?.status).toBe("both")
    expect(fs.existsSync(path.join(roots.data, "ragu", "ragu.db"))).toBe(true)
    expect(fs.existsSync(path.join(roots.data, "ragu", "nikcli.db"))).toBe(false)
  })
})

/*
 * Review L1: after a full --rollback (the data folder and the database together) the mark of the database was left in the
 * nikcli folder, and a ragu.db made later by ragu itself would have been taken for one migrate renamed.
 */
describe("the mark of the database", () => {
  test("a full rollback leaves no mark behind, so a ragu.db made later is not renamed by a later rollback", async () => {
    const { root, roots } = home()
    makeDb(path.join(roots.data, "nikcli", "nikcli.db"))
    await Migrate.run({ roots, apply: true, deps: quiet })
    expect(fs.existsSync(path.join(roots.data, "ragu", "migrated-db-from-nikcli.json"))).toBe(true)
    const back = await Migrate.rollback({ roots, apply: true, deps: quiet })
    expect(back.moved).toEqual(["db", "data", "cache", "config", "state"])
    expect(rows(path.join(roots.data, "nikcli", "nikcli.db"))).toBe(3)
    const marks = Object.keys(tree(root)).filter((file) => file.includes("migrated-db-from-nikcli"))
    expect(marks).toEqual([])
  })
})
