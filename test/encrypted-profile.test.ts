import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { diagnoseSetup } from "../src/commands/doctor.js";
import {
  clearSessionString,
  freshSessionString,
  getCredentials,
  getSessionString,
  loadConfig,
  saveConfig,
  setCredentials,
  setInviteCredentials,
  setSessionString,
} from "../src/config.js";
import { configDir, configFile } from "../src/paths.js";
import {
  setupResultErrors,
  setupExitCode,
} from "../src/setup-contract-check.js";
import { cliArgs } from "./cli.js";
import { useSpawnTimeout } from "./helpers/spawn-timeout.js";

useSpawnTimeout();

const backend = vi.hoisted(() => ({
  available: false,
  set: vi.fn(() => false),
  del: vi.fn(() => true),
}));
vi.mock(import("../src/secrets.js"), async (orig) => ({
  ...(await orig()),
  isSecretStoreAvailable: () => backend.available,
  secretSet: backend.set,
  secretDelete: backend.del,
  secretGetStrict: () => ({ ok: true as const, value: null }),
  secretGet: () => null,
}));

const key = () => randomBytes(32).toString("base64");
let home: string;
const encrypted = () => configFile("session.enc");
const plain = () => configFile("config.json5");
const read = () => readFileSync(encrypted());
const session = "synthetic-session-string";
const hash = "synthetic-api-hash";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "tg-encrypted-"));
  vi.stubEnv("HOME", home);
  vi.stubEnv("USERPROFILE", home);
  vi.stubEnv("APPDATA", home);
  vi.stubEnv("TG_MOCK", undefined);
  vi.stubEnv("TG_PROFILE", "sample");
  vi.stubEnv("TG_STORAGE_KEY", key());
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", "1");
  backend.available = false;
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  rmSync(home, { force: true, recursive: true });
});

it("keeps the session and API hash only in the authenticated profile, with a new IV for each write", () => {
  setCredentials(123, hash);
  setSessionString(session);
  const first = read();
  setSessionString(session);
  expect(read()).not.toEqual(first);
  saveConfig({ transport: "wss" });
  expect(getCredentials()).toEqual({ apiId: 123, apiHash: hash });
  expect(freshSessionString()).toBe(session);
  for (const value of [session, hash, process.env.TG_STORAGE_KEY!]) {
    expect(read().toString("utf-8")).not.toContain(value);
    expect(readFileSync(plain(), "utf-8")).not.toContain(value);
  }
  if (process.platform !== "win32") {
    expect(statSync(encrypted()).mode & 0o777).toBe(0o600);
  }
  clearSessionString();
  expect(freshSessionString()).toBeUndefined();
  expect(getCredentials().apiHash).toBe(hash);
  setInviteCredentials(456);
  expect(loadConfig().apiHash).toBeUndefined();
  expect(backend.del).not.toHaveBeenCalled();
  expect(backend.set).not.toHaveBeenCalled();
});

it("refuses a missing or incorrect key even without the strict flag, including logout", () => {
  setSessionString(session);
  const original = read();
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", undefined);
  for (const value of [undefined, "", "not-base64", key()]) {
    vi.stubEnv("TG_STORAGE_KEY", value);
    expect(() => getSessionString()).toThrow(/TG_STORAGE_KEY/);
    expect(() => setSessionString("replacement")).toThrow(/TG_STORAGE_KEY/);
    expect(() => clearSessionString()).toThrow(/TG_STORAGE_KEY/);
    expect(read()).toEqual(original);
  }
});

it("rejects replaced, corrupted and missing envelopes without falling back", () => {
  setSessionString(session);
  const source = encrypted();
  vi.stubEnv("TG_PROFILE", "other");
  mkdirSync(configDir(), { recursive: true });
  copyFileSync(source, encrypted());
  expect(() => getSessionString()).toThrow(/session.enc/);
  vi.stubEnv("TG_PROFILE", "sample");
  const corrupted = read();
  corrupted[corrupted.length - 1] ^= 1;
  writeFileSync(source, corrupted);
  expect(() => freshSessionString()).toThrow(/session.enc/);
  expect(() => setSessionString("replacement")).toThrow(/session.enc/);
  expect(read()).toEqual(corrupted);
  rmSync(source);
  expect(() => getSessionString()).toThrow(/session.enc/);
  expect(() => setSessionString("replacement")).toThrow(/session.enc/);
});

