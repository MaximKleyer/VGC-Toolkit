// Lookahead search for the practice bot ("search" mode).
//
// bot.mjs scores a turn with estimates. This plays the turn out on the real
// engine instead: it takes the evaluator's best few plans for the bot and for
// its opponent, copies the battle for every pairing, runs the turn, and scores
// the position that results. The bot then picks the plan that holds up best
// across the opponent's likely replies.
//
// Fairness: the copy is the true battle, so the search sees the opponent's
// actual spreads (the evaluator only sees the open team sheet). It never sees
// the opponent's choice for the turn (pending choices are cleared on the copy)
// and every copy gets a fresh random seed, so it cannot foresee damage rolls,
// crits, misses or secondary effects.
import { createRequire } from 'node:module';
import { decide, evaluateTurn, pairText } from './bot.mjs';

const require = createRequire(import.meta.url);
const ps = require('pokemon-showdown');

export const SEARCH_DEFAULTS = {
  mine: 6,        // the bot's plans tried
  theirs: 4,      // opposing replies tried
  samples: 2,     // engine runs per pairing (different seeds)
  worst: 0.35,    // weight on the worst-case reply vs the expected one
  prior: 0.12,    // how much the evaluator's own score still counts
  flat: false,    // true: treat every tried reply as equally likely (don't trust the prediction)
  repeat: 0.1,    // what a second Protect in a row must gain over the next plan to be picked
  delay: 0.5,     // share of a repeat Protect's gain that counts when there is nothing to wait out
};

const other = (side) => (side === 'p1' ? 'p2' : 'p1');
let seedCounter = 1;
const freshSeed = () => {
  seedCounter = (seedCounter * 1103515245 + 12345) >>> 0;
  return [seedCounter & 0xffff, (seedCounter >>> 16) & 0xffff, (seedCounter * 7 + 3) & 0xffff, (seedCounter * 13 + 5) & 0xffff];
};

/** An independent copy of the battle with no pending choices and new randomness. */
function cloneBattle(text) {
  // Parsed fresh each time: fromJSON keeps references into its input (the log array).
  const b = ps.Battle.fromJSON(JSON.parse(text));
  b.send = () => {};
  b.sentLogPos = b.log.length;         // the engine's runaway-log guard counts from here
  b.prng = new ps.PRNG(freshSeed());
  for (const s of b.sides) s.clearChoice();
  return b;
}

const STATUS_COST = { slp: 0.22, frz: 0.22, par: 0.1, brn: 0.07, psn: 0.04, tox: 0.07 };

/** How good the position is for one side: living Pokémon, their HP, and what is set up. */
function sideScore(side) {
  let total = 0;
  for (const p of side.pokemon) {
    if (p.fainted || !p.hp) continue;
    let v = 0.35 + 0.65 * (p.hp / p.maxhp);
    if (p.status) {
      let cost = STATUS_COST[p.status] || 0;
      if (p.status === 'brn' && p.storedStats.atk > p.storedStats.spa) cost += 0.08;
      v -= cost;
    }
    if (p.isActive) {
      const b = p.boosts;
      const attack = p.storedStats.atk >= p.storedStats.spa ? b.atk : b.spa;
      v += Math.max(-0.2, Math.min(0.25, 0.05 * attack + 0.04 * b.spe + 0.02 * (b.def + b.spd)));
    }
    total += Math.max(0.05, v);
  }
  const sc = side.sideConditions;
  if (sc.tailwind) total += 0.05 * Math.min(3, sc.tailwind.duration || 1);
  for (const screen of ['reflect', 'lightscreen', 'auroraveil']) if (sc[screen]) total += 0.05;
  return total;
}

function evaluate(battle, side) {
  if (battle.ended) {
    if (!battle.winner) return 0;
    return battle.winner === battle.getSide(side).name ? 8 : -8;
  }
  return sideScore(battle.getSide(side)) - sideScore(battle.getSide(other(side)));
}

/**
 * Play one turn on a copy. Forced replacements use the engine's default pick.
 * `fixed` decides repeat Protects instead of rolling them: [{slot, works}].
 */
function playTurn(json, side, mine, theirs, fixed = []) {
  const b = cloneBattle(json);
  const foe = other(side);
  for (const { slot, works } of fixed) {
    const stall = b.getSide(side).active[slot]?.volatiles.stall;
    if (stall) stall.counter = works ? 1 : 1e9;      // the engine rolls 1 in `counter`
  }
  try {
    if (!b.choose(side, mine)) return null;                       // the plan is not legal here
    if (!b.getSide(foe).isChoiceDone() && !b.choose(foe, theirs)) b.choose(foe, 'default');
    for (let guard = 0; guard < 4 && !b.ended && b.requestState === 'switch'; guard++) {
      for (const s of b.sides) if (!s.isChoiceDone()) b.choose(s.id, 'default');
    }
  } catch {
    return null;
  }
  return evaluate(b, side);
}

/**
 * A second Protect in a row is one roll that swings the whole turn, and a couple of samples
 * of it say little: a lucky pair makes the plan look best. So both outcomes are played and
 * weighted by the real odds. Returns [{p, fixed}] covering the plan's repeat Protects.
 */
