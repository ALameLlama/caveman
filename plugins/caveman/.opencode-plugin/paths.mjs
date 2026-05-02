import path from 'node:path';
import { fileURLToPath } from 'node:url';

const THIS_FILE = fileURLToPath(import.meta.url);

export const REPO_ROOT = path.resolve(path.dirname(THIS_FILE), '..', '..', '..');

export function sourcePath(...parts) {
  return path.resolve(REPO_ROOT, ...parts);
}

export function getOpencodeConfigDir(env = process.env) {
  if (env.OPENCODE_CONFIG_DIR) {
    return path.resolve(env.OPENCODE_CONFIG_DIR);
  }

  if (env.XDG_CONFIG_HOME) {
    return path.resolve(env.XDG_CONFIG_HOME, 'opencode');
  }

  if (process.platform === 'win32' && env.APPDATA) {
    return path.resolve(env.APPDATA, 'opencode');
  }

  return path.resolve(env.HOME || '', '.config', 'opencode');
}
