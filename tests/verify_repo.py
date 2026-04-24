#!/usr/bin/env python3
"""Local verification runner for caveman install surfaces."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class CheckFailure(RuntimeError):
    pass


def section(title: str) -> None:
    print(f"\n== {title} ==")


def ensure(condition: bool, message: str) -> None:
    if not condition:
        raise CheckFailure(message)


def run(
    args: list[str],
    *,
    cwd: Path = ROOT,
    env: dict[str, str] | None = None,
    check: bool = True,
) -> subprocess.CompletedProcess[str]:
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)
    result = subprocess.run(
        args,
        cwd=cwd,
        env=merged_env,
        text=True,
        capture_output=True,
        check=False,
    )
    if check and result.returncode != 0:
        raise CheckFailure(
            f"Command failed ({result.returncode}): {' '.join(args)}\n"
            f"stdout:\n{result.stdout}\n"
            f"stderr:\n{result.stderr}"
        )
    return result


def read_json(path: Path) -> object:
    return json.loads(path.read_text())


def verify_synced_files() -> None:
    section("Synced Files")
    skill_source = ROOT / "skills/caveman/SKILL.md"
    rule_source = ROOT / "rules/caveman-activate.md"

    skill_copies = [
        ROOT / "caveman/SKILL.md",
        ROOT / "plugins/caveman/skills/caveman/SKILL.md",
        ROOT / ".cursor/skills/caveman/SKILL.md",
        ROOT / ".windsurf/skills/caveman/SKILL.md",
    ]
    for copy in skill_copies:
        ensure(copy.read_text() == skill_source.read_text(), f"Skill copy mismatch: {copy}")

    rule_copies = [
        ROOT / ".clinerules/caveman.md",
        ROOT / ".github/copilot-instructions.md",
    ]
    for copy in rule_copies:
        ensure(copy.read_text() == rule_source.read_text(), f"Rule copy mismatch: {copy}")

    with zipfile.ZipFile(ROOT / "caveman.skill") as archive:
        ensure("caveman/SKILL.md" in archive.namelist(), "caveman.skill missing caveman/SKILL.md")
        ensure(
            archive.read("caveman/SKILL.md").decode("utf-8") == skill_source.read_text(),
            "caveman.skill payload mismatch",
        )

    print("Synced copies and caveman.skill zip OK")


def verify_manifests_and_syntax() -> None:
    section("Manifests And Syntax")

    package = read_json(ROOT / "package.json")
    ensure(package["main"] == ".opencode/plugins/caveman.js", "package.json main must point to OpenCode plugin")

    plugin_dir_entries = sorted(path.name for path in (ROOT / ".opencode/plugins").iterdir())
    ensure(plugin_dir_entries == ["caveman.js"], f".opencode/plugins must only contain caveman.js: {plugin_dir_entries}")

    manifest_paths = [
        ROOT / "package.json",
        ROOT / ".agents/plugins/marketplace.json",
        ROOT / ".claude-plugin/plugin.json",
        ROOT / ".claude-plugin/marketplace.json",
        ROOT / ".codex/hooks.json",
        ROOT / "gemini-extension.json",
        ROOT / "plugins/caveman/.codex-plugin/plugin.json",
    ]
    for path in manifest_paths:
        read_json(path)

    run(["node", "--check", "hooks/caveman-config.js"])
    run(["node", "--check", ".opencode/caveman-config.js"])
    run(["node", "--check", "hooks/caveman-activate.js"])
    run(["node", "--check", "hooks/caveman-mode-tracker.js"])
    run(["node", "--check", ".opencode/plugins/caveman.js"])
    run(["node", "--check", ".opencode/caveman-prompt.js"])
    run(["bash", "-n", "hooks/install.sh"])
    run(["bash", "-n", "hooks/uninstall.sh"])
    run(["bash", "-n", "hooks/caveman-statusline.sh"])

    # Ensure install/uninstall scripts include caveman-config.js
    install_sh = (ROOT / "hooks/install.sh").read_text()
    uninstall_sh = (ROOT / "hooks/uninstall.sh").read_text()
    ensure("caveman-config.js" in install_sh, "install.sh missing caveman-config.js")
    ensure("caveman-config.js" in uninstall_sh, "uninstall.sh missing caveman-config.js")

    print("JSON manifests and JS/bash syntax OK")


def verify_opencode_caveman_config_behavior() -> None:
    section("OpenCode Caveman Config")

    helper_source = (ROOT / ".opencode/caveman-config.js").read_text()
    ensure("safeWriteFlag" not in helper_source, "OpenCode helper should not include safeWriteFlag")
    ensure("readFlag" not in helper_source, "OpenCode helper should not include readFlag")

    with tempfile.TemporaryDirectory(prefix="opencode-caveman-config-") as temp_root:
        temp_root_path = Path(temp_root)
        xdg_config_home = temp_root_path / "xdg-config"
        hermetic_xdg_config_home = temp_root_path / "missing-xdg-config"
        appdata = temp_root_path / "appdata"
        home = temp_root_path / "home"
        xdg_config_home.mkdir(parents=True)
        hermetic_xdg_config_home.mkdir(parents=True)
        appdata.mkdir(parents=True)
        home.mkdir(parents=True)

        config_dir = xdg_config_home / "caveman"
        config_dir.mkdir()
        (config_dir / "config.json").write_text('{"defaultMode":"ultra"}\n')

        behavior_check = """
