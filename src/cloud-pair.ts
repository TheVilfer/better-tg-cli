import { createHash } from "node:crypto";
import { lstatSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";

import {
  CompactEncrypt,
  compactDecrypt,
  generateKeyPair,
  exportSPKI,
  exportPKCS8,
  importPKCS8,
  importSPKI,
} from "jose";

import { getConfigPath, requiresSecureStorage, saveConfig } from "./config.js";
import { hasEncryptedFile, pairingKey } from "./encrypted-profile.js";
import { withLockFile } from "./file-lock.js";
import { configFile, profile } from "./paths.js";
import { assertConfigDirWritable } from "./writable.js";

const ALGORITHM = "RSA-OAEP-256";
const CIPHER = "A256GCM";
const LIFETIME = 15 * 60_000;
const LIMIT = 16_384;
const pending = () => configFile("pairing.jwe");
const fingerprint = (data: string) =>
  createHash("sha256").update(data).digest("hex").slice(0, 32);
const encode = (value: unknown) => Buffer.from(JSON.stringify(value));
const fail = () =>
  new Error(
    "Invalid pairing file, fingerprint, profile or key. Check both devices and retry."
  );
const exclusive = { flag: "wx", mode: 0o600 };

function read(path: string) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > LIMIT) {
    throw fail();
  }
  return readFileSync(path, "utf-8").trim();
}

function parse(data: string): Record<string, unknown> {
  try {
    const obj: unknown = JSON.parse(data);
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      return Object.fromEntries(Object.entries(obj));
    }
  } catch {}
  throw fail();
}

function fresh(until: unknown): asserts until is number {
  if (
    typeof until !== "number" ||
    !Number.isSafeInteger(until) ||
    until <= Date.now() ||
    until > Date.now() + LIFETIME
  ) {
    throw new Error(
      "Pairing expired or clock mismatch. Revoke any unfinished login in Telegram Settings → Devices and start again."
    );
  }
}

function destination() {
  const name = profile();
  if (!name || !requiresSecureStorage()) {
    throw new Error(
      "Choose a fresh TG_PROFILE and set TG_REQUIRE_SECURE_STORAGE=1 and TG_STORAGE_KEY."
    );
  }
  if (
    lstatSync(getConfigPath(), { throwIfNoEntry: false }) ||
    hasEncryptedFile()
  ) {
    throw new Error(
      "Pairing requires an empty profile. Choose a new TG_PROFILE."
    );
  }
  const key = pairingKey(name);
  assertConfigDirWritable();
  return { name, key };
}

function locked(action: () => void) {
  withLockFile(
    configFile("pairing.lock"),
    {
      timeoutMs: 5000,
      staleMs: 30_000,
      busy: () => new Error("Pairing is busy. Retry shortly."),
    },
    action
  );
}

export async function requestPairing(path: string) {
  const { name, key } = destination();
  if (lstatSync(pending(), { throwIfNoEntry: false })) {
    throw new Error(
      "This profile has a pending request. Cancel it with telegram auth --pair-cancel first."
    );
  }
  const keys = await generateKeyPair(ALGORITHM, {
    modulusLength: 3072,
    extractable: true,
  });
  const until = Date.now() + LIFETIME;
  const data = JSON.stringify({
    version: 1,
    name,
    until,
    publicKey: await exportSPKI(keys.publicKey),
  });
  const id = fingerprint(data);
  const state = await new CompactEncrypt(
    encode({ id, until, privateKey: await exportPKCS8(keys.privateKey) })
  )
    .setProtectedHeader({ alg: "dir", enc: CIPHER })
    .encrypt(key);
  locked(() => {
    destination();
    writeFileSync(pending(), state, exclusive);
    try {
      writeFileSync(path, data, exclusive);
    } catch (error) {
      unlinkSync(pending());
      throw error;
    }
  });
  return { id, until };
}

async function decrypt(
  data: string,
  key: Uint8Array | CryptoKey,
  algorithm: string
) {
  try {
    const result = await compactDecrypt(data, key, {
      keyManagementAlgorithms: [algorithm],
      contentEncryptionAlgorithms: [CIPHER],
    });
    return parse(Buffer.from(result.plaintext).toString("utf-8"));
  } catch {
    throw fail();
  }
}

export function cancelPairing() {
  destination();
  locked(() => {
    destination();
    unlinkSync(pending());
  });
}

export async function prepareApproval(path: string, code: string) {
  const data = read(path);
  const id = fingerprint(data);
  if (id !== code) {
    throw fail();
  }
  const { version, name, until, publicKey } = parse(data);
  fresh(until);
  if (
    version !== 1 ||
    typeof name !== "string" ||
    !/^[a-z0-9][a-z0-9-]{0,31}$/.test(name) ||
    typeof publicKey !== "string"
  ) {
    throw fail();
  }
  const key = await importSPKI(publicKey, ALGORITHM);
  if (
    !("modulusLength" in key.algorithm) ||
    key.algorithm.modulusLength !== 3072
  ) {
    throw fail();
  }
  const output = `${path}.reply`;
  if (lstatSync(output, { throwIfNoEntry: false })) {
    throw new Error(
      "Reply already exists. Do not approve the same request twice."
    );
  }
  return {
    name,
    until,
    async seal(apiId: number, session: string) {
      fresh(until);
      const reply = await new CompactEncrypt(encode({ id, apiId, session }))
        .setProtectedHeader({ alg: ALGORITHM, enc: CIPHER })
        .encrypt(key);
      fresh(until);
      writeFileSync(output, reply, exclusive);
      return fingerprint(reply);
    },
  };
}

export async function finishPairing(path: string, code: string) {
  const { key } = destination();
  const reply = read(path);
  if (fingerprint(reply) !== code) {
    throw fail();
  }
  const original = read(pending());
  const state = await decrypt(original, key, "dir");
  fresh(state.until);
  if (typeof state.privateKey !== "string" || typeof state.id !== "string") {
    throw fail();
  }
  const { id, apiId, session } = await decrypt(
    reply,
    await importPKCS8(state.privateKey, ALGORITHM),
    ALGORITHM
  );
  if (
    id !== state.id ||
    typeof apiId !== "number" ||
    !Number.isSafeInteger(apiId) ||
    apiId <= 0 ||
    typeof session !== "string" ||
    !session
  ) {
    throw fail();
  }
  locked(() => {
    fresh(state.until);
    destination();
    if (read(pending()) !== original) {
      throw fail();
    }
    saveConfig({ apiId, credentialSource: "invite", sessionString: session });
    unlinkSync(pending());
  });
}
