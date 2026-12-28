import { Command, Option } from "commander";

import { authenticate } from "../auth.js";
import { fetchInviteCredentials } from "../broker.js";
import { getSessionString, isConfigured, saveConfig } from "../config.js";
import { promptHidden } from "../prompt.js";
import { readTextArg } from "../text.js";
import { assertConfigDirWritable } from "../writable.js";
import { runPairing } from "./pair.js";
import type { PairOptions } from "./pair.js";

async function resolveLoginKey(value: string | true): Promise<string> {
  if (typeof value === "string") {
    return readTextArg(value).trim();
  }
  const fromEnv = process.env.TG_LOGIN_KEY || process.env.TG_INVITE;
  if (fromEnv) {
    return fromEnv.trim();
  }
  return (await promptHidden("Paste your login key: ")).trim();
}

export const authCommand = new Command("auth")
  .description(
    "Log in with your own api_id/api_hash, or with a login key from better-tg-cli.com (--login-key)"
  )
  .option(
    "--login-key [key]",
    'Log in with a login key instead of your own API keys (omit the key to be prompted; "-" reads stdin)'
  )
  .addOption(new Option("--invite [key]").hideHelp())
  .option(
    "--broker <url>",
    "Login service URL (default: built-in, or TG_BROKER_URL)"
  )
  .option("--op-vault <vault>", "Set 1Password vault for secret storage")
  .option(
    "--qr",
    "Log in by scanning a QR code in the Telegram app instead of an SMS/app code"
  )
  .option(
    "--test-dc",
    "Log in on Telegram's test servers (for development; use with TG_PROFILE)"
  )
  .option(
    "--pair-request <file>",
    "Create a public pairing request on a fresh encrypted cloud profile"
  )
  .option(
    "--pair-approve <file>",
    "Approve a new login for your cloud profile in a private terminal"
  )
  .option(
    "--pair-finish <file>",
    "Save the encrypted reply in the requesting profile"
  )
  .option(
    "--pair-code <fingerprint>",
    "Expected reply fingerprint for --pair-finish"
  )
  .option("--pair-cancel", "Discard a pending pairing request")
  .action(
    async (
      opts: PairOptions & {
        loginKey?: string | true;
        invite?: string | true;
        broker?: string;
        opVault?: string;
        testDc?: boolean;
        qr?: boolean;
      }
    ) => {
      try {
        if (await runPairing(opts)) {
          return;
        }
      } catch (error) {
        console.error(
          "Pairing failed:",
          error instanceof Error ? error.message : "Unexpected error"
        );
        process.exit(1);
      }
      if (opts.opVault) {
        saveConfig({ opVault: opts.opVault });
        console.log(`1Password vault set to: ${opts.opVault}`);
      }

      let loggedIn: boolean;
      try {
        loggedIn = isConfigured() && !!getSessionString();
      } catch (error) {
        console.error(
          `Authentication failed: ${error instanceof Error ? error.message : String(error)}`
        );
        process.exit(1);
      }
      if (loggedIn) {
        console.log(
          'Already logged in. Run "telegram check" to verify your session.'
        );
        console.log('To log in as someone else, run "telegram logout" first.');
        return;
      }

      try {
        assertConfigDirWritable();
        let invite: { apiId: number; apiHash: string } | undefined;
        const keyOpt = opts.loginKey ?? opts.invite;
        if (keyOpt) {
          const key = await resolveLoginKey(keyOpt);
          if (!key) {
            throw new Error("No login key given");
          }
          invite = await fetchInviteCredentials(key, opts.broker);
          console.log("Login key accepted.");
        }
        const client = await authenticate(invite, !!opts.testDc, !!opts.qr);
        await client.disconnect();
      } catch (error) {
        console.error(
          "Authentication failed:",
          error instanceof Error ? error.message : error
        );
        process.exit(1);
      }
    }
  );