it("does not adopt an existing plaintext profile or change it in strict mode", () => {
  mkdirSync(configDir(), { recursive: true });
  const data = JSON.stringify({ sessionString: session, apiHash: hash });
  writeFileSync(plain(), data);
  expect(() => getSessionString()).toThrow(/plaintext/);
  vi.stubEnv("TG_STORAGE_KEY", undefined);
  backend.available = true;
  expect(() => freshSessionString()).toThrow(/plaintext/);
  expect(() => setCredentials(5, "new")).toThrow(/plaintext/);
  expect(readFileSync(plain(), "utf-8")).toBe(data);
  expect(existsSync(encrypted())).toBe(false);
});

it("blocks plaintext on absent and failed providers but preserves the legacy default", () => {
  vi.stubEnv("TG_STORAGE_KEY", undefined);
  expect(() => loadConfig()).toThrow(/Secure storage/);
  expect(() => setSessionString(session)).toThrow(/Secure storage/);
  backend.available = true;
  expect(() => setSessionString(session)).toThrow(/refused/);
  expect(existsSync(plain())).toBe(false);
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", undefined);
  setSessionString(session);
  expect(JSON.parse(readFileSync(plain(), "utf-8")).sessionString).toBe(
    session
  );
});

it("doctor reports availability without printing secrets, and fails before login on key mismatch", async () => {
  setSessionString(session);
  const probe = async () => true;
  const good = await diagnoseSetup(configDir(), probe);
  expect(good.data.sessionStorage).toEqual({
    type: "session.enc",
    secure: true,
    available: true,
  });
  expect(setupResultErrors(good)).toEqual([]);
  const wrong = key();
  vi.stubEnv("TG_STORAGE_KEY", wrong);
  const bad = await diagnoseSetup(configDir(), probe);
  expect(setupExitCode(bad)).toBe(2);
  expect(setupResultErrors(bad)).toEqual([]);
  expect(bad.problems[0].id).toBe("secure_storage_unavailable");
  for (const value of [session, wrong, home]) {
    expect(JSON.stringify([good, bad])).not.toContain(value);
  }
});

it("can read a session across processes and refuses to open onboarding with the wrong key", () => {
  setCredentials(123, hash);
  setSessionString(session);
  const env = { ...process.env, TG_NO_UPDATE_CHECK: "1" };
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "-e",
      'import {getSessionString,getCredentials} from "./src/config.ts"; if(getSessionString()!=="synthetic-session-string" || getCredentials().apiHash!=="synthetic-api-hash")process.exit(1)',
    ],
    { env, encoding: "utf-8" }
  );
  expect(result.status, result.stderr).toBe(0);
  const wrong = key();
  const blocked = spawnSync(
    process.execPath,
    [...cliArgs(), "onboard", "--json", "--no-open", "--timeout", "0.01"],
    {
      env: { ...env, TG_STORAGE_KEY: wrong },
      encoding: "utf-8",
      timeout: 15_000,
    }
  );
  expect(blocked.status).toBe(1);
  expect(JSON.parse(blocked.stdout)).toMatchObject({
    event: "error",
    message: expect.stringContaining("session.enc"),
  });
  for (const value of [wrong, session, hash]) {
    expect(blocked.stdout + blocked.stderr).not.toContain(value);
  }
  expect(getSessionString()).toBe(session);
});

it("distinguishes unprobed storage from an unavailable native store on a fresh profile", async () => {
  vi.stubEnv("TG_STORAGE_KEY", undefined);
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", undefined);
  const probe = async () => true;
  expect(
    (await diagnoseSetup(configDir(), probe)).data.sessionStorage.secure
  ).toBeNull();
  const fallback = await diagnoseSetup(configDir(), probe, true);
  expect(fallback.data.sessionStorage.secure).toBe(false);
  expect(fallback.problems[0].id).toBe("plaintext_storage");
  expect(setupExitCode(fallback)).toBe(0);
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", "1");
  expect(setupExitCode(await diagnoseSetup(configDir(), probe))).toBe(2);
});
