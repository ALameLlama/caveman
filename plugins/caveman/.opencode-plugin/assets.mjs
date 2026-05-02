import fs from 'node:fs/promises';
import path from 'node:path';

import { getOpencodeConfigDir } from './paths.mjs';
import { COMMAND_SOURCES, SKILL_SOURCES, readSource, renderCommandMarkdown } from './sources.mjs';

async function writeIfChanged(file, contents) {
  try {
    const existing = await fs.readFile(file, 'utf8');

    if (existing === contents) {
      return false;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }

  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, contents);
  return true;
}

export async function syncSkills({ env = process.env } = {}) {
  const configRoot = getOpencodeConfigDir(env);
  const root = path.join(configRoot, 'skills');
  const commandsRoot = path.join(configRoot, 'commands');
  const written = [];
  const unchanged = [];

  for (const [name, source] of Object.entries(SKILL_SOURCES)) {
    const target = path.join(root, name, 'SKILL.md');
    const changed = await writeIfChanged(target, readSource(source));

    if (changed) {
      written.push(target);
    } else {
      unchanged.push(target);
    }
  }

  for (const [name, source] of Object.entries(COMMAND_SOURCES)) {
    const target = path.join(commandsRoot, `${name}.md`);
    const changed = await writeIfChanged(target, renderCommandMarkdown(name, source));

    if (changed) {
      written.push(target);
    } else {
      unchanged.push(target);
    }
  }

  return { written, unchanged };
}
