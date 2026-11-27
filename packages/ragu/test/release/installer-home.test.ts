import { afterAll, describe, expect, test } from "bun:test"
import fs from "fs"
import os from "os"
import path from "path"

/*
 * N1 and N2 (branch ragu/migrate-casa): the installers put ragu in ~/.ragu/bin, and before they make that folder
 * they copy ~/.nikcli to ~/.ragu: ragu reads only the ragu one when both exist (rule B, `preferNew`), so a ~/.ragu
 * that held only `bin` would hide the themes, habits.md, remote sessions and plugin files of the old one.
 * The copy leaves ~/.nikcli as it was (a running ragu.exe is never moved) and leaves `bin` (the installer's own) and
 * `node_modules` (ragu installs the plugin again when it is missing: `Config.needsInstall`).
 * Every test runs on a fake home under the temp folder: never the user's.
 */
const ROOT = path.resolve(import.meta.dir, "../../../..")
const made: string[] = []
afterAll(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true })
})

const OLD_HOME: Record<string, string> = {
  "themes/mine.json": '{"name":"mine"}',
  "habits.md": "- tabs\n",
  "remote-sessions/s1.json": "{}",
  "package.json": '{"dependencies":{"@nikcli-ai/plugin":"1.0.0"}}',
  "bun.lock": "lock",
  ".gitignore": "node_modules",
  "node_modules/@nikcli-ai/plugin/index.js": "module.exports = 1",
  "bin/ragu.exe": "old binary",
}

function fakeHome(files: Record<string, string> = OLD_HOME) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ragu-installer-home-")))
  made.push(home)
  for (const [file, text] of Object.entries(files)) {
    const full = path.join(home, ".nikcli", file)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, text)
  }
  return home
}

/** Every file under `dir`, with its bytes. */
function tree(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const full = path.join(entry.parentPath, entry.name)
    out[path.relative(dir, full).replaceAll("\\", "/")] = fs.readFileSync(full, "latin1")
  }
  return out
}

function cleanEnv(home: string, extra: Record<string, string> = {}) {
  const env: Record<string, string> = { ...(process.env as Record<string, string>) }
  for (const key of Object.keys(env)) if (/^(RAGU_|NIKCLI_|XDG_)/.test(key)) delete env[key]
  return { ...env, HOME: home.replaceAll("\\", "/"), USERPROFILE: home, ...extra }
}

function bashInstall(home: string, extra: Record<string, string> = {}, shim?: string) {
  const binary = path.join(home, "fake-ragu")
  fs.writeFileSync(binary, "new binary")
  const env = cleanEnv(home, extra)
  if (shim) env.PATH = shim + path.delimiter + env.PATH
  const run = Bun.spawnSync(["bash", "./install", "--binary", binary.replaceAll("\\", "/"), "--no-modify-path"], { cwd: ROOT, env })
  return { code: run.exitCode, out: run.stdout.toString() + run.stderr.toString() }
}

const exe = process.platform === "win32" ? "ragu.exe" : "ragu"
const bashIt = process.platform === "win32" && !Bun.which("bash") ? test.skip : test

