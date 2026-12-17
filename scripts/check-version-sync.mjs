#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const serverJson = JSON.parse(readFileSync(join(root, 'server.json'), 'utf8'));
const versionTs = readFileSync(join(root, 'src', 'version.ts'), 'utf8');

const failures = [];

const verMatch = versionTs.match(/VERSION\s*=\s*['"]([^'"]+)['"]/);
if (!verMatch || verMatch[1] !== pkg.version) {
  failures.push(`src/version.ts (${verMatch ? verMatch[1] : 'missing'}) !== package.json (${pkg.version})`);
}
if (serverJson.version !== pkg.version) {
  failures.push(`server.json version (${serverJson.version}) !== package.json (${pkg.version})`);
}
if (serverJson.name !== pkg.mcpName) {
  failures.push(`server.json name (${serverJson.name}) !== package.json mcpName (${pkg.mcpName})`);
}
if (typeof serverJson.description !== 'string' || serverJson.description.length > 100) {
  failures.push(`server.json description must be <= 100 chars`);
}
for (const p of serverJson.packages ?? []) {
  if (p.version !== pkg.version) {
    failures.push(`server.json package version (${p.version}) !== package.json (${pkg.version})`);
  }
}

const openVex = JSON.parse(readFileSync(join(root, 'vex', 'openvex.json'), 'utf8'));
const expectedPurl = `pkg:npm/%40mcptoolshop/sensor-dramaturg@${pkg.version}`;
const vexPurls = (openVex.statements ?? []).flatMap(s => (s.products ?? []).map(p => p['@id']));
if (!vexPurls.includes(expectedPurl)) {
  failures.push(`vex/openvex.json products (${JSON.stringify(vexPurls)}) missing ${expectedPurl}`);
}

if (failures.length > 0) {
  console.error('check-version-sync FAILED:', failures);
  process.exit(1);
}

console.log(`ok    check-version-sync: ${pkg.name}@${pkg.version} matches src/version.ts, server.json, and vex/openvex.json.`);
