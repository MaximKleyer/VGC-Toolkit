// Engine-level checks (need pokemon-showdown installed): the provisional M-C
// format validates the confirmed additions, and the confirmed-ability patch
// really changes battle outcomes. Run with `npm test` in sim/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ps from 'pokemon-showdown';
import { patchChampionsData, resolveFormat, normalizeTeam, validateTeam, SYNTHETIC_FORMATS, Battle } from './server.mjs';
import { pressure } from './bot.mjs';
import { parsePos } from './protocol.mjs';

const { Dex, Teams, BattleStream, getPlayerStreams } = ps;

const MC_PASTE = `Rillaboom @ Miracle Seed
Ability: Grassy Surge
Level: 50
EVs: 32 HP / 32 Atk / 2 Def
Adamant Nature
- Fake Out
- Grassy Glide
- Wood Hammer
- Knock Off

Golisopod-Mega @ Golisopodite
Ability: Emergency Exit
Level: 50
EVs: 32 HP / 32 Atk / 2 SpD
Brave Nature
- First Impression
- Iron Head
- Close Combat
- Protect

Absol-Mega-Z @ Absolite Z
Ability: Sharpness
Level: 50
EVs: 4 HP / 32 Atk / 30 Spe
Jolly Nature
- Night Slash
- Sucker Punch
- Protect
- Swords Dance

Salamence-Mega @ Salamencite
Ability: Aerilate
Level: 50
EVs: 4 HP / 32 Atk / 30 Spe
Jolly Nature
- Double-Edge
- Dragon Claw
- Tailwind
- Protect

Baxcalibur-Mega @ Baxcaliburite
Ability: Thermal Exchange
Level: 50
EVs: 32 HP / 32 Atk / 2 SpD
Adamant Nature
- Glaive Rush
- Icicle Crash
- Ice Shard
- Protect

Lucario-Mega-Z @ Lucarionite Z
Ability: Aura Guard
Level: 50
EVs: 4 HP / 32 SpA / 30 Spe
Timid Nature
- Aura Sphere
- Flash Cannon
- Vacuum Wave
- Protect
`;

test('confirmed M-C abilities are patched into the champions mod', () => {
  patchChampionsData();
  const dex = Dex.mod('champions');
  assert.equal(dex.abilities.get('Aura Guard').exists, true);
  assert.equal(dex.species.get('Lucario-Mega-Z').abilities[0], 'Aura Guard');
  assert.equal(dex.species.get('Absol-Mega-Z').abilities[0], 'Sharpness');
  assert.equal(dex.species.get('Garchomp-Mega-Z').abilities[0], 'Levitate');
});

test('the provisional M-C format validates a team of the ten additions', () => {
  patchChampionsData();
  const fid = 'gen9championsvgc2026regmc';
  assert.ok(SYNTHETIC_FORMATS[fid]);
  assert.equal(resolveFormat(fid), 'gen9championsvgc2026regmb@@@!Obtainable');
  // The sidecar aliases the two stone spellings before import; mirror that here.
  const team = Teams.import(MC_PASTE.replace('Golisopodite', 'Golisopite').replace('Baxcaliburite', 'Baxcalibrite'));
  assert.equal(team.length, 6);
  assert.deepEqual(normalizeTeam(team, fid), []);
  assert.deepEqual(team.map((s) => s.species), ['Rillaboom', 'Golisopod', 'Absol', 'Salamence', 'Baxcalibur', 'Lucario']);
  assert.equal(validateTeam(fid, team), null, 'provisional M-C should accept the additions');
  assert.ok(validateTeam('gen9championsvgc2026regmb', team), 'plain M-B must still reject them');
});

