// The "search" bot (search.mjs): engine lookahead on top of the evaluator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ps from 'pokemon-showdown';
import { Battle, patchChampionsData, normalizeTeam, resolveFormat, BOT_MODES } from './server.mjs';
import { playGame } from './lab.mjs';
import { searchTurn, decideWithSearch } from './search.mjs';
import { SALAMENCE, KINGAMBIT, INCINEROAR, GARCHOMP, PRIMARINA, SINISTCHA, WHIMSICOTT, ROTOM } from './scenario.mjs';

patchChampionsData();
const FMT = 'gen9championsvgc2026regmc';
const FORMAT = resolveFormat(FMT);
const dex = ps.Dex.forFormat(FORMAT);
const team = (sets) => { const t = sets.map((s) => ({ ...s, level: 50 })); assert.deepEqual(normalizeTeam(t, FORMAT), []); return t; };
const A = () => team([SALAMENCE, KINGAMBIT, INCINEROAR, GARCHOMP]);
const B = () => team([PRIMARINA, SINISTCHA, WHIMSICOTT, ROTOM]);

test('search is a bot mode and plays a whole game without illegal choices', async () => {
  assert.ok(BOT_MODES.includes('search'));
  const res = await playGame({ formatid: FORMAT, dex, p1: { name: 'A', team: A() }, p2: { name: 'B', team: B() },
    p1Choice: 'team 1234', p2Choice: 'team 1234', seed: [9, 8, 7, 6], bots: { p1: 'search', p2: 'search' }, timeoutMs: 120000 });
  assert.deepEqual(res.errors, []);
  assert.ok(res.winner === 'p1' || res.winner === 'p2');
});

test('searching does not touch the real battle, and ranks plans by simulated outcome', async () => {
  const battle = new Battle({ format: FMT, p1: { name: 'A', team: A() }, p2: { name: 'B', team: B() }, bot: 'default', seed: [1, 2, 3, 4] });
  try {
    await battle.nextEvent(5000);
    if (battle.state.request?.teamPreview) await battle.choose('team 1234');
    await new Promise((r) => setTimeout(r, 30));
    const real = battle.stream.battle;
    const before = { log: real.log.length, turn: real.turn, hp: real.sides.map((s) => s.pokemon.map((p) => p.hp)) };
    const req = real.p2.activeRequest;
    const r = searchTurn({ battle: real, side: 'p2', req, view: battle.botView, foeView: battle.state, dex: battle.dex });
    assert.ok(r.searched >= 8, `ran ${r.searched} simulations`);
    assert.match(r.choice, /^(move|switch|pass)/);
    assert.ok(r.plans[0].value >= r.plans[r.plans.length - 1].value);
    assert.ok(r.plans.every((p) => p.value === -Infinity || (p.worst <= p.expected + 1e-9)));
    assert.deepEqual({ log: real.log.length, turn: real.turn, hp: real.sides.map((s) => s.pokemon.map((p) => p.hp)) }, before);
    // The searched choice is legal on the real battle.
    assert.equal(decideWithSearch(req, battle.botView, battle.dex, { battle: real, side: 'p2', foeView: battle.state }).split(',').length, 2);
    // Without a battle object it falls back to the evaluator.
    assert.match(decideWithSearch(req, battle.botView, battle.dex, {}), /^(move|switch)/);
  } finally {
    battle.destroy?.();
  }
});

test('the Battle tab can run a game against the search bot', async () => {
  const battle = new Battle({ format: FMT, p1: { name: 'A', team: A() }, p2: { name: 'B', team: B() }, bot: 'search', seed: [4, 3, 2, 1] });
  try {
    await battle.nextEvent(5000);
    if (battle.state.request?.teamPreview) await battle.choose('team 1234');
    for (let t = 0; t < 3 && !battle.state.ended; t++) {
      const snap = await battle.choose('default');
      assert.ok(!snap.error, snap.error);
    }
    assert.ok(battle.state.turn >= 2 || battle.state.ended);
    assert.equal(battle.state.bot, 'search');
  } finally {
    battle.destroy?.();
  }
});
