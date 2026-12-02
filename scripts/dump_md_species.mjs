// Dump mainline data for the predicted Regulation M-D additions (Tatsugiri,
// Heatran, Dondozo, the Lati twins and their Megas, the Swords of Justice,
// Regieleki and Regidrago) from the pokemon-showdown engine in sim/.
//
//   node scripts/dump_md_species.mjs > scripts/md_species.json
//
// Same schema as dump_mc_species.mjs: name, types, base stats, abilities,
// weight and the Gen 8 + Gen 9 learnset per species, the moves those learnsets
// use (moves.json schema), and the engine's Mega Stones.
import { createRequire } from 'node:module';

const require = createRequire(new URL('../sim/package.json', import.meta.url));
const { Dex } = require('pokemon-showdown');
const dex = Dex.mod('gen9');

const SPECIES = { tatsugiri: 'Tatsugiri', 'tatsugiri-mega': 'Tatsugiri-Curly-Mega',
  'tatsugiri-droopy': 'Tatsugiri-Droopy', 'tatsugiri-droopy-mega': 'Tatsugiri-Droopy-Mega',
  'tatsugiri-stretchy': 'Tatsugiri-Stretchy', 'tatsugiri-stretchy-mega': 'Tatsugiri-Stretchy-Mega',
  heatran: 'Heatran', 'heatran-mega': 'Heatran-Mega', dondozo: 'Dondozo',
  latias: 'Latias', 'latias-mega': 'Latias-Mega', latios: 'Latios', 'latios-mega': 'Latios-Mega',
  cobalion: 'Cobalion', terrakion: 'Terrakion', virizion: 'Virizion', regieleki: 'Regieleki', regidrago: 'Regidrago',
  // Regulation M-D as released (2026-12-01): the rest of the official list.
  grumpig: 'Grumpig', flygon: 'Flygon', zangoose: 'Zangoose', seviper: 'Seviper', kecleon: 'Kecleon',
  regirock: 'Regirock', registeel: 'Registeel', regice: 'Regice', 'porygon-z': 'Porygon-Z', regigigas: 'Regigigas',
  cryogonal: 'Cryogonal', 'greninja-bond': 'Greninja-Bond', grafaiai: 'Grafaiai', flamigo: 'Flamigo' };

function mainlineLearnset(name) {
  const moves = new Set();
  let sp = dex.species.get(name);
  while (sp && sp.exists) {
    const data = dex.species.getLearnsetData(sp.id);
    // The latest games the species appears in: Gen 8 + 9 where it has entries
    // there, otherwise its newest generation (Zangoose, Seviper, Kecleon and
    // Grumpig last had learnsets in Gen 7).
    const entries = Object.entries((data && data.learnset) || {});
    const gens = new Set(entries.flatMap(([, src]) => src.map((x) => Number(x[0]))));
    const want = (gens.has(9) || gens.has(8)) ? [8, 9] : [Math.max(0, ...gens)];
    for (const [move, sources] of entries) {
      if (sources.some((x) => want.includes(Number(x[0])))) moves.add(dex.moves.get(move).name);
    }
    if (!data?.learnset && sp.baseSpecies !== sp.name) { sp = dex.species.get(sp.baseSpecies); continue; }
    sp = sp.prevo ? dex.species.get(sp.prevo) : null;
  }
  return [...moves].sort();
}

const species = {}, moves = {}, stones = {};
for (const [id, name] of Object.entries(SPECIES)) {
  const sp = dex.species.get(name);
  if (!sp.exists) throw new Error(`unknown species ${name}`);
  const learnset = sp.isMega ? [] : mainlineLearnset(name);
  species[id] = {
    engine_id: sp.id, name: sp.name, types: sp.types, base: { ...sp.baseStats },
    abilities: Object.values(sp.abilities), weight_kg: sp.weightkg, learnset,
  };
  if (sp.isMega) stones[id] = sp.requiredItem;
  for (const mv of learnset) {
    if (moves[mv]) continue;
    const m = dex.moves.get(mv);
    moves[mv] = { name: m.name, type: m.type, category: m.category, base_power: m.basePower,
      accuracy: m.accuracy === true ? null : m.accuracy, pp: m.pp, priority: m.priority,
      target: m.target, flags: m.flags, short_desc: m.shortDesc || m.desc || '' };
  }
}
// Moves the Champions M-D learnsets use that no Gen 8 + 9 learnset above pulled in.
for (const mv of ['Astonish', 'Camouflage', 'Conversion', 'Conversion 2', 'Double Kick', 'Metal Claw', 'Poison Tail',
  'Splash', 'Tera Blast', 'Crush Grip', 'Doodle']) {
  if (moves[mv]) continue;
  const m = dex.moves.get(mv);
  if (!m.exists) throw new Error(`unknown move ${mv}`);
  moves[mv] = { name: m.name, type: m.type, category: m.category, base_power: m.basePower,
    accuracy: m.accuracy === true ? null : m.accuracy, pp: m.pp, priority: m.priority,
    target: m.target, flags: m.flags, short_desc: m.shortDesc || m.desc || '' };
}
console.log(JSON.stringify({
  _note: 'Gen 8 + Gen 9 mainline data from the pokemon-showdown engine in sim/ (scripts/dump_md_species.mjs) for the '
       + 'Regulation M-D additions. Consumed by scripts/add_md_release.py.',
  species, moves, stones,
}, null, 1));
