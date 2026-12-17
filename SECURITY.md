# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| `0.1.x` (current) | Yes |

## Reporting a Vulnerability

Report security vulnerabilities privately via [GitHub Private Vulnerability Reporting](https://github.com/mcp-tool-shop-org/sensor-dramaturg/security/advisories/new).

- **Initial acknowledgement:** <= 48 hours
- **Triage & remediation plan:** <= 14 days
- **Fix release target:** <= 30 days

## Trust Model & Safety Boundaries

1. **Zero Cloud Egress & Zero Spend:** `@mcptoolshop/sensor-dramaturg` runs over stdio transport only (`openWorldHint: false`). `assertLocalOnlyOllamaConfig()` blocks `ollama.com`, `:cloud`, and `*-cloud` model tags with `CLOUD_ENDPOINT_FORBIDDEN`.
2. **Zero Filesystem Mutation (Feature Pass C3):** None of the 8 MCP tools accept file paths or write to disk. All inputs and outputs are pure in-memory JSON structures validated by `zod`.
3. **Server-Side Sequential Evidence Sanitization:** `sanitizeVariantOperationsAndCitations()` strips hallucinated frame and connection IDs per variant before returning findings or patch proposals, preventing cross-variant ID leakage.
4. **Six-Stage Text Safety Floor:** Strips zero-width/bidi/control characters, folds homoglyphs for slur detection, blocks non-Latin code-switching, neutralizes prompt fences, and enforces Feature Pass C2 single-line length limits (`title <= 80`, `summary <= 140`).
