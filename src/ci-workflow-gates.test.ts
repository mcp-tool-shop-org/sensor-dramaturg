// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = process.cwd();
const CI_WORKFLOW_PATH = join(REPO_ROOT, '.github', 'workflows', 'ci.yml');
const VERIFY_SITE_SCRIPT = join(REPO_ROOT, 'site', 'scripts', 'verify-site.mjs');
const HANDBOOK_INDEX_PATH = join(REPO_ROOT, 'site', 'src', 'content', 'docs', 'handbook', 'index.md');

interface VerifySiteRun {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

function runVerifySite(args: readonly string[]): VerifySiteRun {
  try {
    const stdout = execFileSync(process.execPath, [VERIFY_SITE_SCRIPT, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    const execErr = err as { status?: number; stdout?: string; stderr?: string };
    return {
      status: execErr.status ?? 1,
      stdout: execErr.stdout ?? '',
      stderr: execErr.stderr ?? '',
    };
  }
}

function writeFixtureFile(root: string, relPath: string, content: string): void {
  const full = join(root, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content, 'utf8');
}

function createValidSiteFixture(root: string, chaptersDir: string): void {
  writeFixtureFile(chaptersDir, 'index.md', '# Handbook\n');
  writeFixtureFile(chaptersDir, 'getting-started.md', '# Getting Started\n');

  writeFixtureFile(root, 'favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  writeFixtureFile(root, 'pagefind/pagefind.js', 'export const search = () => [];');
  writeFixtureFile(
    root,
    'index.html',
    '<!doctype html><html><head><link rel="icon" href="/sensor-dramaturg/favicon.svg"></head><body><a href="#features">Features</a><a href="handbook/">Handbook</a><section id="features">ok</section></body></html>',
  );
  writeFixtureFile(
    root,
    'handbook/index.html',
    '<!doctype html><html><body><a href="/sensor-dramaturg/">Home</a><a href="./getting-started/">Start</a><a href="https://example.com">Ext</a><a href="#_top">Top</a></body></html>',
  );
  writeFixtureFile(
    root,
    'handbook/getting-started/index.html',
    '<!doctype html><html><body><a href="/sensor-dramaturg/handbook/">Back</a><a href="../index.html">Index</a></body></html>',
  );
}

describe('CI verification gates (pack, audit, Codecov JUnit, Astro type/link checks)', () => {
  it('enforces scheduled audit, tarball install smoke, JUnit + blocking Codecov, and Astro checks in ci.yml', () => {
    const ci = readFileSync(CI_WORKFLOW_PATH, 'utf8');

    // Scheduled trigger + dedicated root/site audit without waivers
    expect(ci).toMatch(/^\s*schedule:\s*$/m);
    expect(ci).toMatch(/cron:\s*['"][^'"]+['"]/);
    expect(ci).toMatch(/^\s*audit:\s*$/m);
    expect(ci).toMatch(/npm audit --audit-level=high/);
    expect(ci).not.toMatch(/--ignore-vuln/);

    // verify job skips scheduled audit-only runs and emits junit.xml + coverage
    expect(ci).toContain("if: github.event_name != 'schedule'");
    expect(ci).toContain('--reporter=junit --outputFile.junit=junit.xml');
    expect(ci).toContain('name: codecov-coverage');
    expect(ci).toContain('name: codecov-test-results');
    expect(ci).toContain('path: junit.xml');

    // Tarball pack & isolated install smoke check verifies shipped files, bin, and exports
    expect(ci).toContain('npm pack --pack-destination "$TMP_DIR"');
    expect(ci).toContain('npm install --no-audit --no-fund "$TARBALL_PATH"');
    expect(ci).toContain('./node_modules/.bin/sensor-dramaturg --version');
    expect(ci).toContain('vex/openvex.json');
    expect(ci).toContain('server.json');

    // Astro build, typecheck, and built-site link verification
    expect(ci).toContain('astro-check --root .');
    expect(ci).toContain('node scripts/verify-site.mjs');

    // Codecov job fails closed on upload errors and uploads JUnit test results
    expect(ci).not.toContain('fail_ci_if_error: false');
    const failCiMatches = ci.match(/fail_ci_if_error:\s*true/g) ?? [];
    expect(failCiMatches.length).toBeGreaterThanOrEqual(2);
    expect(ci).toContain('report_type: test_results');
    expect(ci).toContain('files: ./junit.xml');
    expect(ci).toContain("github.event_name == 'push' && github.ref == 'refs/heads/main'");
    expect(ci).toContain("needs.verify.result != 'cancelled' && needs.verify.result != 'skipped'");
  });

  it('uses sibling-relative links in handbook/index.md (no ../ escape to site root)', () => {
    const handbookIndex = readFileSync(HANDBOOK_INDEX_PATH, 'utf8');
    expect(handbookIndex).not.toContain('../getting-started/');
    expect(handbookIndex).not.toContain('../personas/');
    expect(handbookIndex).not.toContain('../usage/');
    expect(handbookIndex).not.toContain('../reference/');
    expect(handbookIndex).toContain('./getting-started/');
    expect(handbookIndex).toContain('./personas/');
    expect(handbookIndex).toContain('./usage/');
    expect(handbookIndex).toContain('./reference/');
  });

  it('passes verify-site.mjs on a valid fixture and fails closed on broken links, base prefix, missing chapters, anchors, and Pagefind', () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'dramaturg-verify-site-'));
    try {
      const distDir = join(tempRoot, 'dist');
      const chaptersDir = join(tempRoot, 'chapters');
      createValidSiteFixture(distDir, chaptersDir);

      const okRun = runVerifySite([`--dist=${distDir}`, `--chapters-dir=${chaptersDir}`]);
      expect(okRun.status).toBe(0);
      expect(okRun.stdout).toContain('site verification passed');

      // Broken ../getting-started/ link from handbook/index.html (reproduces real handbook bug)
      const brokenRelDir = join(tempRoot, 'broken-rel');
      createValidSiteFixture(brokenRelDir, chaptersDir);
      writeFixtureFile(
        brokenRelDir,
        'handbook/index.html',
        '<!doctype html><html><body><a href="../getting-started/">Broken</a></body></html>',
      );
      const brokenRelRun = runVerifySite([`--dist=${brokenRelDir}`, `--chapters-dir=${chaptersDir}`]);
      expect(brokenRelRun.status).not.toBe(0);
      expect(brokenRelRun.stderr).toContain('../getting-started/');

      // Missing /sensor-dramaturg/ base prefix
      const badBaseDir = join(tempRoot, 'bad-base');
      createValidSiteFixture(badBaseDir, chaptersDir);
      writeFixtureFile(
        badBaseDir,
        'index.html',
        '<!doctype html><html><body><a href="/handbook/">Bad base</a></body></html>',
      );
      const badBaseRun = runVerifySite([`--dist=${badBaseDir}`, `--chapters-dir=${chaptersDir}`]);
      expect(badBaseRun.status).not.toBe(0);
      expect(badBaseRun.stderr).toContain('missing base prefix "/sensor-dramaturg/"');

      // Missing rendered handbook chapter
      const missingChapterDir = join(tempRoot, 'missing-chapter');
      const extraChapters = join(tempRoot, 'extra-chapters');
      createValidSiteFixture(missingChapterDir, extraChapters);
      writeFixtureFile(extraChapters, 'personas.md', '# Personas\n');
      const missingChapterRun = runVerifySite([
        `--dist=${missingChapterDir}`,
        `--chapters-dir=${extraChapters}`,
      ]);
      expect(missingChapterRun.status).not.toBe(0);
      expect(missingChapterRun.stderr).toContain('handbook/personas/index.html');

      // Broken #fragment anchor
      const badFragDir = join(tempRoot, 'bad-frag');
      createValidSiteFixture(badFragDir, chaptersDir);
      writeFixtureFile(
        badFragDir,
        'index.html',
        '<!doctype html><html><body><a href="/sensor-dramaturg/#missing-section">Jump</a></body></html>',
      );
      const badFragRun = runVerifySite([`--dist=${badFragDir}`, `--chapters-dir=${chaptersDir}`]);
      expect(badFragRun.status).not.toBe(0);
      expect(badFragRun.stderr).toContain('#missing-section');

      // Missing Pagefind index
      const noPagefindDir = join(tempRoot, 'no-pagefind');
      createValidSiteFixture(noPagefindDir, chaptersDir);
      rmSync(join(noPagefindDir, 'pagefind'), { recursive: true, force: true });
      const noPagefindRun = runVerifySite([`--dist=${noPagefindDir}`, `--chapters-dir=${chaptersDir}`]);
      expect(noPagefindRun.status).not.toBe(0);
      expect(noPagefindRun.stderr).toContain('Pagefind index');
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});
