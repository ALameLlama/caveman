import fs from 'node:fs';
import path from 'node:path';

import { getOpencodeConfigDir } from './paths.mjs';
import { loadSkillText } from './sources.mjs';

export const DEFAULT_MODE = 'full';
export const DEFAULT_STATE = { enabled: true, mode: DEFAULT_MODE };

const VALID_MODES = new Set([
  'off',
  'lite',
  'full',
  'ultra',
  'wenyan-lite',
  'wenyan',
  'wenyan-full',
  'wenyan-ultra',
]);

export function isDisablePrompt(text = '') {
  return /\b(normal mode|stop caveman|disable caveman)\b/i.test(text);
}

export function getStateFile(env = process.env) {
  return path.join(getOpencodeConfigDir(env), 'caveman', 'state.json');
}

export function loadPersistedStates(env = process.env) {
  const file = getStateFile(env);

  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));

    if (parsed && typeof parsed === 'object' && parsed.sessions && typeof parsed.sessions === 'object') {
      return parsed;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      return { sessions: {} };
    }
  }

  return { sessions: {} };
}

function normalizeMode(mode) {
  if (!VALID_MODES.has(mode)) {
    return DEFAULT_MODE;
  }

  if (mode === 'wenyan-full') {
    return 'wenyan';
  }

  return mode;
}

function getCavemanConfigDir(env = process.env) {
  if (env.XDG_CONFIG_HOME) {
    return path.resolve(env.XDG_CONFIG_HOME, 'caveman');
  }

  if (process.platform === 'win32' && env.APPDATA) {
    return path.resolve(env.APPDATA, 'caveman');
  }

  return path.resolve(env.HOME || '', '.config', 'caveman');
}

function getDefaultMode(env = process.env) {
  const envMode = normalizeMode((env.CAVEMAN_DEFAULT_MODE || '').trim().toLowerCase());

  if ((env.CAVEMAN_DEFAULT_MODE || '').trim() && VALID_MODES.has((env.CAVEMAN_DEFAULT_MODE || '').trim().toLowerCase())) {
    return envMode;
  }

  try {
    const configPath = path.join(getCavemanConfigDir(env), 'config.json');
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const configured = String(parsed.defaultMode || '').trim().toLowerCase();

    if (VALID_MODES.has(configured)) {
      return normalizeMode(configured);
    }
  } catch {}

  return DEFAULT_MODE;
}

export function getSessionState(store, sessionID) {
  const saved = store?.sessions?.[sessionID] || {};
  const defaultMode = store?.defaultMode || DEFAULT_MODE;
  const mode = normalizeMode(saved.mode ?? defaultMode);

  return {
    enabled: saved.enabled ?? mode !== 'off',
    mode,
  };
}

export function setSessionState(store, sessionID, next) {
  const current = getSessionState(store, sessionID);
  const merged = {
    enabled: next.enabled ?? current.enabled,
    mode: normalizeMode(next.mode ?? current.mode),
  };

  store.sessions[sessionID] = merged;
  return merged;
}

export function savePersistedStates(store, env = process.env) {
  const file = getStateFile(env);
  const latest = loadPersistedStates(env);
  const merged = {
    sessions: {
      ...latest.sessions,
      ...store.sessions,
    },
  };

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(merged, null, 2));
  store.sessions = merged.sessions;
}

export function buildSystemPrompt(mode) {
  return `Selected level: ${normalizeMode(mode)}\n\n${loadSkillText('caveman')}`;
}

export function createStateStore(env = process.env) {
  const persisted = loadPersistedStates(env);

  return {
    ...persisted,
    defaultMode: getDefaultMode(env),
  };
}
