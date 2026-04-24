import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const VALID_MODES = [
  "off", "lite", "full", "ultra",
  "wenyan-lite", "wenyan", "wenyan-full", "wenyan-ultra",
  "commit", "review", "compress",
];

const DEFAULT_MODES = [
  "off", "lite", "full", "ultra", "wenyan-lite", "wenyan", "wenyan-ultra",
];

export const MODE_LABELS = {
  off: "OFF",
  lite: "LITE",
  full: "CAVEMAN",
  ultra: "ULTRA",
  "wenyan-lite": "WENYAN-LITE",
  wenyan: "WENYAN",
  "wenyan-full": "WENYAN",
  "wenyan-ultra": "WENYAN-ULTRA",
  commit: "COMMIT",
  review: "REVIEW",
  compress: "COMPRESS",
};

function getConfigDir() {
  if (process.env.XDG_CONFIG_HOME) {
    return path.join(process.env.XDG_CONFIG_HOME, "caveman");
  }
  if (process.platform === "win32") {
    return path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "caveman",
    );
  }
  return path.join(os.homedir(), ".config", "caveman");
}

function getConfigPath() {
  return path.join(getConfigDir(), "config.json");
}

function canonicalizeMode(mode) {
  if (typeof mode !== "string") {
    return null;
  }

  const normalizedMode = mode.toLowerCase();
  if (normalizedMode === "wenyan-full") {
    return "wenyan";
  }
  if (!VALID_MODES.includes(normalizedMode)) {
    return null;
  }
  return normalizedMode;
}

export function getDefaultMode() {
  const envMode = canonicalizeMode(process.env.CAVEMAN_DEFAULT_MODE);
  if (envMode && DEFAULT_MODES.includes(envMode)) {
    return envMode;
  }

  try {
    const config = JSON.parse(fs.readFileSync(getConfigPath(), "utf8"));
    const configMode = canonicalizeMode(config.defaultMode);
    if (configMode && DEFAULT_MODES.includes(configMode)) {
      return configMode;
    }
  } catch {
    // Invalid or missing config falls back to the built-in default.
  }

  return "full";
}

export function isDisablePrompt(text) {
  return /\b(stop|disable|deactivate|turn off)\b.*\bcaveman\b|\bcaveman\b.*\b(stop|disable|deactivate|turn off)\b|\bnormal mode\b/i.test(
    text,
  );
}

export function parseCommandMode(command) {
  const prompt = command.trim().toLowerCase();
  if (!prompt.startsWith("/caveman")) {
    return null;
  }

  const [cmd, arg = ""] = prompt.split(/\s+/, 2);

  if (cmd === "/caveman-commit") {
    return "commit";
  }
  if (cmd === "/caveman-review") {
    return "review";
  }
  if (cmd === "/caveman:compress") {
    return "compress";
  }
  if (cmd !== "/caveman" && cmd !== "/caveman:caveman") {
    return null;
  }
  if (!arg) {
    return getDefaultMode();
  }
  if (arg === "lite") {
    return "lite";
  }
  if (arg === "full") {
    return "full";
  }
  if (arg === "ultra") {
    return "ultra";
  }
  if (arg === "wenyan-lite") {
    return "wenyan-lite";
  }
  if (arg === "wenyan" || arg === "wenyan-full") {
    return "wenyan";
  }
  if (arg === "wenyan-ultra") {
    return "wenyan-ultra";
  }
  return null;
}
