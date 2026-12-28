# Pair a cloud profile without localhost

Use this only for a host you trust with your **entire Telegram account**. Pairing is useful when the cloud browser and CLI cannot reach each other. No port or public login page is needed. The cloud has to retain the same home directory and receive the same secret on later invocations.

A shell agent on that host may be able to read the key and use the login independently of the CLI. Pairing keeps QR and two-step verification input on your trusted device. It cannot isolate the resulting login from the cloud operator or the agent. If you cannot accept that, stop here.

## 1. Request a login in the cloud

Use a new, dedicated profile name that has never been used with any secret store. Provision a private, persistent `TG_STORAGE_KEY` (32 random bytes, standard Base64) separately through your host's secret manager. Never put it in chat, the file exchange, command arguments or the profile directory. If no suitable secret manager is available, use synthetic tests only.

```sh
export TG_PROFILE=cloud-new
export TG_REQUIRE_SECURE_STORAGE=1
telegram doctor --json --probe-store
telegram auth --pair-request request.json
```

Check that the profile is writable and that `session.enc` is secure and available. Download only the public request. Read its 32-character fingerprint directly from the trusted destination through an authenticated channel independent of the file transfer. Verify that you initiated this request. A fingerprint supplied along with an untrusted file proves nothing about its owner.

## 2. Approve on your trusted device

Use a private terminal with a current copy of Better-TG-CLI, outside the agent's control. Never run this step through an agent. The request expires after 15 minutes.

```sh
telegram auth --pair-approve request.json
```

Enter the request fingerprint, check the destination profile and type `APPROVE` if you intend to grant it a new login. Supply a new login key from [better-tg-cli.com](https://better-tg-cli.com/login), scan the terminal QR in Telegram under **Settings → Devices**, and enter your two-step password locally if needed. The command creates a new login from scratch. It cannot export an existing profile.

Keep the resulting `request.json.reply` private even though it is encrypted. Transfer only that reply to the destination. Independently supply the reply fingerprint printed in this terminal. Never share credentials, screenshots of the QR, the cloud's `pairing.jwe`, or its storage key.

## 3. Finish in the same cloud profile

```sh
telegram auth --pair-finish request.json.reply --pair-code REPLY_FINGERPRINT
telegram check --json
```

Compare the account with the one you authorized. This flow leaves the write mode unchanged. Delete the exchange files from both devices and any transfer service. The cloud must keep its encrypted profile and access to the original storage key.

## Cancellation and recovery

Before completion, use `telegram auth --pair-cancel` in the cloud to remove the pending key. **Cancelling, timing out and deleting files do not revoke an authorized Telegram login.** If the approval was interrupted, the wrong device was paired, or the account check fails, immediately terminate that login from a trusted Telegram app under **Settings → Devices**. Expiry is enforced by the CLI. Anyone with a backup of the pending key, storage key and encrypted reply may still recover the login until it is revoked.
