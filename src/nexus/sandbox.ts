// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @mcptoolshop/sensor-dramaturg — src/nexus/sandbox.ts ────────────────────
//
// Filesystem confinement (`WorkspaceSandbox`) for the local Node plane:
//   - Confines `.dramaturg-nexus/nexus.sqlite` and any ingested workspace files
//     strictly inside `--workspace` / `SENSOR_DRAMATURG_WORKSPACE` via
//     `fs.realpathSync` canonical containment.
//   - Rejects NUL bytes, path traversal (`..`), cross-drive escapes, symlink
//     escapes, sensitive directories (`.git`, `node_modules`, `.env*`), and
//     writes when `--allow-write` is disabled.
//
// ─────────────────────────────────────────────────────────────────────────────

import { existsSync, lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';

export const NEXUS_DIR_NAME = '.dramaturg-nexus';
export const NEXUS_DB_FILENAME = 'nexus.sqlite';
export const MAX_SANDBOX_PAYLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB

export type SandboxErrorCode =
  | 'WORKSPACE_NOT_CONFIGURED'
  | 'WORKSPACE_NOT_FOUND'
  | 'WORKSPACE_PATH_ESCAPE'
  | 'WORKSPACE_FORBIDDEN_SEGMENT'
  | 'WORKSPACE_WRITE_DISABLED';

export class WorkspaceSandboxError extends Error {
  readonly code: SandboxErrorCode;
  readonly hint: string;
  readonly retryable = false;

  constructor(code: SandboxErrorCode, message: string, hint: string) {
    super(message);
    this.name = 'WorkspaceSandboxError';
    this.code = code;
    this.hint = hint;
  }
}

const FORBIDDEN_SEGMENTS = new Set(['.git', 'node_modules']);

function hasForbiddenSegment(relPath: string): string | null {
  const parts = relPath.split(/[\\/]+/).filter(Boolean);
  for (const seg of parts) {
    const lower = seg.toLowerCase();
    if (FORBIDDEN_SEGMENTS.has(lower)) return seg;
    if (lower === '.env' || lower.startsWith('.env.')) return seg;
  }
  return null;
}

export interface WorkspaceSandboxOptions {
  readonly workspaceRoot?: string;
  readonly allowWrite?: boolean;
}

export class WorkspaceSandbox {
  readonly rootRealPath: string;
  readonly allowWrite: boolean;

  constructor(options: WorkspaceSandboxOptions = {}) {
    const rawRoot =
      options.workspaceRoot?.trim() || process.env.SENSOR_DRAMATURG_WORKSPACE?.trim();
    if (!rawRoot) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_NOT_CONFIGURED',
        'No workspace directory configured for Dramaturg Nexus.',
        'Pass --workspace <dir> on the CLI or set SENSOR_DRAMATURG_WORKSPACE to an existing project directory.',
      );
    }
    if (rawRoot.includes('\u0000')) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_PATH_ESCAPE',
        'Workspace root contains an illegal NUL byte.',
        'Provide a clean filesystem directory path.',
      );
    }
    const candidate = resolve(rawRoot);
    if (!existsSync(candidate)) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_NOT_FOUND',
        `Configured workspace directory does not exist: "${candidate}".`,
        'Create the workspace directory first and re-run with --workspace <dir>.',
      );
    }
    this.rootRealPath = realpathSync(candidate);
    this.allowWrite =
      options.allowWrite ?? process.env.SENSOR_DRAMATURG_ALLOW_WRITE === 'true';
  }

  private assertInsideRoot(realCandidate: string, label: string): void {
    const rel = relative(this.rootRealPath, realCandidate);
    if (rel === '') return;
    if (rel.startsWith('..') || isAbsolute(rel)) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_PATH_ESCAPE',
        `Path "${label}" escapes the confined workspace root.`,
        'Keep all Nexus and storyboard artifacts strictly inside --workspace.',
      );
    }
    const forbidden = hasForbiddenSegment(rel);
    if (forbidden) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_FORBIDDEN_SEGMENT',
        `Path "${label}" touches protected segment "${forbidden}".`,
        'Do not point Nexus ingestion or output paths inside .git, node_modules, or .env* files.',
      );
    }
  }

  /** Resolve a relative or in-workspace path safely, verifying ancestor symlinks never escape `rootRealPath`. */
  resolvePath(targetPath: string): string {
    if (!targetPath || targetPath.includes('\u0000')) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_PATH_ESCAPE',
        'Target path is empty or contains a NUL byte.',
        'Provide a relative path inside --workspace.',
      );
    }

    const joined = isAbsolute(targetPath)
      ? resolve(targetPath)
      : resolve(this.rootRealPath, targetPath);

    const preliminaryRel = relative(this.rootRealPath, joined);
    if (preliminaryRel.startsWith('..') || isAbsolute(preliminaryRel)) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_PATH_ESCAPE',
        `Target path "${targetPath}" resolves outside workspace root.`,
        'Use a relative path strictly inside --workspace.',
      );
    }
    const prelimForbidden = hasForbiddenSegment(preliminaryRel);
    if (prelimForbidden) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_FORBIDDEN_SEGMENT',
        `Target path "${targetPath}" touches protected segment "${prelimForbidden}".`,
        'Avoid .git, node_modules, and .env* paths.',
      );
    }

    // Walk up to the nearest existing ancestor and verify realpath containment (blocks symlink escape).
    let probe = joined;
    const trailingSegments: string[] = [];
    while (!existsSync(probe)) {
      const parent = dirname(probe);
      if (parent === probe) break;
      trailingSegments.unshift(basename(probe));
      probe = parent;
    }

    if (existsSync(probe)) {
      const st = lstatSync(probe);
      const realProbe = realpathSync(probe);
      this.assertInsideRoot(realProbe, targetPath);
      if (st.isSymbolicLink()) {
        this.assertInsideRoot(realProbe, targetPath);
      }
      return trailingSegments.length > 0 ? join(realProbe, ...trailingSegments) : realProbe;
    }

    return joined;
  }

  requireWritePermission(operationName: string): void {
    if (!this.allowWrite) {
      throw new WorkspaceSandboxError(
        'WORKSPACE_WRITE_DISABLED',
        `Write operation "${operationName}" is disabled in read-only mode.`,
        'Start sensor-dramaturg with --allow-write (or set SENSOR_DRAMATURG_ALLOW_WRITE=true), or pass dryRun: true.',
      );
    }
  }

  /** Resolve `<workspaceRoot>/.dramaturg-nexus/nexus.sqlite` and optionally ensure the directory exists when writing. */
  resolveNexusDbPath(mode: 'read' | 'write'): { dbPath: string; exists: boolean } {
    const dirPath = this.resolvePath(NEXUS_DIR_NAME);
    if (mode === 'write') {
      this.requireWritePermission('dramaturg_nexus_ingest');
      if (!existsSync(dirPath)) {
        mkdirSync(dirPath, { recursive: true });
      }
      const realDir = realpathSync(dirPath);
      this.assertInsideRoot(realDir, NEXUS_DIR_NAME);
    }
    const dbPath = this.resolvePath(join(NEXUS_DIR_NAME, NEXUS_DB_FILENAME));
    return { dbPath, exists: existsSync(dbPath) };
  }
}
