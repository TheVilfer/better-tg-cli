import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { requestPairing } from "../src/cloud-pair.js";
import { runPairing } from "../src/commands/pair.js";
import { getSessionString } from "../src/config.js";
import { configFile } from "../src/paths.js";

const fake = vi.hoisted(() => ({
  prompt: vi.fn(),
  hidden: vi.fn(),
  login: vi.fn(),
  revoke: vi.fn(),
  redeem: vi.fn(),
}));
vi.mock(import("../src/auth.js"), () => ({
  qrLoginDriver: () => ({ login: fake.login }),
  revokeSession: fake.revoke,
  renderQr: () => "test-qr",
}));
vi.mock(import("../src/prompt.js"), () => ({
  prompt: fake.prompt,
  promptHidden: fake.hidden,
}));
vi.mock(import("../src/broker.js"), () => ({
  fetchInviteCredentials: fake.redeem,
}));

let home: string;
let path: string;
const fakeTty = (enabled: boolean) => {
  for (const stream of [process.stdin, process.stdout, process.stderr]) {
    const original = Object.getOwnPropertyDescriptor(stream, "isTTY");
    Object.defineProperty(stream, "isTTY", {
      value: enabled,
      configurable: true,
    });
    cleanups.push(() => {
      if (original) {
        Object.defineProperty(stream, "isTTY", original);
      } else {
        Reflect.deleteProperty(stream, "isTTY");
      }
    });
  }
};
const cleanups: (() => void)[] = [];
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "tg-approval-"));
  path = join(home, "request");
  for (const v of ["HOME", "USERPROFILE", "APPDATA"]) {
    vi.stubEnv(v, home);
  }
  for (const v of ["TG_MOCK", "TG_TRANSPORT", "TG_LOG_LEVEL", "TG_READ_ONLY"]) {
    vi.stubEnv(v, undefined);
  }
  vi.stubEnv("TG_PROFILE", "pair-test");
  vi.stubEnv("TG_REQUIRE_SECURE_STORAGE", "1");
  vi.stubEnv("TG_STORAGE_KEY", randomBytes(32).toString("base64"));
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  fake.hidden.mockResolvedValue("mock-invite");
  fake.redeem.mockResolvedValue({ apiId: 42, apiHash: "mock-hash" });
  fake.login.mockResolvedValue({ session: "mock-session" });
});
afterEach(() => {
  for (const restore of cleanups.splice(0).reverse()) {
    restore();
  }
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
});

it("requires a TTY, a matching fingerprint and explicit approval before calling the broker", async () => {
  fakeTty(false);
  await expect(runPairing({ pairApprove: path })).rejects.toThrow(
    "private terminal"
  );
  fakeTty(true);
  const { id } = await requestPairing(path);
  fake.prompt.mockResolvedValueOnce(id).mockResolvedValueOnce("no");
  await expect(runPairing({ pairApprove: path })).rejects.toThrow("cancelled");
  expect(fake.redeem).not.toHaveBeenCalled();
  expect(fake.login).not.toHaveBeenCalled();
}, 20_000);

it("uses a fresh login and exposes only the encrypted reply until completion", async () => {
  fakeTty(true);
  const { id } = await requestPairing(path);
  fake.prompt.mockResolvedValueOnce(id).mockResolvedValueOnce("APPROVE");
  await runPairing({ pairApprove: path });
  expect(fake.redeem).toHaveBeenCalledWith("mock-invite");
  expect(fake.login).toHaveBeenCalledOnce();
  expect(existsSync(configFile("session.enc"))).toBe(false);
  const reply = `${path}.reply`;
  const logs = vi.mocked(console.log).mock.calls;
  const code = logs[0]?.[1];
  expect(code).toMatch(/^[a-f0-9]{32}$/);
  await runPairing({ pairFinish: reply, pairCode: code });
  expect(getSessionString()).toBe("mock-session");
  const outputs = JSON.stringify([
    logs,
    vi.mocked(console.error).mock.calls,
    readFileSync(reply, "utf-8"),
  ]);
  expect(outputs).not.toMatch(/mock-invite|mock-hash|mock-session/);
}, 20_000);

it("revokes a new login if the reply cannot be saved without overwriting a file", async () => {
  fakeTty(true);
  const { id } = await requestPairing(path);
  fake.prompt.mockResolvedValueOnce(id).mockResolvedValueOnce("APPROVE");
  fake.login.mockImplementationOnce(() => {
    writeFileSync(`${path}.reply`, "existing");
    return { session: "mock-session" };
  });
  await expect(runPairing({ pairApprove: path })).rejects.toThrow("revoked");
  expect(fake.revoke).toHaveBeenCalledWith("mock-session", {
    apiId: 42,
    apiHash: "mock-hash",
  });
  expect(readFileSync(`${path}.reply`, "utf-8")).toBe("existing");
}, 20_000);
