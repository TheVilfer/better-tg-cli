import { once } from "node:events";
import { createServer, get } from "node:http";

import { Command } from "commander";

import { inspectProfileStorage, requiresSecureStorage } from "../config.js";
import { isMock } from "../paths.js";
import { isSecretStoreAvailable } from "../secrets.js";
import { setupExitCode } from "../setup-contract-check.js";
import type { Problem, SetupResult } from "../setup-contract.js";
import { getSecretBackendLabel } from "../status.js";
import { VERSION } from "../version.js";
import { assertConfigDirWritable, CONFIG_DIR_UNWRITABLE } from "../writable.js";

const LOCAL_TIMEOUT_MS = 3000;

async function localHttp(): Promise<boolean> {
  const server = createServer((_req, res) => {
    res.writeHead(204);
    res.end();
  });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      return false;
    }
    return await new Promise<boolean>((resolve) => {
      const req = get(
        {
          hostname: "127.0.0.1",
          port: address.port,
          agent: false,
          signal: AbortSignal.timeout(LOCAL_TIMEOUT_MS),
        },
        (res) => {
          res.resume();
          resolve(res.statusCode === 204);
        }
      );
      req.on("error", () => resolve(false));
    });
  } catch {
    return false;
  } finally {
    server.close();
    server.closeAllConnections?.();
  }
}

function sessionStorage(probeStore: boolean, problems: Problem[]) {
  if (isMock()) {
    return { type: "mock", secure: null, available: null };
  }
  try {
    const mode = inspectProfileStorage();
    if (mode === "encrypted") {
      return { type: "session.enc", secure: true, available: true };
    }
    if (mode === "automatic" && !probeStore && !requiresSecureStorage()) {
      return { type: "automatic", secure: null, available: null };
    }
    if (mode === "automatic" && isSecretStoreAvailable()) {
      return { type: getSecretBackendLabel(), secure: true, available: true };
    }
    problems.push({
      id: "plaintext_storage",
      severity: "warning",
      message: "Credentials can be stored in plaintext in this profile.",
      fix: {
        human:
          "Use a fresh profile with TG_STORAGE_KEY or a working secret store before login.",
      },
    });
    return { type: "config.json5", secure: false, available: false };
  } catch {
    problems.push({
      id: "secure_storage_unavailable",
      severity: "error",
      message: "The profile cannot use its requested credential storage.",
      fix: {
        human:
          "Check the profile, original TG_STORAGE_KEY and secret store. Use a fresh TG_PROFILE if existing credentials are plaintext.",
      },
    });
    return { type: "unavailable", secure: false, available: false };
  }
}

export async function diagnoseSetup(
  dir?: string,
  probe = localHttp,
  probeStore = false
) {
  const problems: Problem[] = [];
  let profileWritable = true;
  try {
    assertConfigDirWritable(dir);
  } catch {
    profileWritable = false;
    problems.push({
      id: CONFIG_DIR_UNWRITABLE,
      severity: "error",
      message: "Cannot create and remove a test file in this profile.",
      fix: {
        human:
          "Check free space and profile folder permissions for the user and sandbox that will run telegram.",
      },
    });
  }
  const loopback = await probe();
  if (!loopback) {
    problems.push({
      id: "loopback_unavailable",
      severity: "warning",
      message: "This process could not reach its own local HTTP listener.",
      fix: {
        human:
          "For a new login use telegram auth in your own private terminal on this machine. Never enter login details in agent chat.",
      },
    });
  }
  const data = {
    version: VERSION,
    platform: process.platform,
    arch: process.arch,
    mock: isMock(),
    profileWritable,
    sessionStorage: sessionStorage(probeStore, problems),
    requireSecureStorage: requiresSecureStorage(),
    loopback,
    browserReachability: "unknown",
    profilePersistence: "unknown",
    stdinIsTTY: !!process.stdin.isTTY,
  };
  return {
    schema: 1,
    ok: !problems.some((problem) => problem.severity === "error"),
    problems,
    data,
  } satisfies SetupResult;
}

export const doctorCommand = new Command("doctor")
  .description(
    "Check local setup before login (temporary profile file and loopback HTTP, no Telegram connection)"
  )
  .option("--json", "Print a schema 1 setup result")
  .option(
    "--probe-store",
    "Check system store availability (may invoke external tools)"
  )
  .action(async (options: { json?: boolean; probeStore?: boolean }) => {
    const result = await diagnoseSetup(
      undefined,
      undefined,
      options.probeStore
    );
    if (options.json) {
      console.log(JSON.stringify(result));
    } else {
      const { version, platform, arch, mock, profileWritable, loopback } =
        result.data;
      console.log(
        `Better-TG-CLI ${version} (${platform}-${arch})${mock ? " [mock]" : ""}`
      );
      console.log(
        `Profile write test: ${profileWritable ? "passed" : "failed"}`
      );
      console.log(
        `Session storage: ${result.data.sessionStorage.type}${result.data.sessionStorage.type === "automatic" ? " (use --probe-store to check)" : ""}`
      );
      console.log(`Local HTTP self-test: ${loopback ? "passed" : "failed"}`);
      console.log(
        "Browser access, profile persistence and Telegram login have not been tested."
      );
      for (const problem of result.problems) {
        if ("human" in problem.fix) {
          console.log(problem.fix.human);
        }
      }
    }
    process.exitCode = setupExitCode(result);
  });
