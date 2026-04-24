# Installing Caveman for OpenCode

Add Caveman to the `plugin` array in your `opencode.json`:

```json
{
  "plugin": ["caveman@git+https://github.com/JuliusBrussee/caveman.git"]
}
```

Restart OpenCode. Caveman auto-activates from the first response in each new session.

Verify with:
- `/caveman`
- `/caveman ultra`
- `/caveman-help`
- `/caveman-commit`
- `/caveman-review`

Disable for the current session with `normal mode` or `stop caveman`.

If you want to pin a version, use a git tag in the plugin entry.
