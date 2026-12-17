# Ship Gate — `@mcptoolshop/sensor-dramaturg`

- [x] **A. Security & Confinement:** Zero filesystem writes, zero network egress beyond optional loopback Ollama (`127.0.0.1:11434`), `:cloud` endpoints blocked (`CLOUD_ENDPOINT_FORBIDDEN`), 6-stage safety floor, server-side citation stripping, `SECURITY.md` published.
- [x] **B. Error Handling & Contracts:** Structured MCP error envelopes (`DRAMATURG_TOOL_ERROR`), strict `zod` input/output schemas, 4-hint `ToolAnnotations` on all 8 tools, `check:version-sync` locking `package.json`, `src/version.ts`, and `server.json`.
- [x] **C. Documentation:** `README.md`, `CHANGELOG.md`, `SECURITY.md`, `SCORECARD.md`, CLI `--help` and `--version`.
- [x] **D. Testing & CI:** Unit, end-to-end MCP `Client ↔ Server`, and `fast-check` property-based fuzz suites passing enforced V8 coverage (`>= 80%` branches, `>= 90%` statements), SHA-pinned `ci.yml` + `codeql.yml` + `dependabot.yml`.
