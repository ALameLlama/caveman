#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const PACKAGE_JSON = path.join(ROOT, 'package.json');

const REQUIRED_PATHS = [
  './plugins/caveman/.opencode-plugin/index.mjs',
  './plugins/caveman/.opencode-plugin/paths.mjs',
  './plugins/caveman/.opencode-plugin/sources.mjs',
  './skills/caveman/SKILL.md',
  './skills/caveman-commit/SKILL.md',
  './skills/caveman-review/SKILL.md',
  './skills/caveman-help/SKILL.md',
  './caveman-compress/SKILL.md',
  './commands/caveman.toml',
  './commands/caveman-commit.toml',
  './commands/caveman-review.toml',
];

assert.ok(fs.existsSync(PACKAGE_JSON), 'Missing required path: ./package.json');

const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON, 'utf8'));

assert.strictEqual(pkg.name, 'caveman');
assert.ok(!Object.prototype.hasOwnProperty.call(pkg, 'type'));
assert.strictEqual(pkg.main, './plugins/caveman/.opencode-plugin/index.mjs');
assert.deepStrictEqual(pkg.exports, {
  '.': './plugins/caveman/.opencode-plugin/index.mjs',
});

for (const relativePath of REQUIRED_PATHS) {
  assert.ok(
    fs.existsSync(path.join(ROOT, relativePath)),
    `Missing required path: ${relativePath}`
  );
}

console.log('test_opencode_package passed');