const MC_RELEASE_PASTE = `Sirfetch'd @ Leek
Ability: Scrappy
Level: 50
EVs: 32 HP / 32 Atk / 2 SpD
Adamant Nature
- Meteor Assault
- Close Combat
- Brave Bird
- Protect

Pawmot @ Air Balloon
Ability: Iron Fist
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Jolly Nature
- Double Shock
- Close Combat
- Revival Blessing
- Protect

Toxtricity @ Normal Gem
Ability: Punk Rock
Level: 50
EVs: 2 HP / 32 SpA / 32 Spe
Timid Nature
- Overdrive
- Boomburst
- Shift Gear
- Protect

Indeedee-F @ Psychic Seed
Ability: Psychic Surge
Level: 50
EVs: 32 HP / 32 SpD / 2 Spe
Calm Nature
- Follow Me
- Expanding Force
- Helping Hand
- Protect

Perrserker @ Rocky Helmet
Ability: Steely Spirit
Level: 50
EVs: 32 HP / 32 Atk / 2 Def
Adamant Nature
- Iron Head
- Slash
- Fake Out
- Protect

Gogoat @ Terrain Extender
Ability: Grass Pelt
Level: 50
EVs: 32 HP / 32 Atk / 2 SpD
Adamant Nature
- Horn Leech
- Milk Drink
- Bulk Up
- Protect
`;

test('the provisional M-C format validates the release Pokémon and items', () => {
  patchChampionsData();
  const fid = 'gen9championsvgc2026regmc';
  const team = Teams.import(MC_RELEASE_PASTE);
  assert.equal(team.length, 6);
  assert.deepEqual(normalizeTeam(team, fid), []);
  assert.deepEqual(team.map((s) => s.item), ['Leek', 'Air Balloon', 'Normal Gem', 'Psychic Seed', 'Rocky Helmet', 'Terrain Extender']);
  assert.equal(validateTeam(fid, team), null, 'provisional M-C should accept the release');
  assert.ok(validateTeam('gen9championsvgc2026regmb', team), 'plain M-B must still reject them');
  assert.equal(SYNTHETIC_FORMATS.gen9championsvgc2026regmcexp, undefined, 'the experimental format is gone');
});

test('the M-C move and ability changes are patched into the engine', () => {
  patchChampionsData();
  const dex = Dex.mod('champions');
  assert.equal(dex.moves.get('Slash').basePower, 80);
  assert.equal(dex.moves.get('Meteor Assault').basePower, 170);
  assert.equal(dex.moves.get('Snipe Shot').basePower, 85);
  assert.equal(dex.moves.get('Double Shock').flags.punch, 1);
  assert.equal(dex.moves.get('Wish').pp, 8);
  assert.equal(dex.moves.get('Strength Sap').pp, 8);
  assert.equal(dex.moves.get('Milk Drink').target, 'adjacentAllyOrSelf');
  assert.equal(dex.moves.get('Close Combat').basePower, 120, 'other moves untouched');
  assert.equal(dex.species.get('Golisopod-Mega').abilities[0], 'Tough Claws');
  assert.equal(dex.species.get('Baxcalibur-Mega').abilities[0], 'Thermal Exchange');
  assert.equal(dex.species.get('Salamence-Mega').abilities[0], 'Aerilate');
  assert.equal(typeof dex.abilities.get('Run Away').onTrapPokemon, 'function');
});

