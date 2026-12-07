// Lantern Light — make.fun entry packager (Node 22, standard library only).
//
// Lantern Light is an original point-and-click lighthouse mystery played offline from static
// files in game/ (no build step, no external network requests). This entrypoint validates the
// local game/ and screenshots/ folders, copies them into the target output directory
// (MAKEFUN_OUTPUT_DIR or /output), generates dossier.json using the unchanged vendored
// buildDossier helper, and prints a concise build summary to stdout.
//
// Local play:   node serve.ts
// Local build:  MAKEFUN_OUTPUT_DIR=/tmp/lantern-out node main.ts

import {
  closeSync,
  cpSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const GAME_NAME = 'Lantern Light';
const GAME_VERSION = '1.0.0';
const BUILD_TIME = new Date().toISOString();

const MIN_SCREENSHOTS = 3;
const MAX_SCREENSHOTS = 4;
const MAX_SCREENSHOT_BYTES = 256 * 1024;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SHOT_NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const SHOT_EXTS = new Set(['.jpg', '.jpeg', '.png']);

// Scorer caps matching the bounty gate limits.
const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: MAX_SCREENSHOTS, max_bytes: MAX_SCREENSHOT_BYTES },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

interface TreeStats {
  files: number;
  dirs: number;
  bytes: number;
}

interface SourceValidation {
  hasScreenshotsDir: boolean;
  gameStats: TreeStats;
  shotStats: TreeStats;
}

function fail(message: string): never {
  console.error(`[${GAME_NAME}] error: ${message}`);
  process.exit(1);
}

