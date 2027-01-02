#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Post-build verification gate for the sensor-dramaturg Astro/Starlight site.
 *
 * Zero-dependency (Node stdlib only). Uses a strictly linear indexOf scanner
 * (no HTML-filtering regexes) to fail closed when:
 *   - site/dist is missing or empty
 *   - required artifacts (index.html, handbook/index.html, favicon.svg, and
 *     pagefind/pagefind.js or _pagefind/pagefind.js) are missing or empty
 *   - any handbook chapter in site/src/content/docs/handbook/*.md failed to
 *     render an HTML route
 *   - any internal href, src, poster, or srcset reference omits the
 *     /sensor-dramaturg base prefix or does not resolve inside site/dist
 *   - any #fragment anchor points to an ID absent from the target HTML page
 *
 * Usage:
 *   node site/scripts/verify-site.mjs
 *   node site/scripts/verify-site.mjs --dist=<dir> [--chapters-dir=<dir>|--no-chapters]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix as pathPosix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SITE_DIR = resolve(SCRIPT_DIR, '..');
const DEFAULT_DIST = join(SITE_DIR, 'dist');
const DEFAULT_CHAPTERS_DIR = join(SITE_DIR, 'src', 'content', 'docs', 'handbook');
const BASE_PREFIX = '/sensor-dramaturg';

const REQUIRED_FILES = [
  'index.html',
  'handbook/index.html',
  'favicon.svg',
];

const PAGEFIND_CANDIDATES = [
  'pagefind/pagefind.js',
  '_pagefind/pagefind.js',
];

const EXTERNAL_SCHEMES = [
  'http:',
  'https:',
  'mailto:',
  'tel:',
  'data:',
  'javascript:',
  'blob:',
];

const NAV_TAGS = new Set(['a', 'link', 'img', 'script', 'source', 'iframe', 'video', 'audio']);
const REF_ATTRS = new Set(['href', 'src', 'poster', 'srcset']);

function parseArgs(argv) {
  let distDir = DEFAULT_DIST;
  let chaptersDir = DEFAULT_CHAPTERS_DIR;
  let checkChapters = true;

  for (const arg of argv) {
    if (arg.startsWith('--dist=')) {
      distDir = resolve(arg.slice('--dist='.length));
      if (chaptersDir === DEFAULT_CHAPTERS_DIR) checkChapters = false;
    } else if (arg.startsWith('--chapters-dir=')) {
      chaptersDir = resolve(arg.slice('--chapters-dir='.length));
      checkChapters = true;
    } else if (arg === '--no-chapters') {
      checkChapters = false;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { distDir, chaptersDir, checkChapters };
}

function isRegularNonEmptyFile(filePath) {
  try {
    const st = statSync(filePath);
    return st.isFile() && st.size > 0;
  } catch {
    return false;
  }
}

function isRegularFile(filePath) {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function* walkHtmlFiles(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walkHtmlFiles(full);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      yield full;
    }
  }
}

function isAsciiSpace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';
}

function isTagNameChar(ch) {
  const code = ch.charCodeAt(0);
  return (
    (code >= 97 && code <= 122) ||
    (code >= 65 && code <= 90) ||
    (code >= 48 && code <= 57) ||
    ch === '-' ||
    ch === ':'
  );
}

function isAttrNameChar(ch) {
  return isTagNameChar(ch) || ch === '_' || ch === '.';
}

function decodeBasicEntities(value) {
  let out = value;
  if (out.includes('&amp;')) out = out.split('&amp;').join('&');
  if (out.includes('&quot;')) out = out.split('&quot;').join('"');
  if (out.includes('&#39;')) out = out.split('&#39;').join("'");
  if (out.includes('&lt;')) out = out.split('&lt;').join('<');
  if (out.includes('&gt;')) out = out.split('&gt;').join('>');
  return out;
}

function findClosingRawTag(lower, tagName, fromIndex) {
  const needle = `</${tagName}`;
  let idx = lower.indexOf(needle, fromIndex);
  while (idx !== -1) {
    let cursor = idx + needle.length;
    while (cursor < lower.length && isAsciiSpace(lower[cursor])) cursor += 1;
    if (cursor < lower.length && lower[cursor] === '>') {
      return cursor + 1;
    }
    idx = lower.indexOf(needle, idx + 1);
  }
  return -1;
}

function isExternalUrl(value) {
  if (value.startsWith('//')) return true;
  const lower = value.toLowerCase();
  for (const scheme of EXTERNAL_SCHEMES) {
    if (lower.startsWith(scheme)) return true;
  }
  return false;
}

function splitFirstWhitespace(token) {
  for (let i = 0; i < token.length; i += 1) {
    if (isAsciiSpace(token[i])) return token.slice(0, i);
  }
  return token;
}

function decodePathSafely(rawPath) {
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return null;
  }
}

/**
 * Linear O(n) HTML scanner using indexOf only (no HTML-filtering regexes).
 * Skips comments and the bodies of <script>/<style> elements while still
 * scanning opening tag attributes (so <script src="..."> is checked).
 */
