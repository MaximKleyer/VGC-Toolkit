import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReplay, replayPaths, views, guessName, summary, usageStats, matchupStats, moveStats,
         matchSets, applyFilter, NO_FILTER, teamKey, scoutedTeam, pasteOf } from './replays.js';

const log = (winner = 'Ash', extra = []) => [
  '|uhtml|bestof|<h2><strong>Game 2</strong> of <a href="/game-bestof3-gen9championsvgc2026regmd-77">a best-of-3</a></h2>',
  '|t:|1000',
  '|player|p1|Ash|1|1400',
  '|player|p2|Gary Oak|2|1500',
  '|tier|[Gen 9 Champions] VGC 2026 Reg M-D',
  '|poke|p1|Froslass, L50, F|', '|poke|p1|Heatran, L50|', '|poke|p1|Urshifu-*, L50|',
  '|poke|p1|Rillaboom, L50|', '|poke|p1|Zoroark, L50|', '|poke|p1|Regidrago, L50|',
  '|poke|p2|Kingambit, L50, M, shiny|', '|poke|p2|Basculegion, L50|', '|poke|p2|Staraptor, L50|',
  '|poke|p2|Primarina, L50|', '|poke|p2|Garchomp, L50|', '|poke|p2|Sneasler, L50|',
  '|showteam|p2|Kingambit||Black Glasses|Defiant|Sucker Punch,Kowtow Cleave|||M|||50|]Basculegion||Choice Scarf|Adaptability|Last Respects||||||50|',
  '|start',
  '|switch|p1a: Snow|Froslass, L50, F|100/100',
  '|switch|p1b: Bear|Urshifu-Rapid-Strike, L50|100/100',
  '|switch|p2a: Kingambit|Kingambit, L50, M, shiny|100/100',
  '|switch|p2b: Basculegion|Basculegion, L50|100/100',
  '|turn|1',
  '|detailschange|p1a: Snow|Froslass-Mega, L50, F',
  '|-mega|p1a: Snow|Froslass|Froslassite',
  '|move|p1a: Snow|Aurora Veil|p1a: Snow',
  '|move|p1b: Bear|Surging Strikes|p2a: Kingambit',
  '|move|p2a: Kingambit|Sucker Punch|p1a: Snow',
  '|turn|2',
  '|switch|p1b: Regidrago|Regidrago, L50|100/100',
  '|move|p1a: Snow|Blizzard|p2a: Kingambit|[spread] p2a,p2b',
  '|move|p1a: Snow|Blizzard|p2a: Kingambit|[from]ability: Dancer',
  '|replace|p1b: Zoroark|Zoroark, L50',
  '|switch|p2a: Primarina|Primarina, L50|100/100',
  '|turn|3',
  ...extra,
  `|win|${winner}`,
  "|raw|Ash's rating: 1400 &rarr; <strong>1415</strong><br />(+15 for winning)",
  "|raw|Gary Oak's rating: 1500 &rarr; <strong>1485</strong><br />(-15 for losing)",
  '|player|p1|',
].join('\n');
const replay = (id, opts = {}) => parseReplay({ id, format: 'x', uploadtime: opts.time || 2000, log: log(opts.winner, opts.extra) });

test('replayPaths finds links, private ones included, without repeats', () => {
  const text = 'https://replay.pokemonshowdown.com/gen9championsvgc2026regmd-123?p2 and\n'
    + 'replay.pokemonshowdown.com/gen9vgc2026regf-456-abc9pw, https://replay.pokemonshowdown.com/gen9championsvgc2026regmd-123';
  assert.deepEqual(replayPaths(text), ['gen9championsvgc2026regmd-123', 'gen9vgc2026regf-456-abc9pw']);
});

test('parseReplay reads teams, picks, leads, Mega, moves, ratings and the set', () => {
  const g = replay('g1');
  assert.equal(g.format, '[Gen 9 Champions] VGC 2026 Reg M-D');
  assert.equal(g.time, 1000);
  assert.equal(g.turns, 3);
  assert.equal(g.winner, 'p1');
  assert.deepEqual(g.set, { id: 'game-bestof3-gen9championsvgc2026regmd-77', game: 2 });
  const { p1, p2 } = g.sides;
  assert.equal(p1.name, 'Ash');
  assert.deepEqual(p1.team, ['Froslass', 'Heatran', 'Urshifu', 'Rillaboom', 'Zoroark', 'Regidrago']);
  assert.deepEqual(p1.leads, ['Froslass', 'Urshifu']);
  assert.deepEqual(p1.brought, ['Froslass', 'Urshifu', 'Zoroark']);       // Regidrago was an Illusion
  assert.equal(p1.mega, 'Froslass');
  assert.equal(p1.megaStone, 'Froslassite');
  assert.deepEqual(p1.moves.Froslass, { 'Aurora Veil': 1, Blizzard: 1 });   // the Dancer copy is not counted
  assert.deepEqual(p1.moves.Urshifu, { 'Surging Strikes': 1 });
  assert.equal(p1.eloStart, 1400); assert.equal(p1.eloEnd, 1415);
  assert.equal(p2.name, 'Gary Oak');
  assert.deepEqual(p2.brought, ['Kingambit', 'Basculegion', 'Primarina']);
  assert.equal(p2.ots, true);
  assert.equal(p2.sheet[0].item, 'Black Glasses');
  assert.deepEqual(p2.sheet[0].moves, ['Sucker Punch', 'Kowtow Cleave']);
  assert.equal(p2.eloStart, 1500);
});

