import fs from 'node:fs';

import { sourcePath } from './paths.mjs';

export const SKILL_SOURCES = {
  caveman: sourcePath('skills', 'caveman', 'SKILL.md'),
  'caveman-commit': sourcePath('skills', 'caveman-commit', 'SKILL.md'),
  'caveman-review': sourcePath('skills', 'caveman-review', 'SKILL.md'),
  'caveman-help': sourcePath('skills', 'caveman-help', 'SKILL.md'),
  'caveman-compress': sourcePath('caveman-compress', 'SKILL.md'),
};

export const COMMAND_SOURCES = {
  caveman: sourcePath('commands', 'caveman.toml'),
  'caveman-commit': sourcePath('commands', 'caveman-commit.toml'),
  'caveman-review': sourcePath('commands', 'caveman-review.toml'),
  'caveman-help': sourcePath('skills', 'caveman-help', 'SKILL.md'),
  'caveman:compress': sourcePath('caveman-compress', 'SKILL.md'),
};

export function readSource(file) {
  return fs.readFileSync(file, 'utf8');
}

export function loadSkillText(name) {
  const file = SKILL_SOURCES[name];

  if (!file) {
    throw new Error(`Unknown caveman skill: ${name}`);
  }

  return readSource(file);
}

export function parseTomlCommand(source) {
  const command = {};

  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^(description|prompt)\s*=\s*"([\s\S]*)"$/);

    if (!match) {
      continue;
    }

    const value = match[2]
      .replace(/\\"/g, '"')
      .replace(/\\n/g, '\n');

    if (match[1] === 'prompt') {
      command.template = value;
    } else {
      command[match[1]] = value;
    }
  }

  return command;
}

export function renderCommandMarkdown(name, source) {
  const contents = readSource(source);

  if (!source.endsWith('.toml')) {
    return contents;
  }

  const command = parseTomlCommand(contents);
  const frontmatter = [];

  if (command.description) {
    frontmatter.push(`description: ${command.description}`);
  }

  const header = frontmatter.length > 0
    ? `---\n${frontmatter.join('\n')}\n---\n\n`
    : '';

  return `${header}${command.template || ''}`;
}