export function scanHtml(html) {
  const ids = new Set();
  const refs = [];
  const lower = html.toLowerCase();
  const len = html.length;
  let hasHtmlRoot = false;
  let i = 0;

  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt === -1) break;

    if (html.startsWith('<!--', lt)) {
      const commentEnd = html.indexOf('-->', lt + 4);
      i = commentEnd === -1 ? len : commentEnd + 3;
      continue;
    }

    if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
      const gt = html.indexOf('>', lt + 2);
      i = gt === -1 ? len : gt + 1;
      continue;
    }

    if (lt + 1 < len && html[lt + 1] === '/') {
      const gt = html.indexOf('>', lt + 2);
      i = gt === -1 ? len : gt + 1;
      continue;
    }

    let pos = lt + 1;
    while (pos < len && isTagNameChar(html[pos])) pos += 1;
    if (pos === lt + 1) {
      i = lt + 1;
      continue;
    }

    const tagName = lower.slice(lt + 1, pos);
    if (tagName === 'html') hasHtmlRoot = true;
    const trackRefs = NAV_TAGS.has(tagName);
    let selfClosing = false;

    while (pos < len) {
      while (pos < len && isAsciiSpace(html[pos])) pos += 1;
      if (pos >= len) break;

      if (html[pos] === '>') {
        pos += 1;
        break;
      }
      if (html[pos] === '/' && pos + 1 < len && html[pos + 1] === '>') {
        selfClosing = true;
        pos += 2;
        break;
      }

      const nameStart = pos;
      while (pos < len && isAttrNameChar(html[pos])) pos += 1;
      if (pos === nameStart) {
        pos += 1;
        continue;
      }
      const attrName = lower.slice(nameStart, pos);

      while (pos < len && isAsciiSpace(html[pos])) pos += 1;
      if (pos >= len || html[pos] !== '=') {
        continue;
      }
      pos += 1;
      while (pos < len && isAsciiSpace(html[pos])) pos += 1;
      if (pos >= len) break;

      let rawValue = '';
      const quote = html[pos];
      if (quote === '"' || quote === "'") {
        pos += 1;
        const valEnd = html.indexOf(quote, pos);
        if (valEnd === -1) {
          rawValue = html.slice(pos);
          pos = len;
        } else {
          rawValue = html.slice(pos, valEnd);
          pos = valEnd + 1;
        }
      } else {
        const valStart = pos;
        while (pos < len && !isAsciiSpace(html[pos]) && html[pos] !== '>') pos += 1;
        rawValue = html.slice(valStart, pos);
      }

      const decoded = decodeBasicEntities(rawValue).trim();
      if (attrName === 'id' && decoded.length > 0) {
        ids.add(decoded);
      } else if (trackRefs && REF_ATTRS.has(attrName)) {
        if (decoded.length === 0) {
          refs.push({ tag: tagName, attr: attrName, raw: '', empty: true });
        } else if (attrName === 'srcset') {
          for (const entry of decoded.split(',')) {
            const urlPart = splitFirstWhitespace(entry.trim());
            if (urlPart.length > 0) {
              refs.push({ tag: tagName, attr: attrName, raw: urlPart, empty: false });
            }
          }
        } else {
          refs.push({ tag: tagName, attr: attrName, raw: decoded, empty: false });
        }
      }
    }

    if (!selfClosing && (tagName === 'script' || tagName === 'style')) {
      if (pos > 0 && lower[pos - 1] === '>') {
        const afterClose = findClosingRawTag(lower, tagName, pos);
        i = afterClose === -1 ? len : afterClose;
        continue;
      }
    }

    i = pos;
  }

  return { hasHtmlRoot, ids, refs };
}

