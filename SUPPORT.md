# Support Policy

## Supported Release Line

| Release Line | Status | Node.js Floor | Security & Bug Fixes |
|---|---|---|---|
| `0.2.x` (current) | **Active** | `>= 22.13.0` | Security advisories, regression fixes, and backward-compatible MCP / Storyboard OS updates |
| `0.1.x` | **Superseded** | `>= 22.13.0` | Upgrade to `0.2.x` (all 8 original MCP tools and `InspectedSubgraph` schemas remain backward-compatible) |

## Where to Get Help

- **Landing Page & Starlight Handbook:** [https://mcp-tool-shop-org.github.io/sensor-dramaturg/](https://mcp-tool-shop-org.github.io/sensor-dramaturg/)
- **Bug Reports & Feature Requests:** [GitHub Issues](https://github.com/mcp-tool-shop-org/sensor-dramaturg/issues)
- **Security Vulnerabilities (Private):** Never open a public issue for a security vulnerability. Report privately via [GitHub Private Vulnerability Reporting](https://github.com/mcp-tool-shop-org/sensor-dramaturg/security/advisories/new) per [`SECURITY.md`](SECURITY.md).

## Response Targets

- **Security reports:** `<= 48 hours` acknowledgement, `<= 14 days` triage & remediation plan, `<= 30 days` fix release target.
- **Reproducible crashes, C2/C3 contract regressions, or spoiler-boundary issues:** Triaged on maintainer cadence against the latest `0.2.x` tag.
