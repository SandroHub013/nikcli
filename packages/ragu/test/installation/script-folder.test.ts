import { describe, expect, test } from "bun:test"
import path from "path"
import { Installation } from "@/installation"

/*
 * `ragu uninstall` asks how this build was installed. A ragu in the folder the install scripts use is "curl": the
 * scripts now use ~/.ragu/bin, and an older install is still in ~/.nikcli/bin, or in ~/.local/bin.
 */
describe("Installation.installedByScript", () => {
  const home = path.join(path.sep, "home", "u")

  test("~/.ragu/bin and ~/.nikcli/bin and ~/.local/bin are the script's folders", () => {
    for (const dir of [[".ragu", "bin"], [".nikcli", "bin"], [".local", "bin"]])
      expect(Installation.installedByScript(path.join(home, ...dir, "ragu"))).toBe(true)
  })

  test("another folder is not", () => {
    expect(Installation.installedByScript(path.join(home, "bin", "ragu"))).toBe(false)
    expect(Installation.installedByScript(path.join(home, ".ragu", "ragu"))).toBe(false)
  })
})
