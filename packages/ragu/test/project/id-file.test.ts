import { preserveTestEnv } from "../helpers/env"
import { removeTestDir } from "../helpers/fs"
import { afterAll, beforeEach, describe, expect, it } from "bun:test"
import { Effect } from "effect"
import fs from "fs/promises"
import os from "os"
import path from "path"

/*
 * N6 (branch ragu/migrate-casa): the file in which ragu keeps a project's id is `.git/ragu-project-id` (not `.git/ragu`: a branch can be called ragu, and
 * git would take the file for that ref, review L3); `.git/nikcli` is read as
 * a fallback, forever, and never deleted (it is inside a user's repo). The id is NOT always recomputed the same when
 * the file is missing (the last test says when), so a repo that has only the old file must keep its id: it is read,
 * and written to `.git/ragu` too, so a later ragu that looks at `ragu` only finds it.
 */
const testHome = await fs.mkdtemp(path.join(os.tmpdir(), "ragu-project-idfile-home-"))
process.env.RAGU_TEST_HOME = testHome
preserveTestEnv(["RAGU_TEST_HOME"])

const { Project } = await import("@/project/project")

function runProject<A, E>(effect: Effect.Effect<A, E, any>) {
  return Effect.runPromise(effect.pipe(Effect.provide(Project.defaultLayer)) as Effect.Effect<A, E, never>)
}

const resolve = (directory: string) =>
  runProject(
    Effect.gen(function* () {
      return yield* (yield* Project.Service).fromDirectory(directory)
    }),
  )

async function repo(origin?: string) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "ragu-project-idfile-"))
  const git = async (...args: string[]) => {
    const process = Bun.spawn(["git", ...args], { cwd: directory, stdout: "pipe", stderr: "pipe" })
    const [code, stderr] = await Promise.all([process.exited, new Response(process.stderr).text()])
    if (code !== 0) throw new Error(stderr)
  }
  await git("init")
  await git("-c", "user.email=test@example.com", "-c", "user.name=Test", "commit", "--allow-empty", "-m", "root")
  if (origin) await git("remote", "add", "origin", origin)
  return { directory, git, file: (name: string) => path.join(directory, ".git", name) }
}

const read = (file: string) => fs.readFile(file, "utf8").catch(() => undefined)
const made: string[] = []
afterAll(async () => {
  const { Database } = await import("@/database/database")
  Database.closeAll()
  for (const dir of [...made, testHome]) await removeTestDir(dir)
})

describe("the project id file", () => {
  beforeEach(async () => {
    const { Database } = await import("@/database/database")
    const { ProjectRepo } = await import("@/project/repo")
    Database.syncDb()
    Effect.runSync(ProjectRepo.clear())
  })

  it("a repo with only the old .git/nikcli keeps its id, which is also written to .git/ragu-project-id; the old file stays", async () => {
    const one = await repo("https://github.com/Acme/Old.git")
    made.push(one.directory)
    await Bun.write(one.file("nikcli"), "legacy-project-id")
    const result = await resolve(one.directory)
    expect(result.project.id).toBe("legacy-project-id")
    expect(await read(one.file("ragu-project-id"))).toBe("legacy-project-id")
    expect(await read(one.file("nikcli"))).toBe("legacy-project-id")
  })

  it(".git/ragu-project-id wins over .git/nikcli when they differ", async () => {
    const one = await repo()
    made.push(one.directory)
    await Bun.write(one.file("nikcli"), "old-id")
    await Bun.write(one.file("ragu-project-id"), "new-id")
    expect((await resolve(one.directory)).project.id).toBe("new-id")
    expect(await read(one.file("nikcli"))).toBe("old-id")
  })

  it("an id made now is written to .git/ragu-project-id, and no .git/nikcli and no .git/ragu is made", async () => {
    const one = await repo("https://github.com/Acme/Fresh.git")
    made.push(one.directory)
    const result = await resolve(one.directory)
    expect(result.project.id).not.toBe("global")
    expect(await read(one.file("ragu-project-id"))).toBe(result.project.id)
    expect(await read(one.file("nikcli"))).toBeUndefined()
    expect(await read(one.file("ragu"))).toBeUndefined()
  })

  it("a branch called ragu is still the branch: git is not told it is the id file (review L3)", async () => {
    const one = await repo("https://github.com/Acme/Branchy.git")
    made.push(one.directory)
    await one.git("branch", "ragu")
    await resolve(one.directory)
    const rev = Bun.spawnSync(["git", "rev-parse", "ragu"], { cwd: one.directory })
    expect(rev.stderr.toString()).not.toContain("ambiguous")
  })

  it("an id file of an earlier build (.git/ragu) is still read", async () => {
    const one = await repo()
    made.push(one.directory)
    await Bun.write(one.file("ragu"), "earlier-build-id")
    expect((await resolve(one.directory)).project.id).toBe("earlier-build-id")
  })

  it("why the old file is kept: with no file, an origin added after the id was cached gives another id", async () => {
    const one = await repo()
    made.push(one.directory)
    const before = (await resolve(one.directory)).project.id
    // Sessions are keyed by `before`, the id of the first commit; the repo then gets an origin.
    await one.git("remote", "add", "origin", "https://github.com/Acme/Later.git")
    await fs.rm(one.file("ragu-project-id"), { force: true })
    await fs.rm(one.file("nikcli"), { force: true })
    const recomputed = (await resolve(one.directory)).project.id
    expect(recomputed).not.toBe(before)
  })
})
