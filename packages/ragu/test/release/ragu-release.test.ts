import { describe, expect, test } from "bun:test"
import fs from "fs"
import path from "path"

/*
 * The Ragu Code CLI release on the fork (`ragu-release.yml`) and the two installers that read it. Offline: the files are
 * read, nothing is downloaded and no workflow runs. What only a real run proves: that the build of each target works on the
 * runner, that GitHub accepts the tag at publish, and that the archives the installers fetch are really on `ragu-latest`.
 */
const ROOT = path.join(import.meta.dir, "../../../..")
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8")
const workflow = read(".github/workflows/ragu-release.yml")
// The steps, without the comments that explain them (which name the `ade-v*` tags on purpose).
const steps = workflow
  .split(/\r?\n/)
  .filter((line) => !line.trim().startsWith("#"))
  .join("\n")
const ps1 = read("install.ps1")
const sh = read("install")

/** The targets `packages/ragu/script/build.ts` builds, named the way it names the directories: `ragu-code-<this>`. */
function buildTargets() {
  const source = read("packages/ragu/script/build.ts")
  const list = source.slice(source.indexOf("const allTargets"), source.indexOf("// OpenTUI resolves"))
  const items = [...list.matchAll(/os: "(\w+)",\s*arch: "(\w+)"(?:,\s*abi: "(\w+)")?/g)]
  return items.map(([, os, arch, abi]) => [os === "win32" ? "windows" : os, arch, abi].filter(Boolean).join("-"))
}

function matrixTargets() {
  const block = workflow.slice(workflow.indexOf("target:\n"), workflow.indexOf("runs-on: ubuntu-latest", workflow.indexOf("target:\n")))
  return [...block.matchAll(/^\s+- ([a-z0-9-]+)$/gm)].map((match) => match[1]!)
}