// Psychic Surge starts the terrain on entry and the Psychic Seed pops; Pawmot's
// Air Balloon makes it float over Garchomp's Earthquake (a doubles choice needs
// the target: "move 1 1").
test('Psychic Surge, a Seed and Air Balloon work in a real doubles battle', async () => {
  const p1 = Teams.import(`Indeedee-F @ Psychic Seed\nAbility: Psychic Surge\nLevel: 50\n- Follow Me\n- Protect\n\nPawmot @ Air Balloon\nAbility: Volt Absorb\nLevel: 50\n- Close Combat\n`);
  const p2 = Teams.import(`Kingambit @ Black Glasses\nAbility: Defiant\nLevel: 50\n- Protect\n\nGarchomp @ Life Orb\nAbility: Rough Skin\nLevel: 50\n- Earthquake\n`);
  const stream = new BattleStream();
  const streams = getPlayerStreams(stream);
  const spec = { formatid: 'gen9championsdoublescustomgame', seed: [4, 3, 2, 1] };
  streams.omniscient.write(`>start ${JSON.stringify(spec)}\n>player p1 ${JSON.stringify({ name: 'A', team: Teams.pack(p1) })}\n>player p2 ${JSON.stringify({ name: 'B', team: Teams.pack(p2) })}`);
  const seen = [];
  let done = false;
  const timer = setTimeout(() => { done = true; stream.destroy(); }, 15000);   // never hang the suite
  for await (const chunk of streams.omniscient) {
    for (const line of chunk.split('\n')) {
      seen.push(line);
      if (line.startsWith('|teampreview')) streams.omniscient.write('>p1 team 12\n>p2 team 12');
      if (line === '|turn|1') streams.omniscient.write('>p1 move 1, move 1 1\n>p2 move 1, move 1');
      if (line === '|turn|2' || line.startsWith('|win|') || line.startsWith('|error|')) done = true;
    }
    if (done) { stream.destroy(); break; }
  }
  clearTimeout(timer);
  assert.ok(!seen.some((l) => l.startsWith('|error|')), seen.filter((l) => l.startsWith('|error|')).join(' ; '));
  assert.ok(seen.includes('|turn|2'), `battle did not reach turn 2: ${seen.slice(-12).join(' ; ')}`);
  assert.ok(seen.some((l) => l.startsWith('|-fieldstart|move: Psychic Terrain')), 'Psychic Surge set the terrain');
  assert.ok(seen.some((l) => l.startsWith('|-enditem|p1a: Indeedee|Psychic Seed')), 'the Psychic Seed popped on the terrain');
  assert.ok(seen.some((l) => /\|-immune\|p1b: Pawmot/.test(l)), `Air Balloon floated over Earthquake: ${seen.filter((l) => /Pawmot/.test(l)).join(' ; ')}`);
});

