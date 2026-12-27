# Security Policy

## Supported Versions

| Version Line | Support Status | Target DSH Host |
|---|---|---|
| `0.8.x` | Supported (active security & bug fixes) | `>=0.3.0-rc.3 <0.5.0-0` |
| `0.7.x` | Superseded by `0.8.x` (upgrade recommended) | `>=0.3.0-rc.3 <0.4.0-0` |
| `0.6.x` | Superseded by `0.8.x` (upgrade recommended) | `>=0.3.0-rc.3 <0.4.0-0` |
| `0.5.x` | Maintenance pin only | `0.2.x` |
| `< 0.5.0` | Unsupported | — |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via one of the following channels:

1. **GitHub Security Advisories** (preferred): Open a private advisory under the repository's **Security → Advisories → Report a vulnerability** page.
2. **Maintainer contact**: Reach the maintainer through the email listed in `package.json` (`author`).

Include, when possible:

- Affected version of `dsh-crew-x`, DSH host, Node.js, and operating system
- Route / file / parameter involved and minimal reproduction steps
- Potential impact (e.g., loopback bypass, credential disclosure, sandbox escape)

## Hub HTTP Security Model (`v0.6.1+` / hardened in `v0.7.0`)

- **Loopback-only enforcement:** All 13 Hub routes validate `isLoopbackRequest(req)` (loopback peer IP, bare loopback `Host` header, and exact `Origin` host+port matching against `Host`, rejecting cross-origin requests, `Origin: null`, and `dsh-app://app` with `403`).
- **Scoped authentication:** Only the 5 routes consumed by external stdio MCP clients and `scripts/dsh-watch.mjs` (`/ping`, `/jobs*`, `/sessions*`, `/providers`, `/worker-probe`) retain `auth: 'anonymous'`. The 8 Web Settings admin routes (`/provider-test`, `/config`, `/install/status`, `/install`, `/proc-alive`, `/proc-kill`, `/vision-models`, `/presets`) use DSH `0.3.x / 0.4.x` default host authentication.
- **CSRF & MIME hardening:** Mutating `POST` routes enforce `Content-Type: application/json` (`415`), and JSON responses include `Cross-Origin-Resource-Policy: same-origin`.
- **Log & diagnostic redaction:** Hub startup logs and `hub_diagnostics` redact `?token=`, `access_token`, `api_key`, `key`, `secret`, `auth` query parameters, URL `user:pass@` userinfo, and `Authorization: Bearer` / bare `Bearer` tokens.
- **Static-scan hygiene (`v0.6.2+`):** Unused `ajv` runtime schema compilation is stripped from `lib/server.mjs` so the published MCP bundle contains zero `eval`, `new Function`, or `node:vm` usage.