describe("ragu-release.yml", () => {
  test("is started by hand only", () => {
    const on = workflow.slice(workflow.indexOf("\non:\n"), workflow.indexOf("\nconcurrency:"))
    expect(on).toContain("workflow_dispatch:")
    expect(on).not.toMatch(/\b(push|schedule|workflow_run|workflow_call|pull_request|release):/)
    expect(workflow).not.toMatch(/^\s+cron:/m)
  })

  test("every job runs on the fork only", () => {
    const jobs = workflow.slice(workflow.indexOf("\njobs:\n"))
    const names = [...jobs.matchAll(/^  ([a-z-]+):$/gm)].map((match) => match[1])
    expect(names).toEqual(["draft", "build", "publish"])
    expect(jobs.match(/if: github\.repository == 'SandroHub013\/nikcli'/g)).toHaveLength(3)
  })

  test("and only from feat/ade: a run from another branch would publish ragu-latest built from it", () => {
    const draft = workflow.slice(workflow.indexOf("\n  draft:\n"), workflow.indexOf("\n  build:\n"))
    expect(draft).toContain("github.ref == 'refs/heads/feat/ade'")
  })

  test("a draft that exists is reused only for what it is: other errors stop, and the commit is moved to this run's", () => {
    const draft = workflow.slice(workflow.indexOf("\n  draft:\n"), workflow.indexOf("\n  build:\n"))
    // A failed read is not «no release» (two drafts with one tag): only «release not found» is.
    expect(draft).toContain("release not found")
    // The tag is made at publish on the draft's target: after a re-run at another commit it must follow it.
    expect(draft).toMatch(/gh release edit "\$TAG" --repo "\$GITHUB_REPOSITORY" --target "\$GITHUB_SHA"/)
  })

  test("the build does not keep the write token in .git/config", () => {
    const build = workflow.slice(workflow.indexOf("\n  build:\n"), workflow.indexOf("\n  publish:\n"))
    expect(build).toContain("persist-credentials: false")
  })

  test("its tags are never taken for an ADE release", () => {
    expect(workflow).toContain("TAG: ragu-v${{ inputs.version }}")
    expect(workflow).toContain("ragu-latest")
    // The prefix every ADE piece filters on (`TAG_PREFIX` in packages/ade/src/update/release.ts, ade-release.yml, release-plan.ts).
    expect(steps).not.toMatch(/ade-v|ade-updater/)
    // Never `latest` of the repository: that name belongs to whichever release came last.
    expect(workflow).not.toMatch(/--latest(?!=false)/)
    expect(workflow.match(/--latest=false/g)!.length).toBeGreaterThanOrEqual(3)
  })

  test("builds exactly the targets of build.ts, one job each, and publishes only when all of them are up", () => {
    expect(buildTargets().length).toBe(8)
    expect(matrixTargets().sort()).toEqual(buildTargets().sort())
    expect(workflow).toContain("bun run script/build.ts --target=${{ matrix.target }}")
    expect(workflow).toContain('NAME="ragu-code-${{ matrix.target }}"')
    expect(workflow).toContain("needs: build")
    expect(workflow).toContain('if [ "$COUNT" != "8" ]')
    // The draft is published after the checksums, and latest.txt is written after that: it never names a draft.
    const at = (text: string) => workflow.indexOf(text)
    expect(at("sha256sum ragu-code-* > SHA256SUMS")).toBeLessThan(at("--draft=false"))
    expect(at("--draft=false")).toBeLessThan(at("gh release upload ragu-latest latest.txt"))
  })

  test("ragu-latest holds latest.txt only: the archives are downloaded from ragu-v<version>, which is never rebuilt", () => {
    // `gh release upload --clobber` deletes an asset before it puts the new one: an archive on ragu-latest would answer 404
    // for a moment, and a step cut short would leave old and new archives side by side.
    expect(steps).not.toContain("gh release upload ragu-latest ragu-code-*")
    expect(steps).not.toMatch(/gh release upload ragu-latest [^\n]*SHA256SUMS/)
    expect(steps).toContain("gh release upload ragu-latest latest.txt")
  })

  test("ragu-latest is written by one run at a time, and never moves to a lower version", () => {
    const publish = workflow.slice(workflow.indexOf("\n  publish:\n"))
    expect(publish).toMatch(/concurrency:\n\s+group: ragu-latest\n\s+cancel-in-progress: false/)
    // The version in latest.txt now is read, and compared as versions are (1.9.0 < 1.10.0), not as text.
    expect(publish).toContain("gh release download ragu-latest --repo")
    expect(publish).toContain("sort -V")
    expect(publish).toContain("::warning::")
  })

  test("the version guard says what it says: a lower or equal version is told, a higher one moves ragu-latest", () => {
    const publish = workflow.slice(workflow.indexOf("\n  publish:\n"))
    const line = publish.split("\n").find((l) => l.includes("sort -V"))!
    // Run the very line the workflow runs, with the versions in the place of the variables.
    const higher = (current: string, version: string) =>
      Bun.spawnSync(["bash", "-c", line.trim().replaceAll('"$CURRENT"', JSON.stringify(current)).replaceAll('"$VERSION"', JSON.stringify(version)).replace(/^if /, "if ").replace(/; then.*$/, "; then echo MOVE; else echo KEEP; fi")], { stdout: "pipe" }).stdout.toString().trim()
    expect(higher("1.9.0", "1.10.0")).toBe("MOVE")
    expect(higher("1.10.0", "1.9.0")).toBe("KEEP")
    expect(higher("1.431.0", "1.43.1")).toBe("KEEP")
    expect(higher("", "1.0.0")).toBe("MOVE")
  })

  test("signs the macOS binaries and gives the build its version and channel", () => {
    expect(workflow).toContain("rcodesign")
    expect(workflow).toContain("RAGU_VERSION: ${{ env.VERSION }}")
    expect(workflow).toContain("RAGU_CHANNEL: latest")
  })
})

describe("build.ts --target", () => {
  test("filters the list by the name its directories get", () => {
    const source = read("packages/ragu/script/build.ts")
    expect(source).toContain('arg.startsWith("--target=")')
    expect(source).toContain('=== targetFlag')
    expect(source).toContain("is not one of the build targets")
  })
})

