// Harbor Coffee — a coffee-shop tycoon set on a seaside plot (Node 22, no dependencies beyond the
// standard library). The playable build is the game/ directory next to this file: static files a
// desktop browser opens offline, with no third-party library and no network access. This program
// stages that build plus its screenshots into the output directory and asks the vendored make.fun
// library to write dossier.json there — the summary the judge scores.
//
// You run a café: lay out espresso bars, pastry cases and terraces, staff them with baristas, stock
// beans and pastries, then watch the queue form, customers pay, and the day close on a profit
// report that accounts for every coin. Every pixel is drawn in code; there are no image assets.
//
// Local play: `node serve.ts`, then browse http://localhost:8080.
// Local dossier build (the grader's container uses /output; MAKEFUN_OUTPUT_DIR overrides it):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  closeSync,
  type Dirent,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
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

/** Absolute path of the directory holding this script (and game/, screenshots/). */
const scriptDir = fileURLToPath(new URL('.', import.meta.url));
/** Where the entry is assembled: the grader's /output, or MAKEFUN_OUTPUT_DIR for a local run. */
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * The scorer's caps, mirrored from reference/gate.json. text_max_bytes alone decides how much source
 * text the dossier carries; the rest only refuse what the scorer would refuse — a fifth screenshot or
 * one past 256 KiB, a game/ tree past 993 entries or 48 MiB, a game path past 1000 bytes. The game
 * numbers sit below /output's own 1000-entry budget because game/, screenshots/ and dossier.json all
 * draw on it.
 */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/**
 * Copy game/ and screenshots/ from the script's directory into `target`, creating `target` and its
 * screenshots/ first. A missing screenshots/ beside the script is tolerated: the directory is still
 * created empty so buildDossier can report it.
 */
function stageOutput(source: string, target: string): void {
  mkdirSync(target, { recursive: true });
  cpSync(join(source, 'game'), join(target, 'game'), { recursive: true });
  mkdirSync(join(target, 'screenshots'), { recursive: true });
  if (existsSync(join(source, 'screenshots'))) {
    cpSync(join(source, 'screenshots'), join(target, 'screenshots'), { recursive: true });
  }
}

/**
 * Run buildDossier over `dir` and write dossier.json beside game/. A DossierError is a refusal the
 * author has to fix, so every refusal is printed (buildDossier itself stops at the first) and the
 * process exits non-zero; anything else is rethrown untouched.
 */