import assert from 'node:assert/strict';
import { VALID_MODES, MODE_LABELS, getDefaultMode, isDisablePrompt, parseCommandMode } from './.opencode/caveman-config.js';
import * as pluginModule from './.opencode/plugins/caveman.js';

process.env.APPDATA = process.env.TEST_APPDATA;
process.env.HOME = process.env.TEST_HOME;
process.env.XDG_CONFIG_HOME = process.env.TEST_HERMETIC_XDG_CONFIG_HOME;
process.env.CAVEMAN_DEFAULT_MODE = 'compress';

assert.equal(getDefaultMode(), 'full');
assert.equal(parseCommandMode('/caveman'), 'full');
assert.equal(parseCommandMode('/caveman full'), 'full');
assert.equal(parseCommandMode('/caveman ultrra'), null);
assert.equal(parseCommandMode('/caveman wenyan'), 'wenyan');
assert.equal(parseCommandMode('/caveman wenyan-full'), 'wenyan');
assert.equal(parseCommandMode('/caveman-commit'), 'commit');
assert.equal(parseCommandMode('/caveman-review'), 'review');
assert.equal(parseCommandMode('/caveman:compress README.md'), 'compress');

process.env.CAVEMAN_DEFAULT_MODE = '';
process.env.XDG_CONFIG_HOME = process.env.TEST_CONFIG_XDG_CONFIG_HOME;

assert.equal(getDefaultMode(), 'ultra');

process.env.CAVEMAN_DEFAULT_MODE = 'lite';

assert.equal(getDefaultMode(), 'lite');
assert.equal(isDisablePrompt('normal mode'), true);
assert.equal(isDisablePrompt('please stop caveman now'), true);
assert.equal(isDisablePrompt('keep caveman active'), false);

assert.equal(VALID_MODES.includes('full'), true);
assert.equal(VALID_MODES.includes('compress'), true);
assert.equal(MODE_LABELS.full, 'CAVEMAN');
assert.equal(MODE_LABELS.wenyan, 'WENYAN');
assert.equal(MODE_LABELS.compress, 'COMPRESS');

for (const mode of VALID_MODES) {
  assert.equal(typeof MODE_LABELS[mode], 'string');
}

assert.equal(typeof pluginModule.CavemanPlugin, 'function');

const instance = await pluginModule.CavemanPlugin({});

assert.equal(typeof instance.config, 'function');
assert.equal(typeof instance, 'object');

const config = {};
const configResult = await instance.config(config);
assert.equal(configResult, undefined);
assert.equal(typeof config.command.caveman.template, 'string');
assert.equal(typeof instance['tui.command.execute'], 'function');
assert.equal(typeof instance['experimental.chat.messages.transform'], 'function');

const transform = instance['experimental.chat.messages.transform'];
const execute = instance['tui.command.execute'];

process.env.CAVEMAN_DEFAULT_MODE = 'full';

const firstPass = {
  messages: [
    {
      info: { role: 'user' },
      parts: [{ type: 'text', text: 'Explain pooling' }],
    },
  ],
};