describe("the installers", () => {
  const assetsOf = (target: string) => `ragu-code-${target}`

  test("ask for the names the release publishes: ragu-code archives, ragu inside, ragu-latest or ragu-v<version>", () => {
    for (const script of [ps1, sh]) {
      expect(script).toContain("ragu-latest")
      expect(script).toContain("ragu-v")
      expect(script).toContain("latest.txt")
      expect(script).toMatch(/ragu-code/)
      const code = script
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith("#"))
        .join("\n")
      expect(code).not.toMatch(/nikcli-ai|NIKCLI_/)
      expect(code).not.toContain("releases/latest")
    }
    expect(ps1).toContain('$App = "ragu"')
    expect(ps1).toContain('$AssetPrefix = "ragu-code"')
    expect(sh).toContain("APP=ragu\n")
    expect(sh).toContain("ASSET_PREFIX=ragu-code\n")
  })

  test("the archive name they build is the one the workflow makes", () => {
    // `$AssetPrefix-windows-<arch>.zip` / `$ASSET_PREFIX-$os-$arch.tar.gz`: the same `ragu-code-<target>` as the matrix.
    for (const target of matrixTargets()) expect(assetsOf(target)).toMatch(/^ragu-code-(linux|darwin|windows)-(x64|arm64)(-musl)?$/)
    expect(ps1).toContain('"$AssetPrefix-$candidate.zip"')
    expect(sh).toContain('filename="$ASSET_PREFIX-$target$archive_ext"')
    expect(sh).toContain('archive_ext=".tar.gz"')
    expect(workflow).toContain('FILE="$NAME.tar.gz"')
    expect(workflow).toContain('FILE="$NAME.zip"')
  })

  test("read only RAGU_* variables, the upgrade pid included", () => {
    for (const name of ["RAGU_VERSION", "RAGU_INSTALL_DIR", "RAGU_NO_PATH", "RAGU_ARCHIVE", "RAGU_UPGRADE_PID"]) expect(ps1).toContain(name)
    expect(sh).toContain("RAGU_INSTALL_DIR")
    expect(sh).toContain("RAGU_WIN_INSTALL_DIR")
    // The bash installer pins the version with RAGU_VERSION, as install.ps1 does: a `VERSION` of a CI job or a Dockerfile
    // must not fix it by accident, and `XDG_BIN_DIR` is not a RAGU_* name (install.ps1 never read it).
    expect(sh).toContain("requested_version=${RAGU_VERSION:-}")
    expect(sh).not.toContain("${VERSION:-}")
    expect(sh).not.toContain("XDG_BIN_DIR")
  })

  test("the archive is downloaded from ragu-v<version>: ragu-latest is read for latest.txt only", () => {
    // latest.txt is written after the release is public, so the version it names has all its archives and is never rebuilt.
    expect(ps1).toContain("releases/download/ragu-latest/latest.txt")
    expect(ps1).not.toContain('$tag = "ragu-latest"')
    expect(ps1.match(/\$tag = "ragu-v\$version"/g)).toHaveLength(2)
    expect(sh).toContain("releases/download/ragu-latest/latest.txt")
    expect(sh).not.toContain('release_url="https://github.com/${REPO}/releases/download/ragu-latest"')
    expect(sh).toContain('release_url="https://github.com/${REPO}/releases/download/ragu-v${specific_version}"')
  })

  test("the version is read out of `ragu v1.2.3`, which is what `ragu --version` prints", () => {
    // «already installed» compared the whole line with the number, and never matched; the swap helper's probe always logged a failure.
    expect(ps1).toContain("-match '(\\d+\\.\\d+\\.\\d+\\S*)'")
    expect(sh).toContain("s/.*[v ]([0-9]+\\.[0-9]+\\.[0-9]+[^ ]*).*/\\1/p")
    // A local archive has no version to compare: the helper's probe is skipped for it.
    expect(ps1).toContain("'$quotedVersion' -ne ''")
  })

  test("small things of the bash installer: musl on pipefail, and no SHELL in a container", () => {
    expect(sh).toContain("{ ldd --version 2>&1 || true; } | grep -qi musl")
    expect(sh).toContain('basename "${SHELL:-sh}"')
  })

  test("install.ps1 never ends the session of whoever pastes `irm | iex`", () => {
    // Outside the here-string that holds the swap helper (a script of its own), no `exit`: Fail throws, «already installed» returns.
    const outside = ps1
      .replace(/@"[\s\S]*?\r?\n"@/g, "")
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n")
    expect(outside).not.toMatch(/\bexit\b/)
    expect(ps1).toContain("function Install-Ragu {")
    expect(ps1.trimEnd().endsWith("Install-Ragu")).toBe(true)
    expect(ps1).toMatch(/function Fail\(\[string\]\$Text\) \{ Write-Rail "x" \$Text "Red"; throw \$Text \}/)
  })

  test.skipIf(process.platform !== "win32")("a failed install leaves the PowerShell session alive and its preferences alone", () => {
    const script = [
      "$ErrorActionPreference = 'Continue'",
      '$env:RAGU_ARCHIVE = "C:\\no\\such\\archive.zip"',
      "try { Get-Content -Raw '" + path.join(ROOT, "install.ps1") + "' | Invoke-Expression } catch { }",
      "'still here ' + $ErrorActionPreference",
    ].join("; ")
    const run = Bun.spawnSync(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], { stdout: "pipe", stderr: "pipe" })
    expect(run.stdout.toString()).toContain("still here Continue")
  })

  test("the folder is ~/.ragu/bin, with the copy of ~/.nikcli before it (installer-home.test.ts runs it)", () => {
    expect(ps1).toContain('Join-Path $HOME ".ragu\\bin"')
    expect(sh).toContain("$HOME/.ragu/bin")
    expect(ps1).not.toContain("TODO(ragu/migrate-casa")
    expect(sh).not.toContain("TODO(ragu/migrate-casa")
    // The new folder goes on the PATH before an older one, and the old one is left to the user.
    expect(ps1).toContain("(@($installDir) + $parts)")
    expect(sh).toContain("(@($dir) + $parts)")
  })

  test("a running ragu.exe is still swapped by renaming it aside", () => {
    expect(ps1).toContain('".old."')
    expect(ps1).toContain('"$App.update.')
  })

  test("the PowerShell installer can run offline from an archive on the disk", () => {
    expect(ps1).toContain("$localArchive = $env:RAGU_ARCHIVE")
    expect(ps1).toContain("if (-not $localArchive) {")
  })
})