function writeDossier(dir: string, caps: DossierCaps): void {
  try {
    writeFileSync(join(dir, 'dossier.json'), buildDossier(dir, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(refusalReport(dir, 'game', caps, err));
    process.exitCode = 1;
  }
}

// ---------------------------------------------------------------------------------------------
// Refusal reporting. buildDossier bails on the first problem it meets; the helpers below re-walk
// the entry and list *every* problem, so one local run surfaces all of them at once.
// ---------------------------------------------------------------------------------------------

/** One file found under the tree root: its path relative to the root, and its size. */
interface TreeFile {
  path: string;
  bytes: number;
}

/** What a walk of `<dir>/<root>` collected, in the order buildDossier's own walk would meet it. */
interface TreeScan {
  files: TreeFile[];
  directories: string[];
  /** Paths longer than the cap, as ready-made refusal lines. */
  longPaths: string[];
  /** Total entries seen (files, directories and anything else). */
  entries: number;
  /** Entries per top-level name, used to explain a count overrun. */
  perTop: Map<string, number>;
}

/** Thousands separators for the numbers in refusal lines. */
function group(value: number): string {
  return value.toLocaleString('en-US');
}

/** The `<root>_<key>` cap from `caps`, or undefined when the cap is not set. */
function capOf(caps: DossierCaps, root: 'game' | 'app', key: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined {
  return (caps as unknown as Record<string, number | undefined>)[`${root}_${key}`];
}

/** lstat that answers false instead of throwing for a path that vanished or cannot be read. */
function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/**
 * readdir with Dirents, or an empty list plus a refusal line when the directory cannot be read.
 * `shown` is the path as the refusal message should name it.
 */
function listDir(path: string, shown: string, found: string[]): Dirent[] {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    found.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

/**
 * Walk `<dir>/<root>` depth first from the root. Each entry is classified as file, directory or
 * something else (a link or special file, refused); paths past the byte cap are noted; file sizes
 * are summed by the caller.
 */
function scanTree(dir: string, root: 'game' | 'app', caps: DossierCaps, found: string[]): TreeScan {
  const scan: TreeScan = { files: [], directories: [], longPaths: [], entries: 0, perTop: new Map() };
  const treeDir = join(dir, root);
  const maxPathBytes = capOf(caps, root, 'path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  const pending: string[] = [''];

  while (pending.length > 0) {
    const rel = pending.pop() as string;
    const abs = rel === '' ? treeDir : join(treeDir, rel);
    const shown = rel === '' ? `${root}/` : `${root}/${rel}/`;
    for (const entry of listDir(abs, shown, found)) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const pathBytes = Buffer.byteLength(path);
      if (pathBytes > maxPathBytes) {
        scan.longPaths.push(`dossier cap: ${root}/${path} is a path of ${group(pathBytes)} bytes (max ${group(maxPathBytes)})`);
      }
      scan.entries += 1;
      const stat = lstatSync(join(treeDir, path));
      if (stat.isDirectory()) {
        scan.directories.push(path);
        pending.push(path);
      } else if (stat.isFile()) {
        scan.files.push({ path, bytes: stat.size });
      } else {
        found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
      }
      if (rel !== '') {
        const top = path.slice(0, path.indexOf('/'));
        scan.perTop.set(top, (scan.perTop.get(top) ?? 0) + 1);
      }
    }
  }
  return scan;
}

/** The first eight bytes of a file, for the PNG/JPEG sniff. */
function headBytes(path: string): Buffer {
  const head = Buffer.alloc(8);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, head, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  return head;
}

/** Refusals for the screenshots/ directory: count, each name, each size, each file's magic bytes. */
function screenshotRefusals(dir: string, caps: DossierCaps, found: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!isDir(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return;
  }

  const names = listDir(shotsDir, 'screenshots/', found)
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();

  if (names.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (names.length > maxShots) {
    found.push(`dossier cap: screenshots/ has ${group(names.length)} files (max ${group(maxShots)}): ${names.join(', ')}`);
  }

  for (const name of names) {
    const path = join(shotsDir, name);
    if (!SHOT_NAME.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${group(bytes)} bytes (max ${group(maxShotBytes)})`);
    const head = headBytes(path);
    const jpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!head.equals(PNG_MAGIC) && !jpeg) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
}

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each: cap overruns as
 * `dossier cap:` with the measured value, other rule breaks as `dossier:`. `root` is the handed-in
 * directory (game or app). Only directory listings and each screenshot's first bytes are read.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const treeDir = join(dir, root);

  if (!isDir(treeDir)) {
    found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  } else {
    const scan = scanTree(dir, root, caps, found);
    const maxEntries = capOf(caps, root, 'max_files') ?? Infinity;
    const maxTreeBytes = capOf(caps, root, 'max_bytes') ?? Infinity;
    const maxPathBytes = capOf(caps, root, 'path_max_bytes') ?? GAME_PATH_MAX_BYTES;

    found.push(...scan.longPaths.slice(0, 5));
    if (scan.longPaths.length > 5) {
      found.push(`dossier cap: ... and ${group(scan.longPaths.length - 5)} more paths under ${root}/ over ${group(maxPathBytes)} bytes`);
    }

    if (scan.entries > maxEntries) {
      const worst = [...scan.perTop]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([top, count]) => `${root}/${top}/ (${group(count)})`);
      found.push(`dossier cap: ${root}/ has ${group(scan.entries)} files and directories (max ${group(maxEntries)})${worst.length > 0 ? `; the most in ${worst.join(', ')}` : ''}`);
    }

    let totalBytes = 0;
    for (const file of scan.files) totalBytes += file.bytes;
    if (totalBytes > maxTreeBytes) {
      const biggest = [...scan.files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((file) => `${root}/${file.path} (${group(file.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${group(totalBytes)} bytes (max ${group(maxTreeBytes)}); the largest: ${biggest.join(', ')}`);
    }

    const index = scan.files.find((file) => file.path === 'index.html');
    if (scan.directories.includes('index.html')) {
      found.push(`dossier: ${root}/index.html is a directory, not the page`);
    } else if (index === undefined) {
      found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: ${root}/index.html is ${group(index.bytes)} bytes (max ${group(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  screenshotRefusals(dir, caps, found);
  return found;
}

/**
 * The stderr text for a refused run: every line dossierRefusals finds, then buildDossier's own
 * message (it stopped at the first). When the re-walk itself throws — a file removed mid-scan —
 * fall back to buildDossier's message alone.
 */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // The entry changed under us; buildDossier's message still names one real refusal.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const count = found.length === 1 ? '1 reason' : `${found.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${count}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

// ---- run ----

stageOutput(scriptDir, outputDir);
writeDossier(outputDir, CAPS);
