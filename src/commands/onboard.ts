import { spawn } from "node:child_process";

import { Command } from "commander";

import { CliError } from "../errors.js";
import type { OnboardEvent, OnboardOptions } from "../onboard.js";
import { checkStoredSession, openSetupPage } from "../setup.js";
import { assertConfigDirWritable } from "../writable.js";

const HUMAN: Record<OnboardEvent["event"], (e: never) => string> = {
  url: (e: { url: string }) =>
    `Open this page to log in (it stays on this computer): ${e.url}`,
  waiting_invite: () => "Waiting for a login key or API keys on the page…",
  waiting_scan: () =>
    "Waiting for the QR scan (Telegram → Settings → Devices → Link Desktop Device)…",
  need_password: () =>
    "Waiting for the two-step verification password on the page…",
  logged_in: (e: { user: { name: string; username?: string } }) =>
    `Logged in as ${e.user.name}${e.user.username ? ` (@${e.user.username})` : ""}. Session saved.`,
  waiting_mode: () =>
    "Waiting for the user to choose on the page what you may do: read-only, ask before each write, or write freely…",
  mode: (e: { mode: string; until?: string }) =>
    `Write mode: ${e.mode}${e.until ? ` until ${new Date(e.until).toLocaleString()}` : ""}.`,
  done: (e: { user?: { name: string; username?: string }; mode?: string }) =>
    e.user
      ? `Done: ${e.user.name}${e.user.username ? ` (@${e.user.username})` : ""}, write mode ${e.mode ?? "read-only"}.`
      : `Done: write mode ${e.mode ?? "unchanged"}.`,
  error: (e: { message: string }) =>
    `Login failed: ${e.message}. The page offers a retry.`,
};

export function openBrowser(url: string): void {
  const [cmd, ...args] =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["rundll32", "url.dll,FileProtocolHandler", url]
        : ["xdg-open", url];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true, windowsHide: true })
      .on("error", () => {})
      .unref();
  } catch {}
}

const PAGE_HINT_MS = 30_000;

export function watchPage(
  json: boolean,
  diagnostics: boolean,
  report: (line: string) => void
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(timer);
  const progress: NonNullable<OnboardOptions["onPageProgress"]> = (stage) => {
    stop();
    if (diagnostics) {
      report(JSON.stringify({ event: stage }));
    }
    if (stage === "page_active" || (json && !diagnostics)) {
      return;
    }
    timer = setTimeout(() => {
      const message =
        stage === "listener_ready"
          ? "No request for the login page yet. The browser may be isolated from this process. If the page cannot open, cancel and use telegram auth in your own private terminal on this same machine. Never send login details in chat."
          : "The login page was requested but has not polled for state. Check that the page loaded and JavaScript is enabled.";
      report(
        diagnostics
          ? JSON.stringify({ event: "page_wait", stage, message })
          : message
      );
    }, PAGE_HINT_MS);
  };
  return { progress, stop };
}

export const onboardCommand = new Command("onboard")
  .description(
    "Guided login for agents: opens a local page where you get a login key (or use your own keys), scan a QR code and enter your 2FA password; the agent never sees any of it"
  )
  .option(
    "--json",
    "Print progress as JSON lines (events: already_logged_in, session_expired, url, waiting_invite, waiting_scan, need_password, logged_in, waiting_mode, mode, done, error, timeout)"
  )
  .option(
    "--diagnostics",
    "Report local page progress as JSON lines on stderr without the login URL"
  )
  .option("--no-open", "Don't open the browser, just print the URL")
  .option("--timeout <minutes>", "Give up after this many minutes", "15")
  .option(
    "--broker <url>",
    "Login service URL (default: built-in, or TG_BROKER_URL)"
  )
  .option(
    "--test-dc",
    "Log in on Telegram's test servers (for development; use with TG_PROFILE)"
  )
  .action(
    async (opts: {
      json?: boolean;
      open: boolean;
      diagnostics?: boolean;
      timeout: string;
      broker?: string;
      testDc?: boolean;
    }) => {
      let timer: ReturnType<typeof setTimeout> | undefined = undefined;
      const page = watchPage(!!opts.json, !!opts.diagnostics, (line) =>
        console.error(line)
      );
      const emit = (e: OnboardEvent) => {
        if (e.event !== "url" && e.event !== "waiting_invite") {
          page.stop();
        }
        console.log(
          opts.json
            ? JSON.stringify(e)
            : (HUMAN[e.event] as (x: OnboardEvent) => string)(e)
        );
        if (e.event === "logged_in" && timer) {
          clearTimeout(timer);
        }
      };

      let state: Awaited<ReturnType<typeof checkStoredSession>>["state"];
      let checked: string | undefined;
      try {
        assertConfigDirWritable();
        ({ state, snapshot: checked } = await checkStoredSession());
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (opts.json) {
          emit({
            event: "error",
            message,
            ...(error instanceof CliError ? { code: error.code } : {}),
          });
        } else {
          console.error(
            `${message}\nNothing changed. Run "telegram onboard" again once this is fixed.`
          );
        }
        process.exit(1);
      }
      if (state === "alive") {
        console.log(
          opts.json
            ? JSON.stringify({ event: "already_logged_in" })
            : 'Already logged in. Check with "telegram whoami"; "telegram logout" first to switch accounts.'
        );
        return;
      }
      if (state === "expired") {
        console.log(
          opts.json
            ? JSON.stringify({ event: "session_expired" })
            : "The stored login no longer works (logged out elsewhere or revoked). Starting a new login."
        );
      }
      const minutes = Number(opts.timeout);
      if (!(minutes > 0)) {
        console.error(`Invalid --timeout "${opts.timeout}"`);
        process.exit(2);
      }
      if (process.env.SSH_CONNECTION && !opts.diagnostics) {
        console.error(
          "Note: over SSH the page on 127.0.0.1 is only reachable on this machine. Forward the port " +
            '(ssh -L <port>:127.0.0.1:<port>) or run "telegram auth --qr" in a terminal here instead.'
        );
      }

      const session = await openSetupPage({
        onPageProgress: page.progress,
        emit,
        testDc: opts.testDc,
        broker: opts.broker,
        checkedSession: checked,
      });
      if (opts.open) {
        openBrowser(session.url);
      }

      timer = setTimeout(() => {
        console.log(
          opts.json
            ? JSON.stringify({ event: "timeout" })
            : `Timed out after ${minutes} min; run "telegram onboard" again.`
        );
        session.close();
        process.exit(1);
      }, minutes * 60_000);
      const onSignal = () => {
        session.close();
        process.exit(130);
      };
      process.once("SIGINT", onSignal);
      process.once("SIGTERM", onSignal);

      await session.done;
      clearTimeout(timer);
      await new Promise((r) => setTimeout(r, 2500));
      session.close();
      process.exit(0);
    }
  );
