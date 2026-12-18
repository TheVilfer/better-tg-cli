import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DUPLICATED_MESSAGE, errorDetails } from "../src/errors.js";
import {
  acquireSessionLock,
  DEFAULT_SESSION_WAIT_S,
  describeHolder,
  holdsSessionLock,
  releaseSessionLock,
  sessionWaitMs,
} from "../src/session-lock.js";

let dir: string;
let path: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tg-session-lock-"));
  path = join(dir, "session.lock");
});

afterEach(() => {
  releaseSessionLock();
  rmSync(dir, { recursive: true, force: true });
});

const liveHolder = `${process.pid} ${hostname()} other-token telegram watch`;

describe("session lock", () => {
  it("is taken before a connection and let go after it", async () => {
    await acquireSessionLock({ path, waitMs: 0 });
    expect(holdsSessionLock()).toBe(true);
    expect(readFileSync(path, "utf-8")).toContain(String(process.pid));
    releaseSessionLock();
    expect(holdsSessionLock()).toBe(false);
    expect(existsSync(path)).toBe(false);
  });

  it("is re-entrant within one process", async () => {
    await acquireSessionLock({ path, waitMs: 0 });
    await acquireSessionLock({ path, waitMs: 0 });
    expect(holdsSessionLock()).toBe(true);
  });

  it("fails with session_busy naming the holder when another live command keeps it", async () => {
    writeFileSync(path, liveHolder);
    const error = await acquireSessionLock({ path, waitMs: 150 }).catch(
      (error_: unknown) => error_
    );
    const details = errorDetails(error);
    expect(details.code).toBe("session_busy");
    expect(details.message).toContain('"telegram watch"');
    expect(details.hint).toContain("AUTH_KEY_DUPLICATED");
    expect(readFileSync(path, "utf-8")).toBe(liveHolder);
  });

  it("waits for the holder to finish, then takes the lock", async () => {
    writeFileSync(path, liveHolder);
    const notices: string[] = [];
    setTimeout(() => rmSync(path), 2300);
    await acquireSessionLock({
      path,
      waitMs: 5000,
      notice: (line) => notices.push(line),
    });
    expect(holdsSessionLock()).toBe(true);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain("one connection per Telegram login");
  });

  it("takes over a lock left by a process that is gone", async () => {
    writeFileSync(path, `999999999 ${hostname()} dead-token telegram read`);
    await acquireSessionLock({ path, waitMs: 0 });
    expect(holdsSessionLock()).toBe(true);
    expect(readFileSync(path, "utf-8")).not.toContain("dead-token");
  });
});

describe(sessionWaitMs, () => {
  it("reads TG_SESSION_WAIT in seconds, with a default and a cap", () => {
    expect(sessionWaitMs(undefined)).toBe(DEFAULT_SESSION_WAIT_S * 1000);
    expect(sessionWaitMs("")).toBe(DEFAULT_SESSION_WAIT_S * 1000);
    expect(sessionWaitMs("abc")).toBe(DEFAULT_SESSION_WAIT_S * 1000);
    expect(sessionWaitMs("0")).toBe(0);
    expect(sessionWaitMs("30")).toBe(30_000);
    expect(sessionWaitMs("99999")).toBe(3_600_000);
  });
});

describe(describeHolder, () => {
  it("names the pid and the command, or falls back", () => {
    expect(describeHolder("12 host uuid telegram inbox")).toBe(
      '"telegram inbox" (pid 12)'
    );
    expect(describeHolder("12 host uuid")).toBe(
      "another telegram command (pid 12)"
    );
    expect(describeHolder("")).toBe("another telegram command");
  });
});

describe("AUTH_KEY_DUPLICATED", () => {
  it("explains why Telegram revoked the login", () => {
    const details = errorDetails({ errorMessage: "AUTH_KEY_DUPLICATED" });
    expect(details.code).toBe("session_expired");
    expect(details.exitCode).toBe(5);
    expect(details.message).toBe(DUPLICATED_MESSAGE);
  });
});
