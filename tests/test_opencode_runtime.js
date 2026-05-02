#!/usr/bin/env node

const assert = require('assert');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const { CavemanPlugin, getCommandName, isOwnedCommand } = await import(
    path.join(ROOT, 'plugins/caveman/.opencode-plugin/index.mjs')
  );
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'opencode-runtime-'));
  const originalEnv = process.env;
  const configDir = path.join(tempDir, 'opencode-config');
  const cavemanConfigRoot = path.join(tempDir, 'caveman-config');

  process.env = {
    ...originalEnv,
    OPENCODE_CONFIG_DIR: configDir,
    XDG_CONFIG_HOME: cavemanConfigRoot,
  };

  try {
    await fs.mkdir(path.join(cavemanConfigRoot, 'caveman'), { recursive: true });
    await fs.writeFile(
      path.join(cavemanConfigRoot, 'caveman', 'config.json'),
      JSON.stringify({ defaultMode: 'ultra' })
    );

    const plugin = await CavemanPlugin({
      client: { app: { log: async () => {} } },
    });

    const config = plugin.config({ command: {} });

    for (const name of [
      'caveman',
      'caveman-commit',
      'caveman-review',
      'caveman-help',
      'caveman:compress',
    ]) {
      assert.ok(config.command[name], `Missing command config for ${name}`);
    }

    assert.strictEqual(
      config.command.caveman.description,
      'Switch caveman intensity level (lite/full/ultra/wenyan)'
    );
    assert.match(config.command.caveman.template, /Switch to caveman/);
    assert.deepStrictEqual(Object.keys(config.command['caveman-help']), ['template']);
    assert.match(config.command['caveman-help'].template, /name:\s*caveman-help/i);
    assert.deepStrictEqual(Object.keys(config.command['caveman:compress']), ['template']);
    assert.match(config.command['caveman:compress'].template, /name:\s*caveman-compress/i);

    const executeResult = await plugin['tui.command.execute'](
      { sessionID: 's1', command: 'caveman', args: 'ultra' },
      {}
    );

    assert.match(executeResult.template, /caveman skill/i);

    const compressResult = await plugin['tui.command.execute'](
      { sessionID: 's1', command: 'caveman:compress', args: '/tmp/file.md' },
      {}
    );

    assert.match(compressResult.template, /name:\s*caveman-compress/i);

    const ignoredCommand = await plugin['tui.command.execute'](
      { sessionID: 's-ignore', command: { name: 'help' }, args: '' },
      {}
    );

    assert.strictEqual(ignoredCommand, undefined);
    assert.strictEqual(isOwnedCommand(getCommandName({ name: 'caveman-help' })), true);
    assert.strictEqual(isOwnedCommand(getCommandName({ name: 'help' })), false);

    const invalidResult = await plugin['tui.command.execute'](
      { sessionID: 's-invalid', command: 'caveman', args: 'nonsense' },
      {}
    );

    assert.match(invalidResult.template, /Selected level: full/i);

    const noArgResult = await plugin['tui.command.execute'](
      { sessionID: 's-no-arg', command: 'caveman', args: '' },
      {}
    );

    assert.match(noArgResult.template, /Selected level: full/i);

    const injected = await plugin['experimental.chat.messages.transform'](
      {
        sessionID: 's1',
        messages: [{ role: 'user', content: [{ type: 'text', text: 'why test fail' }] }],
      },
      {}
    );

    assert.strictEqual(injected.messages[0].role, 'user');
    assert.match(injected.messages[0].content[0].text, /Selected level: ultra/);
    assert.match(injected.messages[0].content[0].text, /name: caveman/);
    assert.match(injected.messages[0].content[0].text, /why test fail/);

    const disabled = await plugin['experimental.chat.messages.transform'](
      {
        sessionID: 's1',
        messages: [{ role: 'user', content: [{ type: 'text', text: 'normal mode' }] }],
      },
      {}
    );

    assert.doesNotMatch(disabled.messages[0].content[0].text, /Selected level:/);

    await plugin['tui.command.execute'](
      { sessionID: 's-off-command', command: 'caveman', args: 'off' },
      {}
    );
    const offCommandTransformed = await plugin['experimental.chat.messages.transform'](
      {
        sessionID: 's-off-command',
        messages: [{ role: 'user', content: [{ type: 'text', text: 'after off' }] }],
      },
      {}
    );

    assert.doesNotMatch(offCommandTransformed.messages[0].content[0].text, /Selected level:/);

    const multiTurn = await plugin['experimental.chat.messages.transform'](
      {
        sessionID: 's-multi',
        messages: [
          { role: 'user', content: [{ type: 'text', text: 'old question' }] },
          { role: 'assistant', content: [{ type: 'text', text: 'old answer' }] },
          { role: 'user', content: [{ type: 'text', text: 'new question' }] },
        ],
      },
      {}
    );

    assert.doesNotMatch(multiTurn.messages[0].content[0].text, /Selected level:/);
    assert.match(multiTurn.messages[2].content[0].text, /Selected level: ultra/);
    assert.match(multiTurn.messages[2].content[0].text, /new question/);

    const pluginA = await CavemanPlugin({
      client: { app: { log: async () => {} } },
    });
    const pluginB = await CavemanPlugin({
      client: { app: { log: async () => {} } },
    });

    await pluginA['tui.command.execute'](
      { sessionID: 's2', command: 'caveman', args: 'lite' },
      {}
    );
    await pluginB['tui.command.execute'](
      { sessionID: 's3', command: 'caveman', args: 'ultra' },
      {}
    );

    const defaultModeInjected = await plugin['experimental.chat.messages.transform'](
      {
        sessionID: 's-default',
        messages: [{ role: 'user', content: [{ type: 'text', text: 'new session' }] }],
      },
      {}
    );

    assert.match(defaultModeInjected.messages[0].content[0].text, /Selected level: ultra/);

    await fs.writeFile(
      path.join(cavemanConfigRoot, 'caveman', 'config.json'),
      JSON.stringify({ defaultMode: 'off' })
    );

    const offPlugin = await CavemanPlugin({
      client: { app: { log: async () => {} } },
    });
    const offTransformed = await offPlugin['experimental.chat.messages.transform'](
      {
        sessionID: 's-off',
        messages: [{ role: 'user', content: [{ type: 'text', text: 'fresh session' }] }],
      },
      {}
    );

    assert.doesNotMatch(offTransformed.messages[0].content[0].text, /Selected level:/);

    const stateFile = path.join(configDir, 'caveman', 'state.json');
    const persisted = JSON.parse(await fs.readFile(stateFile, 'utf8'));

    assert.deepStrictEqual(persisted.sessions.s2, { enabled: true, mode: 'lite' });
    assert.deepStrictEqual(persisted.sessions.s3, { enabled: true, mode: 'ultra' });
  } finally {
    process.env = originalEnv;
    await fs.rm(tempDir, { recursive: true, force: true });
  }

  console.log('test_opencode_runtime passed');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