// Unburden: the same Psychic Surge pops Sneasler's Psychic Seed as the leads come
// in and its Speed doubles, so it moves before a 200-Speed Jolly Aerodactyl;
// switching out ends the boost although the Seed stays gone. The reducer (both
// players' views) and the bot's speed estimate have to agree with the engine.
test('Unburden doubles Speed once the Seed pops, until the holder switches out', async () => {
  const p1 = Teams.import(`Indeedee-F @ Focus Sash\nAbility: Psychic Surge\nLevel: 50\n- Calm Mind\n\nSneasler @ Psychic Seed\nAbility: Unburden\nLevel: 50\n- Swords Dance\n\nKingambit @ Black Glasses\nAbility: Defiant\nLevel: 50\n- Swords Dance\n`);
  const p2 = Teams.import(`Aerodactyl @ Focus Sash\nAbility: Pressure\nLevel: 50\nEVs: 32 Spe\nJolly Nature\n- Hone Claws\n\nAmoonguss @ Sitrus Berry\nAbility: Regenerator\nLevel: 50\n- Growth\n`);
  const battle = new Battle({ format: 'gen9championsdoublescustomgame', p1: { name: 'A', team: p1 }, p2: { name: 'B', team: p2 }, bot: 'default', seed: [1, 2, 3, 4] });
  // The M-B / M-C formats show the bot p1's Open Team Sheet; this custom game does not.
  battle.botView.sides.p1.sheet = p1.map((s) => ({ species: s.species, item: s.item, ability: s.ability, moves: s.moves }));
  const engine = () => battle.stream.battle.p1.active[1];
  const mine = () => battle.state.sides.p1.active[1];         // p1's own view
  const botSees = () => battle.botView.sides.p1.active[1];     // the bot's view of p1
  const settled = () => new Promise((r) => setTimeout(r, 20)); // the bot's stream catches up
  const movers = (turn) => {   // who moved in that turn, in order
    const log = battle.state.log;
    const from = log.indexOf(`|turn|${turn}`), to = log.indexOf(`|turn|${turn + 1}`);
    return log.slice(from, to < 0 ? undefined : to).filter((l) => l.startsWith('|move|')).map((l) => parsePos(l.split('|')[2]).name);
  };
  try {
    await battle.nextEvent(5000);
    if (battle.state.request?.teamPreview) await battle.choose('team 123');
    await settled();
    assert.ok(battle.state.log.includes('|-enditem|p1b: Sneasler|Psychic Seed'), 'the Seed popped on Psychic Terrain');
    const raw = engine().storedStats.spe;
    assert.equal(battle.stream.battle.p2.active[0].getStat('spe'), 200, 'a 200-Speed Aerodactyl');
    assert.ok(raw < 200 && 2 * raw > 200, `Sneasler (${raw}) is only faster with Unburden`);
    assert.equal(engine().getStat('spe'), 2 * raw, 'Unburden doubles Speed');
    assert.deepEqual([mine().item, mine().itemLost], ['', true]);
    assert.equal(botSees().itemLost, true);
    assert.equal(pressure(battle.state, battle.dex, 'p1').ours.find((o) => o.species === 'Sneasler').speed, 2 * raw, 'the bot\'s speed for its own Sneasler is the engine\'s');
    assert.equal(pressure(battle.botView, battle.dex, 'p2').order[0].species, 'Sneasler', 'the bot sees the foe Sneasler outspeed');
    await battle.choose('move 1, move 1');
    assert.deepEqual(movers(1), ['Sneasler', 'Aerodactyl', 'Indeedee', 'Amoonguss']);

    await battle.choose('move 1, switch 3');   // Sneasler out for Kingambit
    await battle.choose('move 1, switch 3');   // and back in
    await settled();
    assert.equal(mine().species, 'Sneasler');
    assert.equal(engine().item, '', 'the Seed stays gone');
    assert.equal(engine().getStat('spe'), raw, 'the boost ended with the switch');
    assert.deepEqual([mine().item, mine().itemLost], ['', false]);
    assert.equal(botSees().itemLost, false);
    assert.equal(pressure(battle.state, battle.dex, 'p1').ours.find((o) => o.species === 'Sneasler').speed, raw);
    assert.equal(pressure(battle.botView, battle.dex, 'p2').order[0].species, 'Aerodactyl');
    await battle.choose('move 1, move 1');
    assert.deepEqual(movers(4), ['Aerodactyl', 'Sneasler', 'Indeedee', 'Amoonguss']);
    assert.deepEqual(battle.state.errors, []);
  } finally {
    try { battle.stream.destroy(); } catch { /* already ended */ }
  }
});

// Play turn 1 of a fixed-seed 1v1 and return the damage Lucario took.
async function kowtowIntoLucario(seed) {
  const p1 = Teams.import(`Lucario @ Lucarionite Z\nAbility: Inner Focus\nLevel: 50\nEVs: 32 HP / 32 Def\nBold Nature\n- Swords Dance\n- Protect\n`);
  const p2 = Teams.import(`Kingambit @ Black Glasses\nAbility: Defiant\nLevel: 50\nEVs: 32 Atk\nAdamant Nature\n- Kowtow Cleave\n`);
  const stream = new BattleStream();
  const streams = getPlayerStreams(stream);
  const spec = { formatid: 'gen9championscustomgame', seed };   // custom game: no legality checks
  streams.omniscient.write(`>start ${JSON.stringify(spec)}\n>player p1 ${JSON.stringify({ name: 'L', team: Teams.pack(p1) })}\n>player p2 ${JSON.stringify({ name: 'K', team: Teams.pack(p2) })}`);
  let damage = null; let species = null;
  for await (const chunk of streams.omniscient) {
    for (const line of chunk.split('\n')) {
      if (line.startsWith('|teampreview')) streams.omniscient.write('>p1 team 1\n>p2 team 1');
      if (line === '|turn|1') streams.omniscient.write('>p1 move 1 mega\n>p2 move 1');
      if (line.startsWith('|detailschange|p1a')) species = line.split('|')[3].split(',')[0];
      if (line.startsWith('|-damage|p1a: Lucario|')) {
        const [hp, max] = line.split('|')[3].split(' ')[0].split('/').map(Number);
        damage = max - hp;
      }
      if (line === '|turn|2' || line.startsWith('|win|')) { stream.destroy(); return { damage, species }; }
    }
  }
  return { damage, species };
}

