#!/usr/bin/env node

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const { syncSkills } = await import(
    path.join(ROOT, 'plugins/caveman/.opencode-plugin/assets.mjs')
  );
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'opencode-assets-'));
  const env = { ...process.env, XDG_CONFIG_HOME: tempDir };
  const customConfigDir = path.join(tempDir, 'custom-opencode');
  const customEnv = { ...process.env, OPENCODE_CONFIG_DIR: customConfigDir };

  try {
    const firstRun = await syncSkills({ env });
    const skillsRoot = path.join(tempDir, 'opencode', 'skills');
    const commandsRoot = path.join(tempDir, 'opencode', 'commands');
    const expectedFiles = [
      'caveman/SKILL.md',
      'caveman-commit/SKILL.md',
      'caveman-review/SKILL.md',
      'caveman-help/SKILL.md',
      'caveman-compress/SKILL.md',
    ];
    const expectedCommands = [
      'caveman.md',
      'caveman-commit.md',
      'caveman-review.md',
      'caveman-help.md',
      'caveman:compress.md',
    ];

    for (const relativePath of expectedFiles) {
      assert.ok(
        fs.existsSync(path.join(skillsRoot, relativePath)),
        `Missing synced skill: ${relativePath}`
      );
    }

    for (const relativePath of expectedCommands) {
      assert.ok(
        fs.existsSync(path.join(commandsRoot, relativePath)),
        `Missing synced command: ${relativePath}`
      );
    }

    const cavemanCommand = await fsp.readFile(path.join(commandsRoot, 'caveman.md'), 'utf8');
    assert.match(cavemanCommand, /^---\ndescription: Switch caveman intensity level/m);
    assert.match(cavemanCommand, /Switch to caveman \{\{args\}\} mode\./);

    const helpCommand = await fsp.readFile(path.join(commandsRoot, 'caveman-help.md'), 'utf8');
    assert.match(helpCommand, /name:\s*caveman-help/i);

    const cavemanTarget = path.join(skillsRoot, 'caveman', 'SKILL.md');
    const before = await fsp.readFile(cavemanTarget, 'utf8');
    const secondRun = await syncSkills({ env });
    const after = await fsp.readFile(cavemanTarget, 'utf8');

    assert.strictEqual(after, before, 'caveman skill content changed after rerun');
    assert.deepStrictEqual(firstRun.unchanged, []);
    assert.deepStrictEqual(secondRun.written, []);

    const customRun = await syncSkills({ env: customEnv });
    const customSkill = path.join(customConfigDir, 'skills', 'caveman', 'SKILL.md');
    const customCommand = path.join(customConfigDir, 'commands', 'caveman.md');
    assert.ok(fs.existsSync(customSkill), 'Missing synced skill under OPENCODE_CONFIG_DIR');
    assert.ok(fs.existsSync(customCommand), 'Missing synced command under OPENCODE_CONFIG_DIR');
    assert.ok(
      customRun.written.includes(customSkill),
      'syncSkills should write into OPENCODE_CONFIG_DIR when set'
    );
    assert.ok(
      customRun.written.includes(customCommand),
      'syncSkills should sync commands into OPENCODE_CONFIG_DIR when set'
    );
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true });
  }

  console.log('test_opencode_assets passed');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
