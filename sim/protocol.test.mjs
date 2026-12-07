// node --test sim/   (no pokemon-showdown needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLine, newState, parseHP, parsePos, syncOwnSide } from './protocol.mjs';

test('position and HP parsing', () => {
  assert.deepEqual(parsePos('p2b: Incineroar'), { side: 'p2', slot: 1, name: 'Incineroar' });
  assert.deepEqual(parsePos('p1: You'), { side: 'p1', slot: 0, name: 'You' });
  assert.equal(parsePos('nonsense'), null);
  assert.deepEqual(parseHP('181/182 brn'), { hp: 181, maxhp: 182, status: 'brn', fainted: false });
  assert.deepEqual(parseHP('75/100'), { hp: 75, maxhp: 100, status: null, fainted: false });
  assert.deepEqual(parseHP('0 fnt'), { hp: 0, maxhp: 100, status: 'fnt', fainted: true });
  // The champions mod's HP-bar colour tag at 50% / 20% ("50/100g", "20/100r") is not part of the number.
  assert.deepEqual(parseHP('50/100g'), { hp: 50, maxhp: 100, status: null, fainted: false });
  assert.deepEqual(parseHP('20/100r par'), { hp: 20, maxhp: 100, status: 'par', fainted: false });
});

test('a doubles turn reduces into UI state', () => {
  const st = newState({ id: 'x', format: 'gen9championsvgc2026regmb', bot: 'greedy', p1Name: 'You', p2Name: 'Bot' });
  const lines = [
    '|player|p1|You|1|',
    '|player|p2|Bot|2|',
    '|clearpoke',
    '|poke|p1|Golisopod, L50, M|',
    '|poke|p2|Kingambit, L50, M|',
    '|poke|p2|Incineroar, L50, F|',
    '|teampreview|4',
    '|start',
    '|switch|p1a: Golisopod|Golisopod, L50, M|182/182',
    '|switch|p1b: Farigiraf|Farigiraf, L50, F|227/227',
    '|switch|p2a: Kingambit|Kingambit, L50, M|100/100',
    '|switch|p2b: Incineroar|Incineroar, L50, F|100/100',
    '|turn|1',
    '|-mega|p1a: Golisopod|Golisopod|Golisopodite',
    '|detailschange|p1a: Golisopod|Golisopod-Mega, L50, M',
    '|move|p2a: Kingambit|Kowtow Cleave|p1a: Golisopod',
    '|-damage|p1a: Golisopod|120/182',
    '|-enditem|p2a: Kingambit|Chople Berry|[eat]',
    '|-ability|p2a: Kingambit|Defiant|boost',
    '|-boost|p2a: Kingambit|atk|2',
    '|-unboost|p2a: Kingambit|atk|1',
    '|-status|p1a: Golisopod|brn',
    '|-weather|SunnyDay',
    '|-fieldstart|move: Grassy Terrain',
    '|-fieldstart|move: Trick Room',
    '|-sidestart|p1: You|move: Tailwind',
    '|-damage|p2b: Incineroar|0 fnt',
    '|faint|p2b: Incineroar',
    '|turn|2',
  ];
  for (const l of lines) assert.equal(applyLine(st, l).ended, false);

  assert.equal(st.started, true);
  assert.equal(st.turn, 2);
  // The turn each room and Tailwind went up (the bot works out how long they have left).
  assert.equal(st.field.since.trickroom, 1);
  assert.equal(st.sides.p1.since.tailwind, 1);
  assert.deepEqual(st.teamPreview, { pick: 4 });
  assert.deepEqual(st.sides.p2.preview.map((p) => p.species), ['Kingambit', 'Incineroar']);

  const goli = st.sides.p1.active[0];
  assert.equal(goli.species, 'Golisopod-Mega');
  assert.equal(goli.mega, true);
  assert.equal(goli.item, 'Golisopodite');
  assert.deepEqual([goli.hp, goli.maxhp, goli.status], [120, 182, 'brn']);

  const king = st.sides.p2.active[0];
  assert.deepEqual([king.hp, king.maxhp], [100, 100]);
  assert.equal(king.item, '');                       // berry eaten
  assert.equal(king.ability, 'Defiant');
  assert.deepEqual(king.boosts, { atk: 1 });          // +2 then -1

  assert.equal(st.sides.p2.active[1].fainted, true);
  // Fainting keeps the known max HP so the UI can still show "0/227".
  applyLine(st, '|-damage|p1b: Farigiraf|0 fnt');
  assert.deepEqual([st.sides.p1.active[1].hp, st.sides.p1.active[1].maxhp, st.sides.p1.active[1].fainted], [0, 227, true]);
  assert.equal(st.field.weather, 'SunnyDay');
  assert.equal(st.field.terrain, 'Grassy Terrain');
  assert.deepEqual(st.field.pseudo, ['Trick Room']);
  assert.deepEqual(st.sides.p1.conditions, ['Tailwind']);

  // Revealed foe info survives a switch-out / switch-in.
  applyLine(st, '|switch|p2a: Sneasler|Sneasler, L50, M|100/100');
  applyLine(st, '|switch|p2a: Kingambit|Kingambit, L50, M|100/100');
  assert.equal(st.sides.p2.active[0].ability, 'Defiant');
  assert.equal(st.sides.p2.active[0].item, '');

  applyLine(st, '|-fieldend|move: Trick Room');
  applyLine(st, '|-weather|none');
  applyLine(st, '|-sideend|p1: You|move: Tailwind');
  assert.deepEqual(st.field.pseudo, []);
  assert.equal(st.field.weather, null);
  assert.deepEqual(st.sides.p1.conditions, []);

  assert.deepEqual(applyLine(st, '|win|You'), { ended: true });
  assert.equal(st.winner, 'You');
  assert.equal(st.request, null);
});

