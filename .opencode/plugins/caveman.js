import { getDefaultMode, isDisablePrompt, parseCommandMode } from "../caveman-config.js";
import { buildBootstrap, buildCommandTemplate } from "../caveman-prompt.js";

export async function CavemanPlugin() {
  const sessionModes = new Map();

  function getSessionKey(input) {
    return input?.sessionID || input?.sessionId || input?.chatId || "default";
  }

  function syncBootstrap(messages, mode) {
    if (!Array.isArray(messages)) {
      return;
    }

    const firstUserMessage = messages.find((message) => {
      const role = message?.info?.role || message?.role;
      return role === "user";
    });
    if (!firstUserMessage) {
      return;
    }

    const parts = Array.isArray(firstUserMessage.parts) ? firstUserMessage.parts : [];
    const contentParts = parts.filter(
      (part) => !(part?.type === "text" && typeof part.text === "string" && part.text.includes("CAVEMAN MODE ACTIVE.")),
    );

    if (mode === "off") {
      firstUserMessage.parts = contentParts;
      return;
    }

    firstUserMessage.parts = [
      { type: "text", text: buildBootstrap(mode) },
      ...contentParts,
    ];
  }

  function getLatestUserText(messages) {
    const userMessages = messages.filter((message) => (message?.info?.role || message?.role) === "user");
    const latestUserMessage = userMessages[userMessages.length - 1];
    if (!latestUserMessage || !Array.isArray(latestUserMessage.parts)) {
      return "";
    }

    return latestUserMessage.parts
      .filter(
        (part) => part?.type === "text"
          && typeof part.text === "string"
          && !part.text.includes("CAVEMAN MODE ACTIVE."),
      )
      .map((part) => part.text)
      .join("\n");
  }

  return {
    config(config = {}) {
      const commands = { ...(config.command || {}) };

      commands.caveman = {
        description: "Switch Caveman mode",
        template: "Enable Caveman mode: $ARGUMENTS",
      };
      commands["caveman-commit"] = {
        description: "Generate terse commit message",
        template: buildCommandTemplate("caveman-commit"),
      };
      commands["caveman-review"] = {
        description: "Generate terse review comments",
        template: buildCommandTemplate("caveman-review"),
      };
      commands["caveman-help"] = {
        description: "Show Caveman help",
        template: buildCommandTemplate("caveman-help"),
      };
      commands["caveman:compress"] = {
        description: "Run Caveman compress workflow",
        template: "Use caveman-compress behavior for $ARGUMENTS",
      };

      config.command = commands;
      config.defaultMode = getDefaultMode();
    },

    async "tui.command.execute"(input, output = {}) {
      const text = `/${input?.command || ""}${input?.args ? ` ${input.args}` : ""}`.trim();
      const mode = parseCommandMode(text);
      const key = getSessionKey(input);

      if (mode === "off") {
        sessionModes.delete(key);
      } else if (mode) {
        sessionModes.set(key, mode);
      }

      const templateArgs = input?.args || ((input?.command === "caveman" && mode) ? mode : "");
      output.template = buildCommandTemplate(input?.command || "caveman", templateArgs);
      return output;
    },

    async "experimental.chat.messages.transform"(input, output = {}) {
      const key = getSessionKey(input);
      const messages = Array.isArray(output.messages) ? output.messages : [];
      const latestUserText = getLatestUserText(messages);

      if (isDisablePrompt(latestUserText)) {
        sessionModes.set(key, "off");
        syncBootstrap(messages, "off");
        return output;
      }

      const mode = sessionModes.get(key) || getDefaultMode();
      syncBootstrap(messages, mode);

      output.messages = messages;
      return output;
    },
  };
}
