import { qrLoginDriver, renderQr, revokeSession } from "../auth.js";
import { fetchInviteCredentials } from "../broker.js";
import {
  requestPairing,
  cancelPairing,
  finishPairing,
  prepareApproval,
} from "../cloud-pair.js";
import { prompt, promptHidden } from "../prompt.js";

export interface PairOptions {
  pairRequest?: string;
  pairApprove?: string;
  pairFinish?: string;
  pairCode?: string;
  pairCancel?: boolean;
}

export async function runPairing(options: PairOptions) {
  const { pairRequest, pairApprove, pairFinish, pairCode, pairCancel } =
    options;
  const actions = [pairRequest, pairApprove, pairFinish, pairCancel].filter(
    (x) => x !== undefined
  );
  if (!actions.length && pairCode === undefined) {
    return false;
  }
  if (
    actions.length !== 1 ||
    Object.keys(options).some((k) => !k.startsWith("pair")) ||
    (pairFinish === undefined) !== (pairCode === undefined)
  ) {
    throw new Error(
      "Choose one pairing action. Only --pair-finish requires --pair-code. Do not mix pairing and normal login options."
    );
  }
  if (pairRequest) {
    const { id, until } = await requestPairing(pairRequest);
    console.log(
      "Public request written. Verify this fingerprint independently on the trusted device:",
      id
    );
    console.log("Expires at", new Date(until).toISOString());
  } else if (pairCancel) {
    cancelPairing();
    console.log(
      "Request removed. Revoke any unfinished login in Telegram Settings → Devices."
    );
  } else if (pairFinish && pairCode) {
    await finishPairing(pairFinish, pairCode);
    console.log(
      "Encrypted login saved. Run telegram check --json in this profile to verify the account."
    );
  } else if (pairApprove) {
    await approve(pairApprove);
  } else {
    throw new Error(
      "Provide a non-empty pairing file path and fingerprint where required."
    );
  }
  return true;
}

async function approve(path: string) {
  if (!process.stdin.isTTY || !process.stdout.isTTY || !process.stderr.isTTY) {
    throw new Error(
      "Approve only in your own private terminal with no redirection."
    );
  }
  console.error(
    "This grants the destination a full Telegram session. Anyone controlling that host may use your account. Never approve a request from someone else."
  );
  const code = await prompt(
    "Enter the fingerprint from your own cloud terminal: "
  );
  const pairing = await prepareApproval(path, code);
  console.error("Destination profile:", pairing.name);
  if (
    (await prompt(
      "Type APPROVE to create a new Telegram login for this profile: "
    )) !== "APPROVE"
  ) {
    throw new Error("Pairing cancelled.");
  }
  process.env.TG_TRANSPORT ||= "auto";
  process.env.TG_READ_ONLY = "1";
  process.env.TG_LOG_LEVEL = "none";
  const invite = await promptHidden(
    "Enter a new login key from better-tg-cli.com: "
  );
  if (!invite || Date.now() >= pairing.until) {
    throw new Error("Missing login key or expired request.");
  }
  const creds = await fetchInviteCredentials(invite);
  const remaining = pairing.until - Date.now();
  if (remaining <= 0) {
    throw new Error("Pairing expired.");
  }
  const { session } = await qrLoginDriver().login(creds, {
    signal: AbortSignal.timeout(remaining),
    onQr(url) {
      console.error(
        `Scan in Telegram Settings → Devices → Link Desktop Device.\n${renderQr(url)}`
      );
    },
    password: async () =>
      await promptHidden("Enter your Telegram 2FA password: "),
    onPasswordError() {
      console.error("Incorrect password. Try again.");
    },
  });
  let fingerprint: string;
  try {
    fingerprint = await pairing.seal(creds.apiId, session);
  } catch {
    try {
      await revokeSession(session, creds);
    } catch {
      throw new Error(
        "Reply failed. Revoke the new login in Telegram Settings → Devices now."
      );
    }
    throw new Error("Could not save the reply. The new login was revoked.");
  }
  console.log(
    "Encrypted reply written next to the request (.reply). Verify its fingerprint on the destination:",
    fingerprint
  );
  console.log(
    "If pairing fails or expires, revoke this login in Telegram Settings → Devices."
  );
}