test('own side mirrors the request payload exactly', () => {
  const st = newState({ id: 'y', format: 'f', bot: 'random', p1Name: 'You', p2Name: 'Bot' });
  syncOwnSide(st, {
    name: 'You',
    pokemon: [
      { ident: 'p1: Golisopod', details: 'Golisopod, L50, M', condition: '120/182 brn', active: true,
        item: 'golisopodite', baseAbility: 'emergencyexit', moves: ['firstimpression', 'ironhead'] },
      { ident: 'p1: Rillaboom', details: 'Rillaboom, L50, M', condition: '0 fnt', active: false, item: '', ability: 'grassysurge', moves: [] },
    ],
  });
  const [g, r] = st.sides.p1.pokemon;
  assert.equal(g.species, 'Golisopod');
  assert.deepEqual([g.hp, g.maxhp, g.status, g.active, g.item, g.ability], [120, 182, 'brn', true, 'golisopodite', 'emergencyexit']);
  assert.equal(r.fainted, true);
  assert.equal(r.ability, 'grassysurge');
});

test('protect streaks, move attempts and revealed moves are tracked', () => {
  const st = newState({ id: 'x', format: 'f', bot: 'smart', p1Name: 'You', p2Name: 'Bot' });
  const run = (...lines) => lines.forEach((l) => applyLine(st, l));
  run('|switch|p1a: Garchomp|Garchomp, L50, M|182/182', '|switch|p2a: Kingambit|Kingambit, L50, M|100/100', '|turn|1');
  const chomp = () => st.sides.p1.active[0];
  const gambit = () => st.sides.p2.active[0];
  assert.equal(chomp().moveActions, 0);
  run('|move|p1a: Garchomp|Protect|p1a: Garchomp', '|-singleturn|p1a: Garchomp|Protect',
      '|move|p2a: Kingambit|Kowtow Cleave|p1a: Garchomp', '|-activate|p1a: Garchomp|move: Protect', '|turn|2');
  assert.equal(chomp().protectStreak, 1, 'one successful Protect');
  assert.equal(chomp().moveActions, 1);
  assert.equal(chomp().lastMove, 'Protect');
  assert.deepEqual(st.sides.p2.known.Kingambit.moves, ['Kowtow Cleave'], 'revealed moves are remembered');
  run('|move|p1a: Garchomp|Protect|p1a: Garchomp', '|-singleturn|p1a: Garchomp|Protect', '|turn|3');
  assert.equal(chomp().protectStreak, 2, 'second in a row (1/3 odds next)');
  run('|move|p1a: Garchomp|Protect|p1a: Garchomp', '|-fail|p1a: Garchomp', '|turn|4');
  assert.equal(chomp().protectStreak, 0, 'a failed Protect resets the counter');
  run('|move|p1a: Garchomp|Protect|p1a: Garchomp', '|-singleturn|p1a: Garchomp|Protect', '|turn|5');
  assert.equal(chomp().protectStreak, 1);
  run('|move|p1a: Garchomp|Earthquake|', '|turn|6');
  assert.equal(chomp().protectStreak, 0, 'a turn without protecting clears the streak');
  assert.equal(chomp().moveActions, 5);
  run('|switch|p1a: Kingambit|Kingambit, L50, M|207/207');
  assert.equal(chomp().moveActions, 0, 'switching in starts fresh (Fake Out works again)');
  assert.equal(gambit().moveActions, 1);
});

