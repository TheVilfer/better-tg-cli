import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  cancelPairing,
  finishPairing,
  prepareApproval,
  requestPairing,
} from "../src/cloud-pair.js";
import { runPairing } from "../src/commands/pair.js";
import { getSessionString, loadConfig } from "../src/config.js";
import { configFile } from "../src/paths.js";
import { cliArgs } from "./cli.js";
import { useSpawnTimeout } from "./helpers/spawn-timeout.js";

useSpawnTimeout();
const key = () => randomBytes(32).toString("base64");
let home: string;
let path: string;
const session = "synthetic-pair-test-only";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "tg-pair-"));
  path = join(home, "request");
  for (const v of ["HOME", "USERPROFILE", "APPDATA"]) {
    vi.stubEnv(v, home);
  }
  vi.stubEnv("TG_MOCK", undefined);
  vi.stubEnv("TG_PROFILE", "pair-test");
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", "1");
  vi.stubEnv("TG_STORAGE_KEY", key());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
});

it("binds the approval to the request, stores a fresh session once and never writes clear credentials", async () => {
  const { id } = await requestPairing(path);
  const state = configFile("pairing.jwe");
  await expect(requestPairing(`${path}2`)).rejects.toThrow("pending");
  await expect(prepareApproval(path, "wrong")).rejects.toThrow(
    "Invalid pairing"
  );
  const approval = await prepareApproval(path, id);
  const code = await approval.seal(123, session);
  const reply = `${path}.reply`;
  await expect(prepareApproval(path, id)).rejects.toThrow("already exists");
  await expect(finishPairing(reply, id)).rejects.toThrow("Invalid pairing");
  const original = process.env.TG_STORAGE_KEY;
  vi.stubEnv("TG_STORAGE_KEY", key());
  await expect(finishPairing(reply, code)).rejects.toThrow("Invalid pairing");
  vi.stubEnv("TG_STORAGE_KEY", original);
  expect(existsSync(configFile("session.enc"))).toBe(false);
  const saved = readFileSync(state, "utf-8");
  await finishPairing(reply, code);
  expect(getSessionString()).toBe(session);
  expect(loadConfig()).toMatchObject({
    apiId: 123,
    credentialSource: "invite",
    encryptedProfile: true,
  });
  expect(existsSync(state)).toBe(false);
  for (const data of [
    saved,
    ...[path, reply, configFile("config.json5"), configFile("session.enc")].map(
      (f) => readFileSync(f, "utf-8")
    ),
  ]) {
    expect(data).not.toContain(session);
    expect(data).not.toContain("PRIVATE KEY");
    expect(data).not.toContain(original);
  }
  await expect(finishPairing(reply, code)).rejects.toThrow("empty profile");
}, 20_000);

it("rejects expired responses and cancellation removes the pending key", async () => {
  const { id, until } = await requestPairing(path);
  const approval = await prepareApproval(path, id);
  const code = await approval.seal(123, session);
  vi.spyOn(Date, "now").mockReturnValue(until);
  await expect(finishPairing(`${path}.reply`, code)).rejects.toThrow("expired");
  await expect(approval.seal(123, session)).rejects.toThrow("expired");
  cancelPairing();
  expect(existsSync(configFile("pairing.jwe"))).toBe(false);
  expect(existsSync(configFile("session.enc"))).toBe(false);
}, 20_000);

it("refuses another profile's reply and preserves local configuration", async () => {
  const { id } = await requestPairing(path);
  const code = await (await prepareApproval(path, id)).seal(123, session);
  vi.stubEnv("TG_PROFILE", "other");
  await requestPairing(`${path}2`);
  await expect(finishPairing(`${path}.reply`, code)).rejects.toThrow(
    "Invalid pairing"
  );
  vi.stubEnv("TG_PROFILE", "pair-test");
  writeFileSync(configFile("config.json5"), "{}");
  await expect(finishPairing(`${path}.reply`, code)).rejects.toThrow(
    "empty profile"
  );
  expect(readFileSync(configFile("config.json5"), "utf-8")).toBe("{}");
}, 30_000);

it("requires strict storage and rejects mixed command options before login", async () => {
  await expect(
    runPairing({ pairRequest: path, pairCancel: true })
  ).rejects.toThrow("one pairing");
  await expect(runPairing({ pairFinish: path })).rejects.toThrow("pair-code");
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", undefined);
  await expect(requestPairing(path)).rejects.toThrow(
    "TG_REQUIRE_SECURE_STORAGE"
  );
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", "1");
  vi.stubEnv("TG_STORAGE_KEY", undefined);
  await expect(requestPairing(path)).rejects.toThrow("TG_STORAGE_KEY");
  expect(existsSync(path)).toBe(false);
});

it("pairs across independent CLI processes and rejects unattended approval", async () => {
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [...cliArgs(), "auth", ...args], {
      env: { ...process.env, TG_NO_UPDATE_CHECK: "1" },
      encoding: "utf-8",
      timeout: 20_000,
    });
  const start = run("--pair-request", path);
  expect(start.status, start.stderr).toBe(0);
  const id = start.stdout.match(/[a-f0-9]{32}/)?.[0];
  expect(id).toBeDefined();
  const blocked = run("--pair-approve", path);
  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain("private terminal");
  const approved = await prepareApproval(path, id ?? "");
  const code = await approved.seal(123, session);
  const finish = run("--pair-finish", `${path}.reply`, "--pair-code", code);
  expect(finish.status, finish.stderr).toBe(0);
  expect(getSessionString()).toBe(session);
  const log = start.stdout + start.stderr + finish.stdout + finish.stderr;
  expect(log).not.toContain(session);
  expect(log).not.toContain(process.env.TG_STORAGE_KEY);
}, 60_000);