await transform({ sessionId: 's1' }, firstPass);
assert.equal(firstPass.messages[0].parts[0].text.includes('Level: full.'), true);

await execute({ sessionId: 's1', command: 'caveman', args: 'ultra' }, {});
await transform({ sessionId: 's1' }, firstPass);
assert.equal(firstPass.messages[0].parts.filter((part) => part.type === 'text' && part.text.includes('CAVEMAN MODE ACTIVE.')).length, 1);
assert.equal(firstPass.messages[0].parts[0].text.includes('Level: ultra.'), true);

const disablePass = {
  messages: [
    ...firstPass.messages,
    {
      info: { role: 'user' },
      parts: [{ type: 'text', text: 'normal mode' }],
    },
  ],
};

await transform({ sessionId: 's1' }, disablePass);
assert.equal(disablePass.messages[0].parts.some((part) => part.type === 'text' && part.text.includes('CAVEMAN MODE ACTIVE.')), false);

await execute({ sessionId: 's1', command: 'caveman', args: 'lite' }, {});
const reactivatePass = {
  messages: [
    ...disablePass.messages,
    {
      info: { role: 'user' },
      parts: [{ type: 'text', text: 'Try again' }],
    },
  ],
};

await transform({ sessionId: 's1' }, reactivatePass);
assert.equal(reactivatePass.messages[0].parts[0].text.includes('Level: lite.'), true);