describe("windows-compat.yml and the README", () => {
  test("the install.ps1 steps use the archive of the build, with RAGU_* only", () => {
    const compat = read(".github/workflows/windows-compat.yml")
    expect(compat).not.toMatch(/NIKCLI/)
    expect(compat).toContain("$env:RAGU_ARCHIVE")
    expect(compat).toContain("$env:RAGU_UPGRADE_PID")
  })

  test("the README installs with the two scripts, and names no package of nikcli", () => {
    const readme = read("README.md")
    const section = readme.slice(readme.indexOf("## Installation"), readme.indexOf("## Build from source"))
    expect(section).toContain("irm https://raw.githubusercontent.com/SandroHub013/nikcli/feat/ade/install.ps1 | iex")
    expect(section).toContain("curl -fsSL https://raw.githubusercontent.com/SandroHub013/nikcli/feat/ade/install | bash")
    expect(section).not.toMatch(/nikcli-ai|brew install|scoop install|choco install|npm i -g|pnpm install -g|bun install -g/)
  })
})

describe("one install command, in two places", () => {
  const WINDOWS = "irm https://raw.githubusercontent.com/SandroHub013/nikcli/feat/ade/install.ps1 | iex"
  const UNIX = "curl -fsSL https://raw.githubusercontent.com/SandroHub013/nikcli/feat/ade/install | bash"

  test("`ragu upgrade` and the README say the same two lines", () => {
    for (const file of ["README.md", "packages/ragu/src/cli/handlers/upgrade.ts"]) {
      const text = read(file)
      expect([file, text.includes(WINDOWS)]).toEqual([file, true])
      expect([file, text.includes(UNIX)]).toEqual([file, true])
    }
  })
})