test('Aura Guard halves a contact hit in a real battle', async () => {
  const seed = [11, 22, 33, 44];
  patchChampionsData();
  const guarded = await kowtowIntoLucario(seed);
  assert.equal(guarded.species, 'Lucario-Mega-Z');
  assert.ok(guarded.damage > 0);
  // Same seed, ability reverted -> roughly double the damage.
  const dex = Dex.mod('champions');
  dex.data.Pokedex.lucariomegaz.abilities = { 0: 'Adaptability' };
  dex.species.speciesCache?.clear?.();
  const plain = await kowtowIntoLucario(seed);
  patchChampionsData();
  assert.ok(plain.damage > guarded.damage * 1.8 && plain.damage < guarded.damage * 2.2,
    `expected ~2x: guarded=${guarded.damage} plain=${plain.damage}`);
});

test('Mega Floette normalises to the legal Floette-Eternal base forme', () => {
  const team = Teams.import(`Floette-Eternal-Mega @ Floettite
Ability: Fairy Aura
Level: 50
Timid Nature
- Protect
- Dazzling Gleam
- Moonblast
- Light of Ruin
`);
  assert.equal(team[0].species, 'Floette-Mega');
  assert.deepEqual(normalizeTeam(team, 'gen9championsvgc2026regmb'), []);
  assert.equal(team[0].species, 'Floette-Eternal');
  assert.equal(team[0].item, 'Floettite');
  const problems = (validateTeam('gen9championsvgc2026regmb', team) || []).filter((x) => !/^You must bring/.test(x));
  assert.deepEqual(problems, []);
});

test('ability overrides from the toolkit patch the engine (Mega Golisopod)', () => {
  patchChampionsData({ 'golisopod-mega': ['Battle Armor'], 'no-such-mon': ['Levitate'], 'baxcalibur-mega': ['Not An Ability'] });
  const dex = Dex.mod('champions');
  assert.equal(dex.species.get('Golisopod-Mega').abilities[0], 'Battle Armor');
  assert.equal(dex.species.get('Baxcalibur-Mega').abilities[0], 'Thermal Exchange', 'an ability the engine does not know leaves its data alone');
  assert.equal(dex.species.get('Golisopod').abilities[0], 'Emergency Exit', 'the base form is untouched');
  assert.equal(dex.species.get('Lucario-Mega-Z').abilities[0], 'Aura Guard', 'confirmed fixes still apply');
  patchChampionsData();   // back to the committed overrides file
});

test('a mega set keeps a base-form ability until it Mega Evolves', () => {
  const team = Teams.import(`Staraptor-Mega @ Staraptite
Ability: Contrary
Level: 50
Jolly Nature
- Brave Bird
- Close Combat
- Tailwind
- Protect
`);
  assert.deepEqual(normalizeTeam(team, 'gen9championsvgc2026regmb'), []);
  assert.equal(team[0].species, 'Staraptor');
  assert.equal(team[0].ability, 'Intimidate', 'the mega ability is not the base form\'s: use its first ability');
  assert.equal(validateTeam('gen9championsvgc2026regmb', team).filter((x) => !/^You must bring/.test(x)).length, 0);
  const same = Teams.import(`Golisopod-Mega @ Golisopite
Ability: Emergency Exit
Level: 50
- Protect
`);
  normalizeTeam(same, 'gen9championsvgc2026regmc');
  assert.equal(same[0].ability, 'Emergency Exit', 'an ability the base form has is kept');
});