test('a consumed or removed item is flagged (Unburden) until the holder switches out', () => {
  const st = newState({ id: 'x', format: 'f', bot: 'smart', p1Name: 'You', p2Name: 'Bot' });
  const run = (...lines) => lines.forEach((l) => applyLine(st, l));
  const snea = () => st.sides.p2.active[1];
  run('|switch|p1a: Indeedee|Indeedee-F, L50, F|145/145', '|switch|p1b: Aegislash|Aegislash, L50, M|167/167',
      '|switch|p2a: Incineroar|Incineroar, L50, M|100/100', '|switch|p2b: Sneasler|Sneasler, L50, M|100/100');
  assert.deepEqual([snea().item, snea().itemLost], [undefined, false], 'an unrevealed item is not a lost one');
  // Psychic Surge pops the Seed as the leads come in (the engine's lines).
  run('|-fieldstart|move: Psychic Terrain|[from] ability: Psychic Surge|[of] p1a: Indeedee',
      '|-enditem|p2b: Sneasler|Psychic Seed', '|-boost|p2b: Sneasler|spd|1|[from] item: Psychic Seed', '|turn|1');
  assert.deepEqual([snea().item, snea().itemLost], ['', true]);
  assert.equal(st.sides.p2.known.Sneasler.item, '', 'remembered as gone');
  // Gaining an item (Trick) ends the boost; losing that one (Knock Off) brings it back.
  run('|-activate|p1a: Indeedee|move: Trick|[of] p2b: Sneasler', '|-item|p2b: Sneasler|Choice Scarf|[from] move: Trick',
      '|-enditem|p1a: Indeedee|Choice Scarf|[silent]|[from] move: Trick');
  assert.deepEqual([snea().item, snea().itemLost], ['Choice Scarf', false]);
  assert.deepEqual([st.sides.p1.active[0].item, st.sides.p1.active[0].itemLost], ['', true], 'Tricked away for nothing');
  run('|-enditem|p2b: Sneasler|Choice Scarf|[from] move: Knock Off|[of] p2a: Incineroar');
  assert.deepEqual([snea().item, snea().itemLost], ['', true]);
  // A forme change keeps the Pokémon's record (and its flag).
  run('|-enditem|p1b: Aegislash|Sitrus Berry|[eat]', '|-formechange|p1b: Aegislash|Aegislash-Blade|[from] ability: Stance Change');
  assert.deepEqual([st.sides.p1.active[1].species, st.sides.p1.active[1].itemLost], ['Aegislash-Blade', true]);
  // Switching out ends Unburden; the item stays gone.
  run('|switch|p2b: Garchomp|Garchomp, L50, M|100/100', '|switch|p2b: Sneasler|Sneasler, L50, M|100/100');
  assert.deepEqual([snea().item, snea().itemLost], ['', false]);
});