test('views orient games to your names; guessName picks the repeated player', () => {
  const games = [replay('g1'), replay('g2', { winner: 'Gary Oak', time: 3000 })];
  assert.equal(guessName(games), 'Ash');
  const vs = views(games, 'ash, someone else');
  assert.deepEqual(vs.map((v) => v.result), ['W', 'W'].slice(0, 1).concat('L'));
  assert.equal(vs[0].opp.name, 'Gary Oak');
  assert.equal(views(games, 'nobody').length, 0);
  const asGary = views(games, 'garyoak');
  assert.deepEqual(asGary.map((v) => v.result), ['L', 'W']);
});

test('statistics', () => {
  const vs = views([replay('g1'), replay('g2', { winner: 'Gary Oak' })], 'Ash');
  const s = summary(vs);
  assert.deepEqual([s.all.games, s.all.wins, s.all.winPct], [2, 1, 50]);
  assert.equal(s.ots.games, 2); assert.equal(s.cts.winPct, null);

  const u = usageStats(vs);
  const fros = u.mons.find((m) => m.name === 'Froslass');
  assert.deepEqual([fros.onTeam, fros.brought.games, fros.led.games, fros.bringPct], [2, 2, 2, 100]);
  assert.equal(u.mons.find((m) => m.name === 'Heatran').brought.games, 0);
  assert.deepEqual(u.megas, [{ name: 'Froslass', games: 2, wins: 1, winPct: 50 }]);
  assert.equal(u.leads[0].pair, 'Froslass + Urshifu');

  const m = matchupStats(vs);
  const prim = m.find((x) => x.name === 'Primarina');
  assert.deepEqual([prim.faced.games, prim.brought.games, prim.led.games, prim.attendance], [2, 2, 0, 100]);
  assert.equal(m.find((x) => x.name === 'Garchomp').attendance, 0);

  const mv = moveStats(vs);
  assert.deepEqual(mv.find((x) => x.name === 'Froslass').moves[0], { move: 'Aurora Veil', uses: 2, games: 2 });
});

test('sets and filters', () => {
  const vs = views([replay('g1'), replay('g2', { winner: 'Gary Oak' })], 'Ash');
  const sets = matchSets(vs);
  assert.equal(sets.length, 1);
  assert.deepEqual([sets[0].wins, sets[0].losses, sets[0].result], [1, 1, 'T']);
  assert.equal(applyFilter(vs, NO_FILTER).length, 2);
  assert.equal(applyFilter(vs, { ...NO_FILTER, result: 'W' }).length, 1);
  assert.equal(applyFilter(vs, { ...NO_FILTER, opp: 'Sneasler', myLead: 'Urshifu', oppBack: 'Primarina' }).length, 2);
  assert.equal(applyFilter(vs, { ...NO_FILTER, myBack: 'Froslass' }).length, 0);
  assert.equal(applyFilter(vs, { ...NO_FILTER, minElo: '1600' }).length, 0);
  assert.equal(applyFilter(vs, { ...NO_FILTER, team: teamKey(vs[0].my), sheets: 'ots', myMega: 'Froslass' }).length, 2);
});

test('scoutedTeam pools the sheet, seen moves and the Mega Stone across games', () => {
  const games = [replay('g1'), replay('g2', { extra: ['|move|p2a: Primarina|Moonblast|p1a: Snow', '|move|p2a: Primarina|Moonblast|p1a: Snow', '|move|p2a: Primarina|Haze|p1a: Snow'] })];
  const asAsh = views(games, 'Ash');
  const team = scoutedTeam(asAsh, asAsh[0]);
  assert.deepEqual(team[0], { species: 'Kingambit', item: 'Black Glasses', ability: 'Defiant', moves: ['Sucker Punch', 'Kowtow Cleave'] });
  assert.deepEqual(team.find((m) => m.species === 'Primarina').moves, ['Moonblast', 'Haze']);
  assert.deepEqual(team.find((m) => m.species === 'Garchomp'), { species: 'Garchomp', item: '', ability: '', moves: [] });
  assert.equal(pasteOf(team[0]), 'Kingambit @ Black Glasses\nAbility: Defiant\n- Sucker Punch\n- Kowtow Cleave');
  const asGary = views(games, 'Gary Oak');
  const fros = scoutedTeam(asGary, asGary[0]).find((m) => m.species === 'Froslass');
  assert.equal(fros.item, 'Froslassite');
  assert.deepEqual(fros.moves, ['Aurora Veil', 'Blizzard']);
});
