import { EOL } from "os"
import { Runtime } from "../framework/runtime"
import { Commands } from "../commands"

/**
 * Ragu Code has no updater: the feeds and installers it used were upstream's, and an update from them replaced
 * this fork with nikcli. The fork's releases (`ragu-release.yml`) are installed by the two scripts of the repository,
 * so `ragu upgrade` prints their command, offline, and does nothing else. Running the command again installs the
 * newest release over this one.
 */
export const INSTALL_COMMANDS = {
  windows: "irm https://raw.githubusercontent.com/SandroHub013/nikcli/feat/ade/install.ps1 | iex",
  unix: "curl -fsSL https://raw.githubusercontent.com/SandroHub013/nikcli/feat/ade/install | bash",
}

export const UPGRADE_NOTICE = [
  "Ragu Code does not update itself.",
  "To get the newest release, run the installer again (it replaces this one):",
  "  Windows (PowerShell):  " + INSTALL_COMMANDS.windows,
  "  macOS / Linux:         " + INSTALL_COMMANDS.unix,
].join(EOL)

export default Runtime.handler(Commands.commands["upgrade"], async () => {
  process.stdout.write(UPGRADE_NOTICE + EOL)
})
