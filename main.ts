// DealHawk — entry for make.fun black-friday-deal-finder-01.
// The site is the app/ folder beside this file: plain static files (index.html
// + ES modules + CSS, no build step, no library, no network request). This program
// hands it in: it copies app/ and screenshots/ to /output and writes
// /output/dossier.json with the vendored make.fun library
// (vendor/makefun-frontend.ts, copied from the kit, unchanged).
//
// Run locally: `node serve.ts`, then open http://localhost:8080.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail fast with a readable message if the site is missing.
if (!existsSync(join(here, 'app', 'index.html'))) {
  throw new Error('app/index.html is missing: the site must open at app/index.html');
}

// Screenshots: 1–4 PNG files, each under 256 KiB (the scorer's cap).
const shotDir = join(here, 'screenshots');
const shots = existsSync(shotDir)
  ? readdirSync(shotDir).filter((f) => f.endsWith('.png'))
  : [];
if (shots.length < 1 || shots.length > 4) {
  throw new Error(`expected 1-4 screenshots, found ${shots.length}`);
}
for (const f of shots) {
  if (statSync(join(shotDir, f)).size > 262144) {
    throw new Error(`screenshot ${f} is over 262144 bytes`);
  }
}
console.log(`DealHawk: ${shots.length} screenshot(s) OK, writing dossier to ${out}`);
console.log(`DealHawk: app/ is ${readdirSync(join(here, 'app')).length} files; dossier follows.`);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'app'), join(out, 'app'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
// bytes; the rest refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in app/ or 16 MiB of
// app files, or a path under app/ longer than 1000 bytes).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 }, app_max_files: 993, app_max_bytes: 16777216 }),
);
