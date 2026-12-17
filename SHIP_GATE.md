# Ship Gate

> No repo is "done" until every applicable line is checked.

**Tags:** `[all]` every repo · `[npm]` `[pypi]` `[vsix]` `[desktop]` `[container]` published artifacts · `[mcp]` MCP servers · `[cli]` CLI tools

---

## A. Security Baseline

- [x] `[all]` SECURITY.md exists (GitHub Private Vulnerability Reporting, supported versions, response timeline) (2026-12-17)
- [x] `[all]` README includes threat model paragraph (data touched, data NOT touched, permissions required) (2026-12-17)
- [x] `[all]` No secrets, tokens, or credentials in source or diagnostics output (2026-12-17)
- [x] `[all]` No telemetry by default — zero telemetry, analytics, or phone-home calls (2026-12-17)

### Default safety posture

- [ ] `[cli|mcp|desktop]` SKIP: Read-only dramaturgical companion for `.storyboard.json` Project Packs — zero destructive host OS actions (`destructiveHint: false` on all 11 tools)
- [x] `[cli|mcp|desktop]` File operations constrained to known directories (2026-12-17) — zero `.storyboard.json` writes; optional SQLite Nexus (`SENSOR_DRAMATURG_NEXUS_DB`) confined strictly inside `WorkspaceSandbox` (`fs.realpathSync` prefix + symlink escape & UNC block)
- [x] `[mcp]` Network egress off by default (2026-12-17) — zero-hijack `deterministic` default makes zero network calls even if cloud env keys exist; `ollama` + NPU enforce loopback and block `:cloud` / `ollama.com`; opt-in `neon` (Google Gemini 4) and `colab` pass through the linear $O(N)$ Outbound Confidentiality Gate + `forceLocalOnly` override
- [x] `[mcp]` Stack traces never exposed — structured `DRAMATURG_TOOL_ERROR` JSON envelopes only (2026-12-17)

## B. Error Handling

- [x] `[all]` Errors follow the Structured Error Shape: `code`, `message`, `hint`, `retryable` (2026-12-17) — `toolError()` in `src/server.ts`
- [x] `[cli]` `--help` and `--version` exit cleanly with code `0` and unknown flags exit with code `2` (2026-12-17)
- [x] `[cli]` Stdout reserved for MCP JSON-RPC frames in server mode; diagnostics routed strictly to stderr (2026-12-17)
- [x] `[mcp]` Tool errors return structured `isError: true` results — server never crashes on bad input (2026-12-17)
- [x] `[mcp]` Provider timeout / unreachable local Ollama degrades gracefully to deterministic offline synthesizer (`fallbackReason` reported) (2026-12-17)
- [ ] `[desktop]` SKIP: Not a desktop application
- [ ] `[vscode]` SKIP: Not a VS Code extension

## C. Operator Docs

- [x] `[all]` README is current: what it does, install, usage, supported platforms + runtime versions, threat model (2026-12-17)
- [x] `[all]` CHANGELOG.md (Keep a Changelog format) (2026-12-17)
- [x] `[all]` LICENSE file present (MIT) and repo states support status (2026-12-17)
- [x] `[cli]` `--help` documents stdio execution, flags, and all environment variables (2026-12-17)
- [x] `[cli|mcp|desktop]` Logging posture defined: zero stdout pollution, no user payload logging, zero secrets in envelopes (2026-12-17)
- [x] `[mcp]` All 11 tools documented with dynamic 4-hint `ToolAnnotations`, input parameters, and structured outputs (2026-12-17)
- [x] `[complex]` Starlight Handbook (`site/src/content/docs/handbook/`, 7 pages + Pagefind search) covers personas, Nexus + Voice Soundboard workflows, 4-provider configuration, 11-tool reference, and OSPS L3 / C3 security architecture (2026-12-17)

## D. Shipping Hygiene

- [x] `[all]` `verify` script exists (`npm run verify`: typecheck + build + version-sync + V8 coverage test suite) (2026-12-17)
- [x] `[all]` Version in `package.json` matches `src/version.ts`, `server.json`, and git tag (`check:version-sync` + `release.yml`) (2026-12-17)
- [x] `[all]` Dependency scanning runs in CI (`npm audit` + SHA-pinned CodeQL + grouped `.github/dependabot.yml`) (2026-12-17)
- [x] `[all]` Automated dependency alerts configured (GitHub Dependabot alerts + `.github/dependabot.yml`) (2026-12-17)
- [x] `[npm]` `npm pack --dry-run` includes `dist/`, `server.json`, `vex/`, `README.md`, `CHANGELOG.md`, `SECURITY.md`, `SUPPORT.md`, `LICENSE` + CycloneDX SBOM & `SHA256SUMS.txt` on GitHub Releases (2026-12-17)
- [x] `[npm]` `engines.node` set (`>=22.13.0`) (2026-12-17)
- [x] `[npm]` Lockfile committed (`package-lock.json` + `site/package-lock.json`) (2026-12-17)
- [ ] `[pypi]` SKIP: Not a Python package
- [ ] `[vsix]` SKIP: Not a VS Code extension
- [ ] `[desktop]` SKIP: Not a desktop application

## E. Identity (soft gate — portfolio completeness)

- [x] `[all]` Logo in README header (`https://raw.githubusercontent.com/mcp-tool-shop-org/brand/main/logos/sensor-dramaturg/readme.png`) (2026-12-17)
- [x] `[all]` Translations (`polyglot-mcp`, 8 languages: `en`, `ja`, `zh`, `es`, `fr`, `hi`, `it`, `pt-BR`) (2026-12-17)
- [x] `[org]` Landing page (`@mcptoolshop/site-theme` + 7-page Starlight Handbook + `pa11y` `WCAG2AA`) (2026-12-17)
- [x] `[all]` GitHub repo metadata: description, homepage (`https://mcp-tool-shop-org.github.io/sensor-dramaturg/`), topics, and `repo-knowledge` DB entry (2026-12-17)
