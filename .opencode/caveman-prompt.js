export function buildBootstrap(mode) {
  return [
    "CAVEMAN MODE ACTIVE.",
    `Level: ${mode}.`,
    "Respond terse like smart caveman. Technical substance exact. Only fluff die.",
    'ACTIVE EVERY RESPONSE. Off only: "stop caveman" / "normal mode".',
    "Code blocks unchanged. Security warnings and irreversible actions: write clear.",
  ].join(" ");
}

export function buildHelpCard() {
  return [
    "# Caveman Help",
    "",
    "- /caveman",
    "- /caveman lite",
    "- /caveman full",
    "- /caveman ultra",
    "- /caveman wenyan-lite",
    "- /caveman wenyan",
    "- /caveman wenyan-ultra",
    "- /caveman-commit",
    "- /caveman-review",
    "- /caveman-help",
    "- /caveman:compress <file>",
    "",
    "Disable for this session with: normal mode or stop caveman.",
  ].join("\n");
}

export function buildCommandTemplate(name, argumentsText = "") {
  if (name === "caveman-help") {
    return buildHelpCard();
  }
  if (name === "caveman-commit") {
    return "Use caveman-commit behavior. Write a terse Conventional Commit message.";
  }
  if (name === "caveman-review") {
    return "Use caveman-review behavior. Output terse actionable review comments.";
  }
  if (name === "caveman:compress") {
    return `Use caveman-compress behavior for ${argumentsText}.`;
  }

  return `Enable caveman mode for this session. Requested mode: ${argumentsText || "full"}.`;
}