describe("install (bash)", () => {
  bashIt("copies ~/.nikcli to ~/.ragu before it makes ~/.ragu/bin, and leaves ~/.nikcli as it was", () => {
    const home = fakeHome()
    const before = tree(path.join(home, ".nikcli"))
    const run = bashInstall(home)
    expect([run.code, run.out]).toEqual([0, expect.stringContaining("Installed to")])
    const now = tree(path.join(home, ".ragu"))
    expect(Object.keys(now).sort()).toEqual(
      [".gitignore", "bin/" + exe, "bun.lock", "habits.md", "package.json", "remote-sessions/s1.json", "themes/mine.json"].sort(),
    )
    for (const file of Object.keys(now).filter((file) => !file.startsWith("bin/"))) expect([file, now[file]]).toEqual([file, before[file]])
    expect(tree(path.join(home, ".nikcli"))).toEqual(before)
  })

  bashIt("run again: what is in ~/.ragu is kept, what ~/.nikcli gained since is added", () => {
    const home = fakeHome()
    bashInstall(home)
    fs.writeFileSync(path.join(home, ".ragu", "habits.md"), "- spaces\n")
    fs.mkdirSync(path.join(home, ".nikcli", "plans"))
    fs.writeFileSync(path.join(home, ".nikcli", "plans", "p.md"), "plan")
    const run = bashInstall(home)
    expect(run.code).toBe(0)
    expect(fs.readFileSync(path.join(home, ".ragu", "habits.md"), "utf8")).toBe("- spaces\n")
    expect(fs.readFileSync(path.join(home, ".ragu", "plans", "p.md"), "utf8")).toBe("plan")
  })

  bashIt("a copy that fails stops the install and leaves no ~/.ragu, which would hide ~/.nikcli", () => {
    const home = fakeHome()
    const shim = path.join(home, "shim")
    fs.mkdirSync(shim)
    // The binary is put in place with `cp` too: only the copy of the home folder is under test, so the shim fails
    // only for a folder (`-R`).
    fs.writeFileSync(path.join(shim, "cp"), '#!/bin/sh\nfor a in "$@"; do case "$a" in -R|-r|-a|-Rp|-rp) exit 1;; esac; done\nexec /bin/cp "$@"\n', {
      mode: 0o755,
    })
    const before = tree(path.join(home, ".nikcli"))
    const run = bashInstall(home, {}, shim.replaceAll("\\", "/"))
    expect(run.code).not.toBe(0)
    expect(fs.existsSync(path.join(home, ".ragu"))).toBe(false)
    expect(tree(path.join(home, ".nikcli"))).toEqual(before)
  })

  bashIt("with RAGU_INSTALL_DIR elsewhere, ~/.ragu is not made", () => {
    const home = fakeHome()
    const run = bashInstall(home, { RAGU_INSTALL_DIR: path.join(home, "elsewhere").replaceAll("\\", "/") })
    expect(run.code).toBe(0)
    expect(fs.existsSync(path.join(home, ".ragu"))).toBe(false)
    expect(fs.existsSync(path.join(home, "elsewhere", exe))).toBe(true)
  })

  bashIt("no ~/.nikcli at all: only ~/.ragu/bin", () => {
    const home = fakeHome({})
    const run = bashInstall(home)
    expect(run.code).toBe(0)
    expect(Object.keys(tree(path.join(home, ".ragu")))).toEqual(["bin/" + exe])
  })
})

const winIt = process.platform === "win32" ? test : test.skip

function psInstall(home: string) {
  const stage = path.join(home, "stage", "ragu-code-windows-x64", "bin")
  fs.mkdirSync(stage, { recursive: true })
  fs.copyFileSync(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "where.exe"), path.join(stage, "ragu.exe"))
  const zip = path.join(home, "ragu-code-windows-x64.zip")
  const packed = Bun.spawnSync(
    ["powershell", "-NoProfile", "-NonInteractive", "-Command", `Compress-Archive -Path '${path.join(home, "stage", "ragu-code-windows-x64")}' -DestinationPath '${zip}' -Force`],
    { env: cleanEnv(home) },
  )
  expect(packed.exitCode).toBe(0)
  const run = Bun.spawnSync(["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(ROOT, "install.ps1")], {
    cwd: ROOT,
    env: cleanEnv(home, { RAGU_ARCHIVE: zip, RAGU_NO_PATH: "1" }),
  })
  return { code: run.exitCode, out: run.stdout.toString() + run.stderr.toString() }
}

describe("install.ps1", () => {
  winIt("copies ~\\.nikcli to ~\\.ragu before it makes ~\\.ragu\\bin, and leaves ~\\.nikcli as it was", () => {
    const home = fakeHome()
    const before = tree(path.join(home, ".nikcli"))
    const run = psInstall(home)
    expect([run.code, run.out]).toEqual([0, expect.stringContaining("installed")])
    const now = tree(path.join(home, ".ragu"))
    expect(Object.keys(now).sort()).toEqual(
      [".gitignore", "bin/ragu.exe", "bun.lock", "habits.md", "package.json", "remote-sessions/s1.json", "themes/mine.json"].sort(),
    )
    for (const file of Object.keys(now).filter((file) => !file.startsWith("bin/"))) expect([file, now[file]]).toEqual([file, before[file]])
    expect(tree(path.join(home, ".nikcli"))).toEqual(before)
  }, 60_000)

  winIt("run again: what is in ~\\.ragu is kept, what ~\\.nikcli gained since is added", () => {
    const home = fakeHome()
    psInstall(home)
    fs.writeFileSync(path.join(home, ".ragu", "habits.md"), "- spaces\n")
    fs.mkdirSync(path.join(home, ".nikcli", "plans"))
    fs.writeFileSync(path.join(home, ".nikcli", "plans", "p.md"), "plan")
    expect(psInstall(home).code).toBe(0)
    expect(fs.readFileSync(path.join(home, ".ragu", "habits.md"), "utf8")).toBe("- spaces\n")
    expect(fs.readFileSync(path.join(home, ".ragu", "plans", "p.md"), "utf8")).toBe("plan")
  }, 60_000)
})
