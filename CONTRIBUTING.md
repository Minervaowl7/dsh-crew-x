# Contributing to `dsh-crew-x`

Thank you for contributing to **`dsh-crew-x`**!

## Requirements

- **Node.js:** `^24.22.3 || >=26.13.1`
- **pnpm:** `pnpm@11.x` (matches `packageManager` in `package.json`)
- **DeepSeek Harness (for integration checks):** `0.3.0-rc.3 ~ 0.4.x`

## Local Setup

```bash
git clone https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x.git
cd dsh-crew-x
pnpm install
npm run build
```

## Single-Source Playbook Rule

All 4 host playbooks (`claude`, `codex`, `agy`, `grok`) are generated from `templates/`. Do **not** edit generated host doc copies directly:

1. Edit the source template under `templates/`.
2. Run `node scripts/sync-host-docs.mjs`.
3. Confirm `node scripts/sync-host-docs.mjs --check` exits `0`.

## Local Verification Gates

Run these checks before opening a pull request (matching [.github/workflows/ci.yml](.github/workflows/ci.yml)):

```bash
node scripts/sync-host-docs.mjs --check
npx tsc -p tsconfig.client.json --noEmit
npx tsc -p tsconfig.check.json --noEmit
npm run build && git diff --exit-code lib/
npm test
npm run smoke:cwd
node scripts/verify-wpc9-guardrails.mjs
node scripts/verify-wpc10-client.mjs
node scripts/verify-wpc14-proc-endpoints.mjs
npm run smoke:mcp
npm run smoke:pack
```

> **Windows note:** `npm test` already runs `node --test --test-isolation=none tests/*.test.mjs` to avoid `spawn EPERM` in multi-process test isolation under restricted Windows sandboxes.

## Bundle & Hygiene Rules

- `lib/client.js` and `lib/server.mjs` are committed build artifacts — rebuild with `npm run build` whenever `src/` or `scripts/build-*.mjs` changes, and verify `git diff --exit-code lib/` is clean after rebuilding.
- Never introduce `eval()`, `new Function()`, or `node:vm` into `lib/server.mjs` (`smoke:mcp` enforces this to avoid false-positive `dynamic-code` scanner flags).
- Do not commit local runtime or scratch directories (`.claude/`, `.dsh-reports/`, `.dsh-acl-recovery/`, etc.).
- Keep frontend TypeScript (`src/client/`) strictly typed with zero `any`.
- When bumping a release version, keep `package.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `src/server.mjs`, `lib/server.mjs`, `CHANGELOG.md`, and the version/changelog constants in `tests/v040-release-sync.test.mjs` in sync (`smoke:pack` verifies `package.json`, `.claude-plugin/plugin.json`, `src/server.mjs`, and `lib/server.mjs`; `npm test` verifies `marketplace.json` and `CHANGELOG.md`).

## Pull Requests

- Prefer focused, single-purpose PRs targeting `main`.
- Keep changes aligned with orthogonal capability primitives rather than hardcoded orchestration policies.
- Update `README.md`, `README.zh.md`, and `CHANGELOG.md` when user-facing behavior or defaults change.