function isDir(targetPath: string): boolean {
  try {
    return lstatSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function isRegularFile(targetPath: string): boolean {
  try {
    return lstatSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function treeStats(rootDir: string): TreeStats {
  const totals: TreeStats = { files: 0, dirs: 0, bytes: 0 };
  if (!isDir(rootDir)) return totals;
  const pending: string[] = [rootDir];
  while (pending.length > 0) {
    const current = pending.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const fullPath = join(current, entry.name);
      const st = lstatSync(fullPath);
      if (st.isDirectory()) {
        totals.dirs += 1;
        pending.push(fullPath);
      } else if (st.isFile()) {
        totals.files += 1;
        totals.bytes += st.size;
      }
    }
  }
  return totals;
}

function isPngOrJpeg(filePath: string): boolean {
  const header = Buffer.alloc(8);
  const fd = openSync(filePath, 'r');
  try {
    const read = readSync(fd, header, 0, 8, 0);
    if (read < 3) return false;
  } finally {
    closeSync(fd);
  }
  const isPng = header.equals(PNG_MAGIC);
  const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  return isPng || isJpeg;
}

function validateSources(repoRoot: string): SourceValidation {
  const gameDir = join(repoRoot, 'game');
  if (!isDir(gameDir)) {
    fail(`missing required game/ directory at ${gameDir}`);
  }
  const indexHtml = join(gameDir, 'index.html');
  if (!isRegularFile(indexHtml)) {
    fail(`missing required entry page game/index.html at ${indexHtml}`);
  }
  const gameStats = treeStats(gameDir);
  if (gameStats.files === 0) {
    fail('game/ directory is empty; expected index.html and game source files');
  }

  const shotsDir = join(repoRoot, 'screenshots');
  if (!isDir(shotsDir)) {
    console.warn(`[${GAME_NAME}] warning: screenshots/ directory is missing; creating an empty output screenshots/ directory`);
    return {
      hasScreenshotsDir: false,
      gameStats,
      shotStats: { files: 0, dirs: 0, bytes: 0 },
    };
  }

  const entries = readdirSync(shotsDir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name));

  const imageFiles: string[] = [];
  let shotBytes = 0;

  for (const entry of entries) {
    const fullPath = join(shotsDir, entry.name);
    const st = lstatSync(fullPath);
    if (!st.isFile()) {
      fail(`screenshots/${entry.name} is not a regular file`);
    }
    if (!SHOT_NAME_RE.test(entry.name)) {
      fail(`screenshots/${entry.name} has an invalid filename (allowed: letters, digits, ., _, -)`);
    }
    const ext = extname(entry.name).toLowerCase();
    if (!SHOT_EXTS.has(ext) || !isPngOrJpeg(fullPath)) {
      fail(`screenshots/${entry.name} must be a valid JPG or PNG image`);
    }
    if (st.size === 0) {
      fail(`screenshots/${entry.name} is empty (0 bytes)`);
    }
    if (st.size > MAX_SCREENSHOT_BYTES) {
      fail(
        `screenshots/${entry.name} is ${st.size.toLocaleString('en-US')} bytes, exceeding the 256 KiB (${MAX_SCREENSHOT_BYTES.toLocaleString('en-US')} bytes) limit`,
      );
    }
    imageFiles.push(entry.name);
    shotBytes += st.size;
  }

  if (imageFiles.length < MIN_SCREENSHOTS || imageFiles.length > MAX_SCREENSHOTS) {
    fail(
      `screenshots/ must hold ${MIN_SCREENSHOTS}-${MAX_SCREENSHOTS} JPG/PNG files, found ${imageFiles.length}${imageFiles.length > 0 ? ` (${imageFiles.join(', ')})` : ''}`,
    );
  }

  return {
    hasScreenshotsDir: true,
    gameStats,
    shotStats: { files: imageFiles.length, dirs: 0, bytes: shotBytes },
  };
}

/** Collect every dossier rule or cap violation under `outDir`, mirroring buildDossier's checks. */
function collectDossierRefusals(outDir: string, caps: DossierCaps): string[] {
  const issues: string[] = [];
  const fmt = (value: number): string => value.toLocaleString('en-US');

  const safeList = (dirPath: string, label: string) => {
    try {
      return readdirSync(dirPath, { withFileTypes: true });
    } catch {
      issues.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  const gameRoot = join(outDir, 'game');
  const maxEntries = caps.game_max_files ?? Infinity;
  const maxGameBytes = caps.game_max_bytes ?? Infinity;
  const maxPathBytes = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  if (!isDir(gameRoot)) {
    issues.push('dossier: game/ is missing or not a directory');
  } else {
    const files: { path: string; bytes: number }[] = [];
    const dirs: string[] = [];
    const oversizedPaths: string[] = [];
    const folderCounts = new Map<string, number>();
    let totalEntries = 0;

    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const abs = rel === '' ? gameRoot : join(gameRoot, rel);
      const label = rel === '' ? 'game/' : `game/${rel}/`;
      for (const entry of safeList(abs, label)) {
        const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
        const pathLen = Buffer.byteLength(relPath, 'utf8');
        if (pathLen > maxPathBytes) {
          oversizedPaths.push(`dossier cap: game/${relPath} is ${fmt(pathLen)} bytes long (max ${fmt(maxPathBytes)})`);
        }
        totalEntries += 1;
        const st = lstatSync(join(gameRoot, relPath));
        if (st.isDirectory()) {
          dirs.push(relPath);
          stack.push(relPath);
        } else if (st.isFile()) {
          files.push({ path: relPath, bytes: st.size });
        } else {
          issues.push(`dossier: game/${relPath} is a symlink or special file (plain files and directories only)`);
        }
        if (rel !== '') {
          const top = relPath.split('/')[0]!;
          folderCounts.set(top, (folderCounts.get(top) ?? 0) + 1);
        }
      }
    }

    issues.push(...oversizedPaths.slice(0, 5));
    if (oversizedPaths.length > 5) {
      issues.push(`dossier cap: ... and ${fmt(oversizedPaths.length - 5)} more paths over ${fmt(maxPathBytes)} bytes`);
    }
    if (totalEntries > maxEntries) {
      const heaviest = [...folderCounts]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([dir, count]) => `game/${dir}/ (${fmt(count)})`);
      issues.push(
        `dossier cap: game/ has ${fmt(totalEntries)} entries (max ${fmt(maxEntries)})${heaviest.length > 0 ? `; heaviest: ${heaviest.join(', ')}` : ''}`,
      );
    }
    const sumBytes = files.reduce((acc, item) => acc + item.bytes, 0);
    if (sumBytes > maxGameBytes) {
      const biggest = [...files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((f) => `game/${f.path} (${fmt(f.bytes)} bytes)`);
      issues.push(`dossier cap: game/ totals ${fmt(sumBytes)} bytes (max ${fmt(maxGameBytes)}); largest: ${biggest.join(', ')}`);
    }

    const indexFile = files.find((f) => f.path === 'index.html');
    if (dirs.includes('index.html')) {
      issues.push('dossier: game/index.html is a directory, not a file');
    } else if (!indexFile) {
      issues.push('dossier: game/index.html is missing');
    } else if (indexFile.bytes > INDEX_HTML_MAX_BYTES) {
      issues.push(`dossier cap: game/index.html is ${fmt(indexFile.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsRoot = join(outDir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!isDir(shotsRoot)) {
    issues.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const names = safeList(shotsRoot, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) {
      issues.push('dossier: screenshots/ contains no images (first by name is the cover)');
    }
    if (names.length > maxShots) {
      issues.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)}): ${names.join(', ')}`);
    }
    for (const name of names) {
      const fullPath = join(shotsRoot, name);
      if (!SHOT_NAME_RE.test(name)) {
        issues.push(`dossier: screenshots/${name} has an invalid filename`);
      }
      const size = lstatSync(fullPath).size;
      if (size > maxShotBytes) {
        issues.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      if (!isPngOrJpeg(fullPath)) {
        issues.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
      }
    }
  }

  return issues;
}

function formatRefusalReport(outDir: string, caps: DossierCaps, err: Error): string {
  let reasons: string[] = [];
  try {
    reasons = collectDossierRefusals(outDir, caps);
  } catch {
    // Fall back to buildDossier's message if the filesystem changed mid-scan.
  }
  if (reasons.length === 0) {
    return `main.ts: no dossier.json written: ${err.message}`;
  }
  const plural = reasons.length === 1 ? '1 reason' : `${reasons.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${plural}):`,
    ...reasons.map((line) => `  ${line}`),
    `(buildDossier stopped at the first refusal: ${err.message})`,
  ].join('\n');
}

function main(): void {
  const repoRoot = fileURLToPath(new URL('.', import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

  const validated = validateSources(repoRoot);

  mkdirSync(outDir, { recursive: true });
  const outGameDir = join(outDir, 'game');
  const outShotsDir = join(outDir, 'screenshots');

  cpSync(join(repoRoot, 'game'), outGameDir, { recursive: true });
  mkdirSync(outShotsDir, { recursive: true });
  if (validated.hasScreenshotsDir) {
    cpSync(join(repoRoot, 'screenshots'), outShotsDir, { recursive: true });
  }

  let dossierBytes: Uint8Array;
  try {
    dossierBytes = buildDossier(outDir, DOSSIER_CAPS);
    writeFileSync(join(outDir, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(formatRefusalReport(outDir, DOSSIER_CAPS, err));
    process.exitCode = 1;
    return;
  }

  const copiedGame = treeStats(outGameDir);
  const copiedShots = treeStats(outShotsDir);

  console.log(`${GAME_NAME} v${GAME_VERSION} — build summary`);
  console.log(`  build time:   ${BUILD_TIME}`);
  console.log(`  output dir:   ${outDir}`);
  console.log(`  game/:        ${copiedGame.files} files (${copiedGame.bytes.toLocaleString('en-US')} bytes)`);
  console.log(`  screenshots/: ${copiedShots.files} files (${copiedShots.bytes.toLocaleString('en-US')} bytes)`);
  console.log(`  dossier.json: ${dossierBytes.byteLength.toLocaleString('en-US')} bytes`);
}

main();
