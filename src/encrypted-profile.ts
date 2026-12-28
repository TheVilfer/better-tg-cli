import {
  hkdfSync,
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import {
  lstatSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";

import { withLockFile } from "./file-lock.js";
import { configFile, secretPrefix } from "./paths.js";

const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const HEADER = Buffer.from("TGS1");
const file = () => configFile("session.enc");
const unavailable = () =>
  new Error(
    "Cannot unlock session.enc. Check TG_STORAGE_KEY and TG_PROFILE or restore the original encrypted file."
  );

export interface ProfileSecrets {
  apiHash?: string;
  sessionString?: string;
}

export function hasEncryptedFile(): boolean {
  const stat = lstatSync(file(), { throwIfNoEntry: false });
  if (stat && !stat.isFile()) {
    throw unavailable();
  }
  return !!stat;
}

function storageKey(): Buffer {
  const value = process.env.TG_STORAGE_KEY;
  if (!value || value.length !== 44) {
    throw new Error(
      "Set TG_STORAGE_KEY to the original 32-byte key in standard Base64. For a new profile use a fresh random key."
    );
  }
  const key = Buffer.from(value, "base64");
  if (key.length !== KEY_BYTES || key.toString("base64") !== value) {
    throw new Error(
      "TG_STORAGE_KEY must be 32 random bytes encoded in standard Base64."
    );
  }
  return key;
}

export function pairingKey(name: string): Uint8Array {
  return new Uint8Array(
    hkdfSync(
      "sha256",
      storageKey(),
      Buffer.from(name),
      "better-tg-cli/pairing/v1",
      32
    )
  );
}

function context(): Buffer {
  return Buffer.from(`TGS1/${secretPrefix()}/session.enc`);
}

export function readEncryptedProfile(required = false): ProfileSecrets {
  const key = storageKey();
  if (!hasEncryptedFile()) {
    if (required) {
      throw unavailable();
    }
    return {};
  }
  try {
    const bytes = readFileSync(file());
    const start = HEADER.length + IV_BYTES;
    if (
      bytes.length <= start + TAG_BYTES ||
      !bytes.subarray(0, HEADER.length).equals(HEADER)
    ) {
      throw unavailable();
    }
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      bytes.subarray(HEADER.length, start),
      { authTagLength: TAG_BYTES }
    );
    decipher.setAAD(context());
    decipher.setAuthTag(bytes.subarray(-TAG_BYTES));
    const clear = Buffer.concat([
      decipher.update(bytes.subarray(start, -TAG_BYTES)),
      decipher.final(),
    ]);
    const value: unknown = JSON.parse(clear.toString("utf-8"));
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.entries(value).some(
        ([k, v]) =>
          !["apiHash", "sessionString"].includes(k) || typeof v !== "string"
      )
    ) {
      throw unavailable();
    }
    return value;
  } catch {
    throw unavailable();
  }
}

export function updateEncryptedProfile(
  changes: ProfileSecrets,
  required: boolean
): void {
  const path = file();
  withLockFile(
    `${path}.lock`,
    {
      timeoutMs: 5000,
      staleMs: 30_000,
      busy: () => new Error("session.enc is busy. Retry shortly."),
    },
    () => {
      const values = { ...readEncryptedProfile(required), ...changes };
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", storageKey(), iv, {
        authTagLength: TAG_BYTES,
      });
      cipher.setAAD(context());
      const bytes = Buffer.concat([
        HEADER,
        iv,
        cipher.update(JSON.stringify(values), "utf-8"),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
      const tmp = `${path}.${randomUUID()}.tmp`;
      writeFileSync(tmp, bytes, { flag: "wx", mode: 0o600 });
      try {
        renameSync(tmp, path);
      } catch (error) {
        unlinkSync(tmp);
        throw error;
      }
    }
  );
}
