import { afterEach, describe, expect, test } from "bun:test"
import fs from "fs"
import os from "os"
import path from "path"
import { Database } from "@/database/database"

/*
 * Ragu reads `ragu.db` if it is there, else `nikcli.db` (a data folder `ragu migrate` has not reached yet), and
 * a data folder with neither starts a `ragu.db`. Never a copy: the file is gigabytes.
 */
const saved = { home: process.env.RAGU_TEST_HOME, db: process.env.RAGU_DB }
const made: string[] = []
afterEach(() => {
  if (saved.home === undefined) delete process.env.RAGU_TEST_HOME
  else process.env.RAGU_TEST_HOME = saved.home
  if (saved.db === undefined) delete process.env.RAGU_DB
  else process.env.RAGU_DB = saved.db
  for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function dataWith(...names: string[]) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "ragu-dbname-"))
  made.push(home)
  fs.mkdirSync(path.join(home, "data"), { recursive: true })
  for (const name of names) fs.writeFileSync(path.join(home, "data", name), "")
  process.env.RAGU_TEST_HOME = home
  delete process.env.RAGU_DB
  return path.join(home, "data")
}

describe("Database.path", () => {
  test("a data folder with neither starts ragu.db", () => {
    const data = dataWith()
    expect(Database.path()).toBe(path.join(data, "ragu.db"))
  })

  test("only nikcli.db there: that one, not a new empty ragu.db", () => {
    const data = dataWith("nikcli.db")
    expect(Database.path()).toBe(path.join(data, "nikcli.db"))
  })

  test("ragu.db there, with or without nikcli.db: ragu.db", () => {
    const data = dataWith("ragu.db")
    expect(Database.path()).toBe(path.join(data, "ragu.db"))
    fs.writeFileSync(path.join(data, "nikcli.db"), "")
    expect(Database.path()).toBe(path.join(data, "ragu.db"))
  })

  test("RAGU_DB still decides", () => {
    dataWith("nikcli.db")
    process.env.RAGU_DB = "other.db"
    expect(path.basename(Database.path())).toBe("other.db")
  })
})
