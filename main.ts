// token-launch-radar: the entry itself.
//
// Reads the sealed snapshot, values every protocol that records no token with the
// peer-multiple model in lib/model.ts, writes the ranked board and the page's data,
// copies the dashboard and the screenshots, and writes the dossier the judge reads.
//
// Node 22.18+ (the bounty's node22 runtime), the standard library only, no network.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, parseSnapshot, toBoard } from './lib/model.ts';
import { farmPlan } from './lib/plans.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASH_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory>\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const radar = buildRadar(snapshot, farmPlan);
const rows = toBoard(radar.entries);
const issue = boardIssue(rows, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the board would be refused: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows })}\n`);
writeFileSync(
  join(out, 'data.js'),
  `/* generated from ${snapshot.as_of} — the page reads this and nothing else */\nwindow.RADAR = ${JSON.stringify(radar)};\n`,
);

/** Every regular file under `from` into `to`, keeping the relative path, dot names skipped. */
function copyTree(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      copied.push(...copyTree(src, dst));
    } else {
      copyFileSync(src, dst);
      copied.push(dst.slice(to.length + 1));
    }
  }
  return copied;
}

const dash = copyTree(join(here, 'dashboard'), join(out, 'dashboard'));
if (!dash.includes('index.html') || !dash.some((f) => f.endsWith('.css')) || !dash.some((f) => f.endsWith('.js'))) {
  process.stderr.write('token radar: dashboard/ needs index.html, a .css file and a .js file\n');
  process.exit(1);
}

const shots = copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3 || shots.length > 4) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length}, the gate takes 3 or 4\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!PLAIN_NAME.test(name.split('/').pop()!)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SHOT_CAPS, dashboard: DASH_CAPS }),
);

const top = radar.entries[0]!;
const covered = snapshot.watchlist.filter((slug) => radar.entries.some((e) => e.slug === slug)).length;
process.stdout.write(
  `token radar: ${radar.protocols} protocols, ${radar.pre_token} record no token, ${radar.watchlist_size} on the watchlist\n` +
    `token radar: watchlist covered ${covered}/${snapshot.watchlist.length}, ${radar.excluded.length} products set aside\n` +
    `token radar: top of the board ${top.name} (${top.slug}) at $${top.implied_value_usd.toLocaleString('en-US')}\n` +
    `token radar: wrote board.json (${rows.length} rows), data.js, dashboard/ (${dash.length} files), screenshots/ (${shots.length}) and dossier.json\n`,
);