// Turn 1 of a fixed-seed 1v1 in which p1 Mega Evolves; the engine's own view of p1's active Pokémon afterwards.
async function megaTurnOne(paste, seed = [5, 6, 7, 8]) {
  const p1 = Teams.import(paste);
  normalizeTeam(p1, 'gen9championsvgc2026regmc');
  const p2 = Teams.import(`Amoonguss @ Rocky Helmet\nAbility: Regenerator\nLevel: 50\n- Protect\n`);
  const stream = new BattleStream();
  const streams = getPlayerStreams(stream);
  const spec = { formatid: 'gen9championscustomgame', seed };
  streams.omniscient.write(`>start ${JSON.stringify(spec)}\n>player p1 ${JSON.stringify({ name: 'A', team: Teams.pack(p1) })}\n>player p2 ${JSON.stringify({ name: 'B', team: Teams.pack(p2) })}`);
  for await (const chunk of streams.omniscient) {
    for (const line of chunk.split('\n')) {
      if (line.startsWith('|teampreview')) streams.omniscient.write('>p1 team 1\n>p2 team 1');
      if (line === '|turn|1') streams.omniscient.write('>p1 move 1 mega\n>p2 move 1');
      if (line === '|turn|2' || line.startsWith('|win|')) {
        const mon = stream.battle.p1.active[0];
        const out = { species: mon.species.name, ability: mon.ability, set: p1[0] };
        stream.destroy();
        return out;
      }
    }
  }
  return null;
}

test('Mega Golisopod fights with the toolkit-chosen ability once it has evolved', async () => {
  patchChampionsData({ 'golisopod-mega': ['Battle Armor'] });
  const r = await megaTurnOne(`Golisopod-Mega @ Golisopite\nAbility: Battle Armor\nLevel: 50\nBrave Nature\n- Iron Head\n- Protect\n`);
  assert.equal(r.set.ability, 'Emergency Exit', 'brought as the base form with its own ability');
  assert.equal(r.species, 'Golisopod-Mega');
  assert.equal(r.ability, 'battlearmor');
  patchChampionsData();
});

// The rule the Battle tab's replacement screen follows: with two slots emptied
// and one Pokémon left, the legal choice is "switch N, pass"; naming the same
// Pokémon twice is what used to produce "can only switch in once".
test('forced replacements with one Pokémon left are "switch N, pass"', async () => {
  const boom = (species) => ({ species, item: 'Sitrus Berry', ability: 'Inner Focus', level: 50, moves: ['Explosion'] });
  const wall = (species) => ({ species, item: 'Leftovers', ability: 'Thick Fat', level: 50, moves: ['Protect'] });
  const p1 = [boom('Glalie'), boom('Golem'), { species: 'Kingambit', item: 'Black Glasses', ability: 'Defiant', level: 50, moves: ['Iron Head'] }];
  const p2 = [wall('Snorlax'), wall('Blissey'), wall('Chansey'), wall('Wobbuffet')];
  const battle = new Battle({ format: 'gen9championsdoublescustomgame', p1: { name: 'A', team: p1 }, p2: { name: 'B', team: p2 }, bot: 'default', seed: [1, 2, 3, 4] });
  await battle.nextEvent(5000);
  if (battle.state.request?.teamPreview) await battle.choose('team 123');   // bring all three
  assert.ok(battle.state.request?.active, `expected a move request: ${JSON.stringify(battle.state.request)}`);
  await battle.choose('move 1, move 1');                      // both explode into a double Protect
  assert.deepEqual(battle.state.request?.forceSwitch, [true, true], JSON.stringify(battle.state.request));
  const twice = await battle.choose('switch 3, switch 3');
  assert.equal(twice.ok, false);
  assert.match(battle.state.errors.at(-1), /can only switch in once/);
  const pass = await battle.choose('switch 3, pass');
  assert.equal(pass.ok, true, battle.state.errors.join(' | '));
  assert.equal(battle.state.sides.p1.active[0]?.species, 'Kingambit');
  assert.equal(battle.state.sides.p1.active[1]?.fainted, true, 'the passed slot stays empty (its fainted occupant is shown greyed out)');
});