test('Magician, Bestow and Symbiosis item moves are tracked without -enditem / -item lines', () => {
  const st = newState({ id: 'x', format: 'f', bot: 'smart', p1Name: 'You', p2Name: 'Bot' });
  const run = (...lines) => lines.forEach((l) => applyLine(st, l));
  run('|switch|p1a: Florges|Florges, L50, F|153/153', '|switch|p1b: Sneasler|Sneasler, L50, M|155/155',
      '|switch|p2a: Klefki|Klefki, L50, M|100/100', '|switch|p2b: Indeedee|Indeedee-F, L50, F|100/100');
  const [florges, snea] = st.sides.p1.active;
  const klefki = st.sides.p2.active[0];
  // Symbiosis passes Florges' Sitrus Berry to the Sneasler whose Seed just popped: it holds an item, no boost.
  run('|-fieldstart|move: Psychic Terrain|[from] ability: Psychic Surge|[of] p2b: Indeedee',
      '|-enditem|p1b: Sneasler|Psychic Seed', '|-boost|p1b: Sneasler|spd|1|[from] item: Psychic Seed',
      '|-activate|p1a: Florges|ability: Symbiosis|Sitrus Berry|[of] p1b: Sneasler');
  assert.deepEqual([snea.item, snea.itemLost], ['Sitrus Berry', false]);
  assert.deepEqual([florges.item, florges.itemLost], ['', true]);
  // Magician: the engine only reports the thief's -item; the victim has lost its item.
  run('|move|p2a: Klefki|Flash Cannon|p1b: Sneasler', '|-damage|p1b: Sneasler|120/155',
      '|-item|p2a: Klefki|Sitrus Berry|[from] ability: Magician|[of] p1b: Sneasler');
  assert.deepEqual([snea.item, snea.itemLost], ['', true]);
  assert.deepEqual([klefki.item, klefki.itemLost], ['Sitrus Berry', false]);
  // Bestow: the giver is the [of] Pokémon.
  run('|-item|p1b: Sneasler|Sitrus Berry|[from] move: Bestow|[of] p2a: Klefki');
  assert.deepEqual([snea.item, snea.itemLost, klefki.item, klefki.itemLost], ['Sitrus Berry', false, '', true]);
  // Frisk only reveals: the [of] Pokémon (the Frisk user) keeps its item.
  run('|switch|p2b: Grimmsnarl|Grimmsnarl, L50, M|100/100',
      '|-item|p1b: Sneasler|Sitrus Berry|[from] ability: Frisk|[of] p2b: Grimmsnarl');
  assert.deepEqual([st.sides.p2.active[1].item, st.sides.p2.active[1].itemLost], [undefined, false]);
});

test('syncOwnSide follows the request side id', () => {
  const st = newState({ id: 'x', format: 'f', bot: 'smart', p1Name: 'You', p2Name: 'Bot' });
  syncOwnSide(st, { id: 'p2', name: 'Bot', pokemon: [{ ident: 'p2: Kingambit', details: 'Kingambit, L50, M', condition: '207/207', active: true, moves: ['kowtowcleave'], item: 'blackglasses', ability: 'defiant', stats: { atk: 205, def: 140, spa: 80, spd: 105, spe: 70 } }] });
  assert.equal(st.sides.p2.pokemon.length, 1);
  assert.equal(st.sides.p2.pokemon[0].stats.atk, 205);
  assert.equal(st.sides.p1.pokemon.length, 0);
});

test('seen remembers every Pokemon a side has shown, with its last HP (party bar)', () => {
  const s = newState({ id: 't', format: 'f', bot: 'smart', p1Name: 'A', p2Name: 'B' });
  for (const line of [
    '|switch|p2a: Heatran|Heatran, L50, M|100/100',
    '|switch|p2b: Rillaboom|Rillaboom, L50, M|100/100',
    '|-damage|p2a: Heatran|42/100',
    '|-damage|p2b: Rillaboom|0 fnt',
    '|faint|p2b: Rillaboom',
    '|switch|p2b: Regidrago|Regidrago, L50|100/100',
    '|detailschange|p2a: Heatran|Heatran-Mega, L50, M',
  ]) applyLine(s, line);
  const seen = s.sides.p2.seen;
  assert.deepEqual(Object.keys(seen).sort(), ['Heatran', 'Regidrago', 'Rillaboom']);
  assert.equal(seen.Heatran.hp, 42);
  assert.equal(seen.Heatran.species, 'Heatran-Mega');
  assert.equal(seen.Rillaboom.fainted, true);
  assert.equal(seen.Regidrago.hp, 100);
});