function splitUrlParts(rawRef) {
  let hashIdx = rawRef.indexOf('#');
  let queryIdx = rawRef.indexOf('?');
  let pathEnd = rawRef.length;
  if (queryIdx !== -1 && queryIdx < pathEnd) pathEnd = queryIdx;
  if (hashIdx !== -1 && hashIdx < pathEnd) pathEnd = hashIdx;
  const pathPart = rawRef.slice(0, pathEnd);
  const fragment = hashIdx !== -1 ? rawRef.slice(hashIdx + 1) : '';
  return { pathPart, fragment };
}

function resolveInternalTarget(distDir, relHtmlFile, pathPart) {
  if (!pathPart) {
    return { ok: true, resolvedPath: resolve(distDir, relHtmlFile) };
  }

  let targetRel;
  if (pathPart.startsWith('/')) {
    if (pathPart === BASE_PREFIX || pathPart === `${BASE_PREFIX}/`) {
      targetRel = 'index.html';
    } else if (pathPart.startsWith(`${BASE_PREFIX}/`)) {
      targetRel = pathPart.slice(BASE_PREFIX.length + 1);
    } else {
      return {
        ok: false,
        reason: `root-relative path missing base prefix "${BASE_PREFIX}/"`,
      };
    }
  } else {
    const htmlDir = pathPosix.dirname(`/${relHtmlFile}`);
    const joined = pathPosix.normalize(pathPosix.join(htmlDir, pathPart));
    if (joined.startsWith('/..') || joined === '..' || joined.startsWith('../')) {
      return { ok: false, reason: 'relative path escapes site/dist root' };
    }
    targetRel = joined.startsWith('/') ? joined.slice(1) : joined;
  }

  const decoded = decodePathSafely(targetRel);
  if (decoded === null) {
    return { ok: false, reason: 'malformed percent-encoding in path' };
  }

  const distResolved = resolve(distDir);
  const candidates =
    decoded === '' || decoded.endsWith('/')
      ? [resolve(distResolved, decoded, 'index.html')]
      : [
          resolve(distResolved, decoded),
          resolve(distResolved, decoded, 'index.html'),
          resolve(distResolved, `${decoded}.html`),
        ];

  for (const candidate of candidates) {
    const withinDist =
      candidate === distResolved || candidate.startsWith(`${distResolved}${sep}`);
    if (!withinDist) {
      return { ok: false, reason: 'resolved path escapes site/dist root' };
    }
    if (isRegularFile(candidate)) {
      return { ok: true, resolvedPath: candidate };
    }
  }

  return { ok: false, reason: `target "${decoded || 'index.html'}" not found in dist/` };
}

