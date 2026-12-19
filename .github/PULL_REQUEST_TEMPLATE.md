## Summary

- What changed and why:

## Related Issues

- Fixes / relates to:

## Verification Checklist

- [ ] `node scripts/sync-host-docs.mjs --check` passes (if `templates/` or host docs changed)
- [ ] `npx tsc -p tsconfig.client.json --noEmit` passes
- [ ] `npx tsc -p tsconfig.check.json --noEmit` passes
- [ ] `npm run build` ran and `git diff --exit-code lib/` is clean (committed bundles updated)
- [ ] Unit tests pass (`npm test`, or `node --test --test-isolation=none tests/*.test.mjs` on Windows)
- [ ] `npm run smoke:cwd`, `verify-wpc9-guardrails.mjs`, `verify-wpc10-client.mjs`, `verify-wpc14-proc-endpoints.mjs`, `npm run smoke:mcp`, and `npm run smoke:pack` pass *(note: CI runs `smoke:pack` on Linux; running it locally on any OS is encouraged)*
- [ ] `README.md`, `README.zh.md`, and `CHANGELOG.md` updated (if user-facing behavior or defaults changed)
- [ ] No local scratch folders (`.claude/`, `.dsh-reports/`, `.dsh-acl-recovery/`) staged
