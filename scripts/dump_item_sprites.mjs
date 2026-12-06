// Build frontend/src/itemSprites.json: item name -> index of its icon in
// Pokemon Showdown's item sprite sheet (itemicons-sheet.png, 24px cells, 16 per
// row). The item picker draws icons from the sheet with it.
//
//   node scripts/dump_item_sprites.mjs
//
// Indexes come from the pokemon-showdown engine in sim/ (its `champions` mod
// first, then gen9). An item the engine does not know is left out and shows no
// icon. Re-run after adding items.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(new URL('../sim/package.json', import.meta.url));
const { Dex } = require('pokemon-showdown');
const dexes = [Dex.mod('champions'), Dex.mod('gen9')];
const items = JSON.parse(fs.readFileSync(new URL('../vgc_toolkit/data/items.json', import.meta.url), 'utf8'));

const out = {};
const missing = [];
for (const it of Object.values(items)) {
  const hit = dexes.map((d) => d.items.get(it.name)).find((i) => i.exists && i.spritenum);
  if (hit) out[it.name] = hit.spritenum;
  else missing.push(it.name);
}
const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
fs.writeFileSync(new URL('../frontend/src/itemSprites.json', import.meta.url), JSON.stringify(sorted, null, 0).replace(/,"/g, ',\n"') + '\n');
console.log(`${Object.keys(out).length} icons written; no icon for: ${missing.join(', ') || 'none'}`);
