import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { CliError, EXIT } from "./errors.js";
import { configDir } from "./paths.js";

/** The stable code of an error about a config folder this process may not write to. */
export const CONFIG_DIR_UNWRITABLE = "config_dir_unwritable";

const REFUSED = new Set(["EPERM", "EACCES", "EROFS", "EEXIST"]);

/**
 * A refused write to the config folder as an error the person can act on; any other error comes
 * back unchanged. EEXIST counts too: Bun on Windows reports it when a folder exists but this
 * process may not look at it (oven-sh/bun#43651).
 */
export function explainUnwritable(
  error: unknown,
  dir: string = configDir()
): unknown {
  const { code, path } = (error ?? {}) as NodeJS.ErrnoException;
  const aboutDir = !!path && (path.startsWith(dir) || dir.startsWith(path));
  if (!code || !REFUSED.has(code) || !aboutDir) {
    return error;
  }
  return new CliError(
    `Cannot write to ${dir} (${code}), where the Telegram login is kept.`,
    CONFIG_DIR_UNWRITABLE,
    EXIT.ERROR,
    {
      hint:
        "If an agent started this, its sandbox most likely blocks the folder: let the agent run telegram outside the sandbox, then try again. " +
        "Otherwise check the folder's permissions and the antivirus.",
    }
  );
}

/**
 * Throws unless this process can really create files in the config folder. Called before a login
 * starts: Telegram creates the session before anything is saved, so finding out afterwards would
 * leave a login nobody holds the key of. An existing folder proves nothing, hence the probe file.
 */
export function assertConfigDirWritable(dir: string = configDir()): void {
  const probe = join(
    dir,
    `.write-check-${process.pid}-${randomBytes(4).toString("hex")}`
  );
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(probe, "", { flag: "wx", mode: 0o600 });
  } catch (error) {
    throw explainUnwritable(error, dir);
  }
  rmSync(probe, { force: true });
}
