import { Command } from "commander";

import { positiveInt } from "../args.js";
import { auditLog } from "../audit.js";
import {
  getClient,
  reactToMessage,
  disconnectClient,
  chatRef,
} from "../client.js";
import chalk from "../colors.js";
import { fail, usageError } from "../errors.js";
import { formatJson } from "../formatters/json.js";
import { assertWriteEnabled } from "../guard.js";
import ora from "../spinner.js";

const parseReactionEmojis = (values: string[]): string[] => [
  ...new Set(
    values
      .flatMap((value) => value.split(/[,\s]+/))
      .map((value) => value.trim())
      .filter(Boolean)
  ),
];

export const reactCommand = new Command("react")
  .description(
    "Replace your reactions on a message with the full list of emojis (or clear them with --remove)"
  )
  .argument("<chat>", "Chat name, username (@user), or ID")
  .argument(
    "<messageId>",
    "Message ID (the #number shown by `telegram read`)",
    positiveInt
  )
  .argument(
    "[emojis...]",
    "One or more emoji reactions, e.g. 👍 ❤️ 🔥 (comma-separated allowed; omit with --remove)"
  )
  .option("--big", "Play the big / animated reaction effect")
  .option("--remove", "Remove your reactions from the message")
  .option("--json", "Output as JSON")
  .action(async (chat, messageId, emojiArgs: string[], options) => {
    const id: number = messageId;
    const emojis = parseReactionEmojis(emojiArgs);
    if (!emojis.length && !options.remove) {
      fail(
        usageError(
          "Provide one or more emoji reactions, or use --remove to clear your reactions"
        )
      );
    }
    await assertWriteEnabled();

    const spinner = ora(
      options.remove
        ? `Removing reactions on #${id}...`
        : `Reacting ${emojis.join(" ")} to #${id}...`
    ).start();

    try {
      const client = await getClient();
      const result = await reactToMessage(client, chat, id, emojis, {
        big: options.big,
        remove: options.remove,
      });

      auditLog({
        timestamp: new Date().toISOString(),
        command: "react",
        target: chat,
        message: `#${id} ${result.removed ? "(removed)" : result.emojis.join(" ")}`,
        result: { success: true },
      });

      spinner.stop();

      if (options.json) {
        console.log(
          formatJson({
            ok: true,
            action: "react",
            ...(await chatRef(client, chat)),
            chat: result.chatTitle,
            messageId: id,
            ...result,
          })
        );
      } else if (result.removed) {
        console.log(
          chalk.green(
            `✓ Removed your reactions on #${id} in "${result.chatTitle}"`
          )
        );
      } else {
        console.log(
          chalk.green(
            `✓ Reacted ${result.emojis.join(" ")} to #${id} in "${result.chatTitle}"`
          )
        );
      }

      await disconnectClient();
    } catch (error) {
      auditLog({
        timestamp: new Date().toISOString(),
        command: "react",
        target: chat,
        message: `#${id} ${options.remove ? "(remove)" : emojis.join(" ")}`,
        result: {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        },
      });
      fail(error, spinner, "Failed to react");
    }
  });