function protectOutcomes(battle, side, req, planText) {
  let outcomes = [{ p: 1, fixed: [] }];
  planText.split(',').forEach((part, slot) => {
    const m = /^\s*move (\d+)/.exec(part);
    const move = m && req.active?.[slot]?.moves?.[Number(m[1]) - 1];
    const stall = battle.getSide(side).active[slot]?.volatiles.stall;
    if (!move || !stall || !battle.dex.moves.get(move.id).stallingMove) return;
    const p = 1 / (stall.counter || 1);
    outcomes = outcomes.flatMap((o) => [
      { p: o.p * p, fixed: [...o.fixed, { slot, works: true }] },
      { p: o.p * (1 - p), fixed: [...o.fixed, { slot, works: false }] },
    ]);
  });
  return outcomes;
}

function topPlans(req, view, dex, n) {
  const { pairs, nActive } = evaluateTurn(req, view, dex);
  const seen = new Set();
  const out = [];
  for (const p of pairs) {
    const text = pairText(p.pair, nActive);
    if (seen.has(text)) continue;
    seen.add(text);
    out.push({ text, score: p.score });
    if (out.length === n) break;
  }
  return out;
}

/**
 * The searched choice for a move request, with the numbers behind it, or null
 * when there is nothing to search (no plans, or the battle object is missing).
 */
export function searchTurn({ battle, side, req, view, foeView, dex, opts = {} }) {
  const o = { ...SEARCH_DEFAULTS, ...opts };
  if (!battle || !req?.active) return null;
  const mine = topPlans(req, view, dex, o.mine);
  if (!mine.length) return null;
  if (mine.length === 1) return { choice: mine[0].text, plans: mine, searched: 0 };

  const foeSide = other(side);
  const foeReq = battle.getSide(foeSide).activeRequest;
  let theirs = [];
  if (foeReq?.active && !foeReq.wait) {
    try { theirs = topPlans(foeReq, foeView || view, dex, o.theirs); } catch { theirs = []; }
  }
  if (!theirs.length) theirs = [{ text: 'default', score: 0 }];
  // Likelier replies count for more: weights fall off with the evaluator's score gap.
  const best = theirs[0].score;
  const weights = theirs.map((t) => (o.flat ? 1 : Math.exp((t.score - best) / 0.6)));
  const wSum = weights.reduce((a, c) => a + c, 0);

  const json = JSON.stringify(battle.toJSON());
  // Something worth stalling for: the foe's Tailwind or a Trick Room in its last two turns.
  const ending = (c) => !!c && c.duration <= 2;
  const waiting = ending(battle.getSide(foeSide).sideConditions.tailwind) || ending(battle.field.pseudoWeather.trickroom);
  let searched = 0;
  const topScore = mine[0].score;
  for (const plan of mine) {
    let expected = 0, worst = Infinity, usable = 0;
    const outcomes = protectOutcomes(battle, side, req, plan.text);
    theirs.forEach((reply, j) => {
      let mean = 0, weight = 0, failed = null;
      // Last outcome first: it is the one where every repeat Protect fails, the baseline.
      for (const out of [...outcomes].reverse()) {
        let sum = 0, n = 0;
        for (let s = 0; s < o.samples; s++) {
          const v = playTurn(json, side, plan.text, reply.text, out.fixed);
          if (v == null) continue;
          sum += v; n += 1; searched += 1;
        }
        if (!n) continue;
        let v = sum / n;
        // A Protect that works with nothing to wait out mostly moves the same hit to next turn.
        if (outcomes.length > 1) { if (failed == null) failed = v; else if (!waiting) v = failed + o.delay * (v - failed); }
        mean += out.p * v; weight += out.p;
      }
      if (!weight) return;
      mean /= weight;
      expected += (weights[j] / wSum) * mean;
      worst = Math.min(worst, mean);
      usable += weights[j] / wSum;
    });
    if (!usable) { plan.value = -Infinity; continue; }
    expected /= usable;
    plan.expected = expected;
    plan.worst = worst;
    plan.value = (1 - o.worst) * expected + o.worst * worst + o.prior * (plan.score - topScore)
      - o.repeat * Math.log2(outcomes.length);
  }
  const ranked = [...mine].sort((a, b) => b.value - a.value);
  if (ranked[0].value === -Infinity) return { choice: mine[0].text, plans: mine, searched };
  return { choice: ranked[0].text, plans: ranked, replies: theirs.map((t) => t.text), searched };
}

/** decide() with lookahead on move turns; team preview and forced switches stay with the evaluator. */
export function decideWithSearch(req, view, dex, ctx = {}) {
  if (req && !req.wait && !req.teamPreview && !req.forceSwitch && req.active && ctx.battle) {
    try {
      const r = searchTurn({ battle: ctx.battle, side: req.side.id || ctx.side || 'p2', req, view,
                             foeView: ctx.foeView, dex, opts: ctx.opts });
      if (r?.choice) return r.choice;
    } catch (e) {
      if (process.env.LAB_DEBUG) console.warn(`[search] ${e.stack || e.message}`);
    }
  }
  return decide(req, view, dex);
}
