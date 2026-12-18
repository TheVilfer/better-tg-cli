import { mkdirSync, readFileSync, utimesSync } from "node:fs";
import { dirname } from "node:path";

import { CliError, EXIT } from "./errors.js";
import { breakStale, lockToken, releaseLock, tryLock } from "./file-lock.js";
import { configFile } from "./paths.js";

/** Seconds a command waits for another one that holds the login, unless TG_SESSION_WAIT says otherwise. */
export const DEFAULT_SESSION_WAIT_S = 120;

const HEARTBEAT_MS = 15_000;
const STALE_MS = 60_000;
const POLL_MS = 100;
const NOTICE_AFTER_MS = 2000;

/** TG_SESSION_WAIT in seconds (0 = fail at once), capped at an hour. */
export function sessionWaitMs(value = process.env.TG_SESSION_WAIT): number {
  const n = value === undefined || value === "" ? Number.NaN : Number(value);
  const seconds =
    Number.isFinite(n) && n >= 0 ? Math.min(n, 3600) : DEFAULT_SESSION_WAIT_S;
  return seconds * 1000;
}

export function sessionLockPath(): string {
  return configFile("session.lock");
}

/** `pid` and the command name a lock file names, for the "busy" message. */
export function describeHolder(content: string): string {
  const [pid, , , ...rest] = content.trim().split(" ");
  const what = rest.join(" ").trim();
  if (!pid) {
    return "another telegram command";
  }
  return what
    ? `"${what}" (pid ${pid})`
    : `another telegram command (pid ${pid})`;
}

function readHolder(path: string): string {
  try {
    return readFileSync(path, "utf-8");
  } catch {
    return "";
  }
}

function busyError(path: string, waitedMs: number): CliError {
  const holder = describeHolder(readHolder(path));
  return new CliError(
    `This login is in use by ${holder}; waited ${Math.round(waitedMs / 1000)} s.`,
    "session_busy",
    EXIT.ERROR,
    {
      hint: "Telegram allows one connection per login at a time and revokes the login (AUTH_KEY_DUPLICATED) when several run in parallel, so telegram commands queue up. Run them one after another; stop a long-running one (watch) or raise TG_SESSION_WAIT.",
    }
  );
}

interface Held {
  path: string;
  token: string;
  timer: ReturnType<typeof setInterval>;
}

let held: Held | null = null;
let exitHookAdded = false;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Takes this profile's login lock before a connection to Telegram is opened, so no two processes
 * hold a main session with the same auth key at once (see docs/internals.md, "One connection per
 * login"). Re-entrant within a process; released by releaseSessionLock() or at process exit.
 */
export async function acquireSessionLock(
  o: {
    path?: string;
    waitMs?: number;
    notice?: (line: string) => void;
  } = {}
): Promise<void> {
  if (held) {
    return;
  }
  const path = o.path ?? sessionLockPath();
  const waitMs = o.waitMs ?? sessionWaitMs();
  const notice =
    o.notice ?? ((line: string) => process.stderr.write(`${line}\n`));
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const command = process.argv[2] ? ` telegram ${process.argv[2]}` : "";
  const token = `${lockToken()}${command}`;
  const started = Date.now();
  let noticed = false;
  while (!tryLock(path, token)) {
    if (breakStale(path, STALE_MS)) {
      continue;
    }
    const waited = Date.now() - started;
    if (waited >= waitMs) {
      throw busyError(path, waited);
    }
    if (!noticed && waited >= NOTICE_AFTER_MS) {
      noticed = true;
      notice(
        `Waiting for ${describeHolder(readHolder(path))} to finish: one connection per Telegram login at a time.`
      );
    }
    await sleep(Math.min(POLL_MS, waitMs - waited));
  }
  const timer = setInterval(() => {
    try {
      const now = new Date();
      utimesSync(path, now, now);
    } catch {}
  }, HEARTBEAT_MS);
  timer.unref?.();
  held = { path, token, timer };
  if (!exitHookAdded) {
    exitHookAdded = true;
    process.on("exit", releaseSessionLock);
  }
}

export function releaseSessionLock(): void {
  if (!held) {
    return;
  }
  clearInterval(held.timer);
  releaseLock(held.path, held.token);
  held = null;
}

export function holdsSessionLock(): boolean {
  return held !== null;
}
