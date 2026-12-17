# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| `0.2.x` (current) | Yes |
| `0.1.x` | Upgrade to `0.2.x` |

## Reporting a Vulnerability

Report security vulnerabilities privately via [GitHub Private Vulnerability Reporting](https://github.com/mcp-tool-shop-org/sensor-dramaturg/security/advisories/new) (sole supported intake channel).

- **Initial acknowledgement:** `<= 48 hours`
- **Triage & remediation plan:** `<= 14 days`
- **Fix release target:** `<= 30 days` (`<= 90 days` coordinated disclosure window)

Researchers and reporters are credited in the GitHub Security Advisory, Release notes, and `CHANGELOG.md` upon publication unless anonymity is requested.

## Trust Model & Safety Boundaries

1. **Zero-Hijack Provider Selection & Loopback Guard:** `@mcptoolshop/sensor-dramaturg` runs over stdio transport only and defaults to `deterministic` (`openWorldHint: false`, `0` network sockets). An ambient `GEMINI_API_KEY` or `GOOGLE_API_KEY` in the shell never hijacks local execution unless `SENSOR_DRAMATURG_PROVIDER=neon` (or `SENSOR_DRAMATURG_MODEL=gemini-*`) is explicitly set. `assertLocalOnlyOllamaConfig()` blocks `ollama.com`, `:cloud`, and `*-cloud` model tags with `CLOUD_ENDPOINT_FORBIDDEN`.
2. **Outbound Confidentiality Gate & Spoiler Seawalls:**
   - Before opening any socket to Google Gemini (`neon`) or Google Colab (`colab`), `checkOutboundConfidentiality()` executes an $O(N)$ linear single-pass scan (zero polynomial regexes) blocking `rpg:authorOnlyNotes`, `cinematic:unreleasedSpoiler`, `marketing:embargoed`, `screenplay:ndaLocked`, `EMBARGO UNTIL` markers, API secret prefixes (`AIza`, `sk-`, `ghp_`), and PII email addresses with `degradedReason: "confidentiality-blocked"`, degrading safely to local execution unless `SENSOR_DRAMATURG_ALLOW_CONFIDENTIAL_CLOUD=true`.
   - `PersonaNexusOverlay` pre-filters `forbiddenSources` in SQL `WHERE` before FTS5 BM25 or 768-dim vector ranking so unreleased twists and NDA screenplay notes never leak into Marketing campaign queries (`0.0%` fuzz-verified leakage).
3. **Workspace Confinement & Feature Pass C3 Authority:**
   - None of the 11 MCP tools ever mutate `.storyboard.json` Project Packs.
   - `dramaturg_nexus_ingest` and `dramaturg_nexus_query` confine `<workspace>/.dramaturg-nexus/nexus.sqlite` (`node:sqlite` with `PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON;`) strictly inside `--workspace` via `fs.realpathSync`, rejecting traversal (`..`), NUL bytes, symlink escapes, `.git`, `node_modules`, and `.env*` files, and refusing writes unless `--allow-write` is passed.
4. **Server-Side Sequential Evidence Sanitization & Six-Stage Text Safety Floor:** `sanitizeVariantOperationsAndCitations()` strips hallucinated frame/connection IDs per variant with zero cross-variant leakage, and `src/safety.ts` enforces NFKC normalization, zero-width/bidi/control stripping, homoglyph folding, non-Latin code-switch blocking, prompt-fence neutralization, C2 length clamps (`title <= 80`, `summary <= 140`), and loopback `:11435` SSRF protection.

## Verifying Releases, Provenance, SBOM & VEX

Every `@mcptoolshop/sensor-dramaturg` release is published exclusively from `.github/workflows/release.yml` via **GitHub Actions OIDC Trusted Publishing** with **Sigstore SLSA v1 provenance attestations**, an attached **CycloneDX SBOM** (`sensor-dramaturg.cdx.json`), and **`SHA256SUMS.txt`**.

```bash
# 1. Verify npm Sigstore provenance signatures
npm audit signatures

# 2. Inspect OIDC publisher identity & SLSA v1 predicate
npm view @mcptoolshop/sensor-dramaturg@0.2.0 --json | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log({ _npmUser: d._npmUser, attestations: d.dist.attestations });"

# 3. Download CycloneDX SBOM and SHA256SUMS.txt from GitHub Releases
gh release download v0.2.0 --repo mcp-tool-shop-org/sensor-dramaturg --pattern "sensor-dramaturg.cdx.json" --pattern "SHA256SUMS.txt"
```

Machine-readable OpenVEX v0.2.0 exploitability statements are maintained in [`vex/openvex.json`](vex/openvex.json) alongside [`.github/security-insights.yml`](.github/security-insights.yml) and [`SUPPORT.md`](SUPPORT.md).
