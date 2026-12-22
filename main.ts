// Neon Kart Rush — make.fun entry builder (Node stdlib only).
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json describing the entry, using the vendored kit helper.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? join(root, 'out'));

mkdirSync(outDir, { recursive: true });
for (const part of ['game', 'screenshots']) {
  const dest = join(outDir, part);
  rmSync(dest, { recursive: true, force: true });
  cpSync(join(root, part), dest, { recursive: true });
}

const dossier = buildDossier(root, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`Neon Kart Rush: wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
