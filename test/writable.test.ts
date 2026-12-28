import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stored = vi.hoisted(() => ({
  failRead: false,
  session: undefined as string | undefined,
}));
vi.mock(import("../src/config.js"), async (orig) => ({
  ...(await orig<typeof import("../src/config.js")>()),
  freshSessionString: () => {
    if (stored.failRead) {
      throw new Error("unreadable");
    }
    return stored.session;
  },
}));

import { qrLoginDriver, saveOrRevoke } from "../src/auth.js";
import { CliError } from "../src/errors.js";
import { configDir } from "../src/paths.js";
import {
  assertConfigDirWritable,
  CONFIG_DIR_UNWRITABLE,
  explainUnwritable,
} from "../src/writable.js";

const posixUser = process.platform !== "win32" && process.getuid?.() !== 0;
const refused = (path: string, code = "EPERM") =>
  Object.assign(
    new Error(`${code}: operation not permitted, mkdir '${path}'`),
    {
      code,
      path,
    }
  );

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "tg-writable-"));
  stored.failRead = false;
  stored.session = undefined;
});
afterEach(() => {
  chmodSync(root, 0o700);
  rmSync(root, { recursive: true, force: true });
});

describe("the config folder is checked before a login", () => {
  it("creates the folder and leaves no probe file", () => {
    const dir = join(root, "a", "tg");
    assertConfigDirWritable(dir);
    expect(existsSync(dir)).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  });

  it.runIf(posixUser)("refuses a folder that cannot be created", () => {
    chmodSync(root, 0o500);
    expect(() => assertConfigDirWritable(join(root, "tg"))).toThrow(
      expect.objectContaining({ code: CONFIG_DIR_UNWRITABLE })
    );
  });

  it.runIf(posixUser)("refuses an existing folder that takes no files", () => {
    chmodSync(root, 0o500);
    expect(() => assertConfigDirWritable(root)).toThrow(/sandbox/);
  });

  it("refuses a path taken by a file", () => {
    const file = join(root, "tg");
    writeFileSync(file, "");
    expect(() => assertConfigDirWritable(file)).toThrow(/Cannot write to/);
  });

  it("explains a refused folder or its parent, and leaves other errors alone", () => {
    const dir = join(root, "tg");
    expect(explainUnwritable(refused(dir), dir)).toBeInstanceOf(CliError);
    expect(explainUnwritable(refused(root), dir)).toBeInstanceOf(CliError);
    for (const other of [
      refused(join(tmpdir(), "elsewhere")),
      refused(dir, "ENOSPC"),
      new Error("AUTH_TOKEN_EXPIRED"),
    ]) {
      expect(explainUnwritable(other, dir)).toBe(other);
    }
  });

  it.runIf(posixUser)(
    "shows no QR code when nothing could be saved",
    async () => {
      const saved = { home: process.env.HOME };
      process.env.HOME = root;
      mkdirSync(join(root, ".config"));
      chmodSync(join(root, ".config"), 0o500);
      const onQr = vi.fn<(url: string) => void>();
      try {
        await expect(
          qrLoginDriver().login(
            { apiId: 1, apiHash: "h" },
            {
              onQr,
              password: async () => "",
              onPasswordError: () => {},
              signal: new AbortController().signal,
            }
          )
        ).rejects.toMatchObject({ code: CONFIG_DIR_UNWRITABLE });
      } finally {
        chmodSync(join(root, ".config"), 0o700);
        process.env.HOME = saved.home;
      }
      expect(onQr).not.toHaveBeenCalled();
    }
  );
});

describe("a login that could not be saved is ended", () => {
  const failing = () => {
    throw refused(configDir());
  };

  it("does not end a login that was saved", async () => {
    const revoke = vi.fn<() => Promise<unknown>>(async () => {});
    await saveOrRevoke("S", () => {}, revoke);
    expect(revoke).not.toHaveBeenCalled();
  });

  it("ends the login and keeps the stable code", async () => {
    const revoke = vi.fn<() => Promise<unknown>>(async () => {});
    await expect(saveOrRevoke("S", failing, revoke)).rejects.toMatchObject({
      code: CONFIG_DIR_UNWRITABLE,
      message: expect.stringContaining("ended at Telegram"),
    });
    expect(revoke).toHaveBeenCalledOnce();
  });

  it("points at the device list when ending it fails or hangs", async () => {
    const devices = /remove it in Telegram → Settings → Devices/;
    await expect(
      saveOrRevoke("S", failing, async () => {
        throw new Error("offline");
      })
    ).rejects.toThrow(devices);
    await expect(
      saveOrRevoke("S", failing, () => new Promise(() => {}), 10)
    ).rejects.toThrow(devices);
  });

  it("ends the login when storage also fails during read-back", async () => {
    stored.failRead = true;
    const revoke = vi.fn<() => Promise<unknown>>(async () => {});
    await expect(saveOrRevoke("S", failing, revoke)).rejects.toMatchObject({
      code: CONFIG_DIR_UNWRITABLE,
    });
    expect(revoke).toHaveBeenCalledOnce();
  });

  it("keeps a session that reached the store before the failure", async () => {
    stored.session = "S";
    const revoke = vi.fn<() => Promise<unknown>>(async () => {});
    await expect(saveOrRevoke("S", failing, revoke)).rejects.toMatchObject({
      code: CONFIG_DIR_UNWRITABLE,
    });
    expect(revoke).not.toHaveBeenCalled();
  });
});