process.env.CAVEMAN_DEFAULT_MODE = 'ultra';
const defaultCommandOutput = {};
await execute({ sessionId: 's2', command: 'caveman', args: '' }, defaultCommandOutput);
assert.equal(defaultCommandOutput.template.includes('Requested mode: ultra.'), true);
"""

        run(
            ["node", "--input-type=module", "-e", behavior_check],
            env={
                "TEST_APPDATA": str(appdata),
                "TEST_CONFIG_XDG_CONFIG_HOME": str(xdg_config_home),
                "TEST_HERMETIC_XDG_CONFIG_HOME": str(hermetic_xdg_config_home),
                "TEST_HOME": str(home),
            },
        )

    print("OpenCode caveman config behavior OK")


def verify_opencode_runtime_surface() -> None:
    section("OpenCode Runtime Surface")

    readme = (ROOT / "README.md").read_text()
    ensure("**OpenCode**" in readme, "README missing OpenCode install row")

    print("OpenCode runtime surface checks OK")


def verify_opencode_install_docs() -> None:
    section("OpenCode Install Docs")

    install_doc = ROOT / ".opencode" / "INSTALL.md"
    ensure(install_doc.exists(), ".opencode/INSTALL.md missing")
    ensure(
        '"plugin": ["caveman@git+https://github.com/JuliusBrussee/caveman.git"]' in install_doc.read_text(),
        ".opencode/INSTALL.md missing plugin-array install example",
    )

    print("OpenCode install docs OK")


def verify_powershell_static() -> None:
    section("PowerShell Static Checks")
    install_text = (ROOT / "hooks/install.ps1").read_text()
    uninstall_text = (ROOT / "hooks/uninstall.ps1").read_text()
    statusline_text = (ROOT / "hooks/caveman-statusline.ps1").read_text()

    ensure("caveman-config.js" in install_text, "install.ps1 missing caveman-config.js")
    ensure("caveman-config.js" in uninstall_text, "uninstall.ps1 missing caveman-config.js")
    ensure("caveman-statusline.ps1" in install_text, "install.ps1 missing statusline.ps1")
    ensure("caveman-statusline.ps1" in uninstall_text, "uninstall.ps1 missing statusline.ps1")
    ensure("-AsHashtable" not in install_text, "install.ps1 should stay compatible with Windows PowerShell 5.1")
    ensure(
        "powershell -ExecutionPolicy Bypass -File" in install_text,
        "install.ps1 missing PowerShell statusline command",
    )
    ensure("[CAVEMAN" in statusline_text, "caveman-statusline.ps1 missing badge output")

    print("Windows install path statically wired")


def load_compress_modules():
    sys.path.insert(0, str(ROOT / "caveman-compress"))
    import scripts.benchmark  # noqa: F401
    import scripts.cli as cli
    import scripts.compress  # noqa: F401
    import scripts.detect as detect
    import scripts.validate as validate

    return cli, detect, validate


def verify_compress_fixtures() -> None:
    section("Compress Fixtures")
    _, detect, validate = load_compress_modules()

    fixtures = sorted((ROOT / "tests/caveman-compress").glob("*.original.md"))
    ensure(fixtures, "No caveman-compress fixtures found")

    for original in fixtures:
        compressed = original.with_name(original.name.replace(".original.md", ".md"))
        ensure(compressed.exists(), f"Missing compressed fixture for {original.name}")
        result = validate.validate(original, compressed)
        ensure(result.is_valid, f"Fixture validation failed for {compressed.name}: {result.errors}")
        ensure(detect.should_compress(compressed), f"Fixture should be compressible: {compressed.name}")

    print(f"Validated {len(fixtures)} caveman-compress fixture pairs")


def verify_compress_cli() -> None:
    section("Compress CLI")

    skip_result = run(
        ["python3", "-m", "scripts", "../hooks/install.sh"],
        cwd=ROOT / "caveman-compress",
        check=False,
    )
    ensure(skip_result.returncode == 0, "compress CLI skip path should exit 0")
    ensure("Detected: code" in skip_result.stdout, "compress CLI skip path missing detection output")
    ensure(
        "Skipping: file is not natural language" in skip_result.stdout,
        "compress CLI skip path missing skip output",
    )

    missing_result = run(
        ["python3", "-m", "scripts", "../does-not-exist.md"],
        cwd=ROOT / "caveman-compress",
        check=False,
    )
    ensure(missing_result.returncode == 1, "compress CLI missing-file path should exit 1")
    ensure("File not found" in missing_result.stdout, "compress CLI missing-file output mismatch")

    print("Compress CLI skip/error paths OK")


def verify_hook_install_flow() -> None:
    section("Claude Hook Flow")

    ensure(shutil.which("node") is not None, "node is required for hook verification")
    ensure(shutil.which("bash") is not None, "bash is required for hook verification")

    with tempfile.TemporaryDirectory(prefix="caveman-verify-") as temp_root:
        temp_root_path = Path(temp_root)
        home = temp_root_path / "home"
        claude_dir = home / ".claude"
        claude_dir.mkdir(parents=True)

        existing_settings = {
            "statusLine": {"type": "command", "command": "bash /tmp/existing-statusline.sh"},
            "hooks": {"Notification": [{"hooks": [{"type": "command", "command": "echo keep-me"}]}]},
        }
        (claude_dir / "settings.json").write_text(json.dumps(existing_settings, indent=2) + "\n")

        run(["bash", "hooks/install.sh"], env={"HOME": str(home)})

        settings = read_json(claude_dir / "settings.json")
        hooks = settings["hooks"]
        ensure(settings["statusLine"]["command"] == "bash /tmp/existing-statusline.sh", "install.sh clobbered existing statusLine")
        ensure("SessionStart" in hooks, "SessionStart hook missing after install")
        ensure("UserPromptSubmit" in hooks, "UserPromptSubmit hook missing after install")

        activate = run(
            ["node", "hooks/caveman-activate.js"],
            env={"HOME": str(home)},
        )
        ensure("CAVEMAN MODE ACTIVE" in activate.stdout, "activation output missing caveman banner")
        ensure("STATUSLINE SETUP NEEDED" not in activate.stdout, "activation should stay quiet when custom statusline exists")
        ensure((claude_dir / ".caveman-active").read_text() == "full", "activation flag should default to full")

        # Test configurable default mode via CAVEMAN_DEFAULT_MODE env var
        activate_custom = run(
            ["node", "hooks/caveman-activate.js"],
            env={"HOME": str(home), "CAVEMAN_DEFAULT_MODE": "ultra"},
        )
        ensure("CAVEMAN MODE ACTIVE" in activate_custom.stdout, "activation with custom default missing banner")
        ensure((claude_dir / ".caveman-active").read_text() == "ultra", "CAVEMAN_DEFAULT_MODE=ultra should set flag to ultra")
        # Test "off" mode — activation skipped, flag removed
        activate_off = run(
            ["node", "hooks/caveman-activate.js"],
            env={"HOME": str(home), "CAVEMAN_DEFAULT_MODE": "off"},
        )
        ensure("CAVEMAN MODE ACTIVE" not in activate_off.stdout, "off mode should not emit caveman banner")
        ensure(not (claude_dir / ".caveman-active").exists(), "off mode should remove flag file")

        # Test mode tracker with /caveman when default is off — should NOT write flag
        subprocess.run(
            ["node", "hooks/caveman-mode-tracker.js"],
            cwd=ROOT,
            env={**os.environ, "HOME": str(home), "CAVEMAN_DEFAULT_MODE": "off"},
            text=True,
            input='{"prompt":"/caveman"}',
            capture_output=True,
            check=True,
        )
        ensure(not (claude_dir / ".caveman-active").exists(), "/caveman with off default should not write flag")

        # Reset back to full for subsequent tests
        (claude_dir / ".caveman-active").write_text("full")

        run(
            ["node", "hooks/caveman-mode-tracker.js"],
            env={"HOME": str(home)},
            check=True,
        )

        ultra_prompt = subprocess.run(
            ["node", "hooks/caveman-mode-tracker.js"],
            cwd=ROOT,
            env={**os.environ, "HOME": str(home)},
            text=True,
            input='{"prompt":"/caveman ultra"}',
            capture_output=True,
            check=True,
        )
        reinforcement = json.loads(ultra_prompt.stdout)
        ensure(
            reinforcement["hookSpecificOutput"]["hookEventName"] == "UserPromptSubmit",
            "mode tracker should emit UserPromptSubmit reinforcement",
        )
        ensure(
            "CAVEMAN MODE ACTIVE (ultra)" in reinforcement["hookSpecificOutput"]["additionalContext"],
            "mode tracker reinforcement missing active mode context",
        )
        ensure((claude_dir / ".caveman-active").read_text() == "ultra", "mode tracker did not record ultra")

        subprocess.run(
            ["node", "hooks/caveman-mode-tracker.js"],
            cwd=ROOT,
            env={**os.environ, "HOME": str(home)},
            text=True,
            input='{"prompt":"normal mode"}',
            capture_output=True,
            check=True,
        )
        ensure(not (claude_dir / ".caveman-active").exists(), "normal mode should remove flag file")

        (claude_dir / ".caveman-active").write_text("wenyan-ultra")
        statusline = run(
            ["bash", "hooks/caveman-statusline.sh"],
            env={"HOME": str(home)},
        )
        ensure("[CAVEMAN:WENYAN-ULTRA]" in statusline.stdout, "statusline badge output mismatch")

        reinstall = run(["bash", "hooks/install.sh"], env={"HOME": str(home)})
        ensure("Nothing to do" in reinstall.stdout, "install.sh should be idempotent")

        run(["bash", "hooks/uninstall.sh"], env={"HOME": str(home)})
        settings_after = read_json(claude_dir / "settings.json")
        ensure(settings_after == existing_settings, "uninstall.sh did not restore non-caveman settings")
        ensure(not (claude_dir / ".caveman-active").exists(), "uninstall.sh should remove flag file")

    with tempfile.TemporaryDirectory(prefix="caveman-verify-fresh-") as temp_root:
        home = Path(temp_root) / "home"
        run(["bash", "hooks/install.sh"], env={"HOME": str(home)})
        claude_dir = home / ".claude"
        settings = read_json(claude_dir / "settings.json")
        ensure("statusLine" in settings, "fresh install should configure statusline")
        activate = run(["node", "hooks/caveman-activate.js"], env={"HOME": str(home)})
        ensure("STATUSLINE SETUP NEEDED" not in activate.stdout, "fresh install should not nudge for statusline")
        run(["bash", "hooks/uninstall.sh"], env={"HOME": str(home)})
        ensure(read_json(claude_dir / "settings.json") == {}, "fresh uninstall should leave empty settings")

    print("Claude hook install/uninstall flow OK")


def main() -> int:
    checks = [
        verify_synced_files,
        verify_manifests_and_syntax,
        verify_opencode_caveman_config_behavior,
        verify_opencode_runtime_surface,
        verify_opencode_install_docs,
        verify_powershell_static,
        verify_compress_fixtures,
        verify_compress_cli,
        verify_hook_install_flow,
    ]

    try:
        for check in checks:
            check()
    except CheckFailure as exc:
        print(f"\nFAIL: {exc}", file=sys.stderr)
        return 1

    print("\nAll local verification checks passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