function main() {
  const { distDir, chaptersDir, checkChapters } = parseArgs(process.argv.slice(2));
  const errors = [];

  if (!existsSync(distDir) || !statSync(distDir).isDirectory()) {
    console.error(`ERROR: dist directory does not exist: ${distDir}`);
    process.exitCode = 1;
    return;
  }

  for (const reqFile of REQUIRED_FILES) {
    if (!isRegularNonEmptyFile(join(distDir, reqFile))) {
      errors.push(`missing or empty required artifact: ${reqFile}`);
    } else {
      console.log(`ok    dist/${reqFile}`);
    }
  }

  const pagefindHit = PAGEFIND_CANDIDATES.find((rel) => isRegularNonEmptyFile(join(distDir, rel)));
  if (!pagefindHit) {
    errors.push(
      `missing or empty Pagefind index (expected ${PAGEFIND_CANDIDATES.join(' or ')})`,
    );
  } else {
    console.log(`ok    dist/${pagefindHit}`);
  }

  if (checkChapters && existsSync(chaptersDir)) {
    const chapters = readdirSync(chaptersDir)
      .filter((name) => name.endsWith('.md'))
      .sort();
    let missingChapters = 0;
    for (const file of chapters) {
      const slug = file.slice(0, -3);
      const expectedHtml =
        slug === 'index' ? 'handbook/index.html' : `handbook/${slug}/index.html`;
      if (!isRegularNonEmptyFile(join(distDir, expectedHtml))) {
        errors.push(`missing rendered handbook chapter: ${expectedHtml} (from ${file})`);
        missingChapters += 1;
      }
    }
    if (missingChapters === 0) {
      console.log(`ok    ${chapters.length}/${chapters.length} handbook chapter routes rendered`);
    }
  }

  const htmlFiles = [...walkHtmlFiles(distDir)].sort();
  if (htmlFiles.length === 0) {
    errors.push('no HTML files found under dist/');
  }

  const parsedByPath = new Map();
  let basePrefixHits = 0;

  for (const htmlPath of htmlFiles) {
    const html = readFileSync(htmlPath, 'utf8');
    if (html.includes(`${BASE_PREFIX}/`)) basePrefixHits += 1;
    parsedByPath.set(resolve(htmlPath), scanHtml(html));
  }

  let internalRefsChecked = 0;
  let imageRefsChecked = 0;

  for (const htmlPath of htmlFiles) {
    const absPath = resolve(htmlPath);
    const relHtml = relative(distDir, htmlPath).split(sep).join('/');
    const parsed = parsedByPath.get(absPath);

    if (!parsed.hasHtmlRoot) {
      errors.push(`${relHtml}: missing <html> root element`);
    }

    for (const ref of parsed.refs) {
      if (ref.empty) {
        if (ref.tag === 'img') {
          errors.push(`${relHtml}: <img ${ref.attr}=""> has empty source`);
        }
        continue;
      }
      if (isExternalUrl(ref.raw)) continue;

      const { pathPart, fragment } = splitUrlParts(ref.raw);
      internalRefsChecked += 1;
      if (ref.tag === 'img') imageRefsChecked += 1;

      const target = resolveInternalTarget(distDir, relHtml, pathPart);
      if (!target.ok) {
        const kind = ref.tag === 'img' ? 'broken image' : `broken <${ref.tag} ${ref.attr}>`;
        errors.push(`${relHtml}: ${kind} "${ref.raw}" (${target.reason})`);
        continue;
      }

      if (fragment.length > 0 && fragment !== '_top') {
        const targetParsed = parsedByPath.get(target.resolvedPath);
        if (targetParsed) {
          const decodedFrag = decodePathSafely(fragment);
          if (decodedFrag === null) {
            errors.push(`${relHtml}: malformed fragment encoding "${ref.raw}"`);
          } else if (!targetParsed.ids.has(decodedFrag)) {
            errors.push(`${relHtml}: broken fragment "${ref.raw}" (id "${decodedFrag}" not found)`);
          }
        }
      }
    }
  }

  if (htmlFiles.length > 0 && basePrefixHits === 0) {
    errors.push(
      `built HTML does not reference base prefix "${BASE_PREFIX}/" (${htmlFiles.length} HTML file(s) scanned)`,
    );
  }

  if (errors.length > 0) {
    console.error(`\nFAIL: site verification found ${errors.length} error(s):`);
    for (const err of errors.slice(0, 50)) {
      console.error(`  - ${err}`);
    }
    if (errors.length > 50) {
      console.error(`  ... and ${errors.length - 50} more`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `ok    ${htmlFiles.length} HTML page(s), ${internalRefsChecked} internal link/asset ref(s) (${imageRefsChecked} image ref(s)), ${basePrefixHits}/${htmlFiles.length} with ${BASE_PREFIX}/`,
  );
  console.log('site verification passed');
}

main();