// Regulation M-D: the new Mega abilities change real battles.
// Mega Tatsugiri gets Sp. Atk +1 as it Mega Evolves (Special Order), and Mega
// Heatran gets Defense +2 from a Water hit (Water Compaction).
test('M-D Megas: Special Order and Water Compaction trigger in battle', async () => {
  patchChampionsData();
  const dex = Dex.forFormat(resolveFormat('gen9championsvgc2026regmd'));
  assert.equal(SYNTHETIC_FORMATS.gen9championsvgc2026regmdexp, undefined, 'the prediction format is gone');
  assert.ok(!SYNTHETIC_FORMATS.gen9championsvgc2026regmd.experimental);
  assert.equal(dex.species.get('Tatsugiri-Droopy-Mega').abilities[0], 'Special Order');
  assert.equal(dex.species.get('Tatsugiri-Stretchy-Mega').abilities[0], 'Special Order');
  // Every release Pokemon and item validates in the provisional format.
  const md = Teams.import(`Tatsugiri-Droopy @ Tatsugirinite\nAbility: Commander\nLevel: 50\n- Draco Meteor\n\nDondozo @ Assault Vest\nAbility: Unaware\nLevel: 50\n- Order Up\n\nRegigigas @ Choice Band\nAbility: Slow Start\nLevel: 50\n- Crush Grip\n\nGreninja-Bond @ Choice Specs\nAbility: Battle Bond\nLevel: 50\n- Water Shuriken\n\nGrafaiai @ Mirror Herb\nAbility: Prankster\nLevel: 50\n- Doodle\n\nPorygon-Z @ Weakness Policy\nAbility: Adaptability\nLevel: 50\n- Tri Attack\n`);
  assert.deepEqual(normalizeTeam(md, 'gen9championsvgc2026regmd'), []);
  assert.equal(validateTeam('gen9championsvgc2026regmd', md), null);
  assert.equal(dex.species.get('Tatsugiri-Mega').abilities[0], 'Special Order');
  assert.equal(dex.species.get('Heatran-Mega').abilities[0], 'Water Compaction');
  const p1 = Teams.import(`Tatsugiri @ Tatsugirinite\nAbility: Commander\nLevel: 50\n- Surf\n\nIndeedee-F @ Focus Sash\nAbility: Psychic Surge\nLevel: 50\n- Protect\n`);
  const p2 = Teams.import(`Heatran @ Heatranite\nAbility: Flash Fire\nLevel: 50\n- Protect\n- Flash Cannon\n\nKingambit @ Black Glasses\nAbility: Defiant\nLevel: 50\n- Protect\n`);
  const stream = new BattleStream();
  const streams = getPlayerStreams(stream);
  const spec = { formatid: 'gen9championsdoublescustomgame', seed: [5, 6, 7, 8] };
  streams.omniscient.write(`>start ${JSON.stringify(spec)}\n>player p1 ${JSON.stringify({ name: 'A', team: Teams.pack(p1) })}\n>player p2 ${JSON.stringify({ name: 'B', team: Teams.pack(p2) })}`);
  const seen = [];
  let done = false;
  const timer = setTimeout(() => { done = true; stream.destroy(); }, 15000);
  for await (const chunk of streams.omniscient) {
    for (const line of chunk.split('\n')) {
      seen.push(line);
      if (line.startsWith('|teampreview')) streams.omniscient.write('>p1 team 12\n>p2 team 12');
      if (line === '|turn|1') streams.omniscient.write('>p1 move 1 mega, move 1\n>p2 move 2 1 mega, move 1');
      if (line === '|turn|2' || line.startsWith('|win|') || line.startsWith('|error|')) done = true;
    }
    if (done) { stream.destroy(); break; }
  }
  clearTimeout(timer);
  assert.ok(!seen.some((l) => l.startsWith('|error|')), seen.filter((l) => l.startsWith('|error|')).join(' ; '));
  assert.ok(seen.some((l) => /^\|-boost\|p1a: Tatsugiri\|spa\|1/.test(l)), `Special Order: ${seen.filter((l) => /Tatsugiri/.test(l)).join(' ; ')}`);
  assert.ok(seen.some((l) => /^\|-boost\|p2a: Heatran\|def\|2/.test(l)), `Water Compaction: ${seen.filter((l) => /Heatran/.test(l)).join(' ; ')}`);
});
