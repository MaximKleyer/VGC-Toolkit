// Showdown replay scouting: turn a replay's battle log into a small summary
// (teams, picks, leads, Megas, moves used, ratings, winner) and work out the
// statistics the Replays tab shows. No React and no browser APIs here, so the
// whole file runs under `node --test`.

export const toID = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const LINK = /replay\.pokemonshowdown\.com\/([a-z0-9]+-[a-z0-9-]*[a-z0-9])/gi;

/** Every replay path found in a block of text ("gen9...-123" or "...-123-abcpw"), in order, no repeats. */
export function replayPaths(text) {
  const out = [];
  for (const m of String(text || '').matchAll(LINK)) {
    const path = m[1].toLowerCase();
    if (!out.includes(path)) out.push(path);
  }
  return out;
}
export const replayUrl = (path) => `https://replay.pokemonshowdown.com/${path}`;

const speciesOf = (details) => String(details || '').split(',')[0].trim();
const nickOf = (ident) => String(ident || '').replace(/^p[12][a-d]?:\s*/, '');
const slotOf = (ident) => (/^(p[12][a-d])/.exec(String(ident || '')) || [])[1] || null;

/** Does a species seen in battle belong to this team-preview entry? ("Urshifu" covers "Urshifu-Rapid-Strike".) */
function matches(teamName, species) {
  const a = toID(teamName), b = toID(species);
  return a === b || String(species).toLowerCase().startsWith(`${String(teamName).toLowerCase()}-`);
}

function newSide() {
  return { name: '', team: [], brought: [], leads: [], mega: null, megaStone: null, tera: null,
           moves: {}, eloStart: null, eloEnd: null, ots: false, sheet: null };
}

/** A packed team from an open team sheet -> [{species, item, ability, moves}]. */
function unpackSheet(packed) {
  return String(packed || '').split(']').filter(Boolean).map((mon) => {
    const f = mon.split('|');
    return { species: f[1] || f[0], item: f[2] || '', ability: f[3] || '',
             moves: (f[4] || '').split(',').filter(Boolean) };
  });
}

/**
 * The summary of one game from Showdown's replay JSON ({id, format, log, uploadtime, ...}).
 * `path` is the link path it was fetched from (it carries the password of a private replay).
 */
export function parseReplay(json, path = null) {
  const sides = { p1: newSide(), p2: newSide() };
  const nick = { p1: {}, p2: {} };         // nickname -> team entry
  const last = {};                          // slot -> the switch that filled it (for Illusion)
  const game = { id: json.id, path: path || json.id, format: json.format || '', time: json.uploadtime || null,
                 turns: 0, sides, winner: null, set: null, notes: '' };
  let started = false, sawTime = false;

  const resolve = (side, species) => {
    const s = sides[side];
    const hit = s.team.find((t) => toID(t) === toID(species)) || s.team.find((t) => matches(t, species));
    if (hit) return hit;
    s.team.push(species);                   // no team preview: the team is whoever shows up
    return species;
  };
  const enter = (ident, details) => {
    const side = String(ident).slice(0, 2), slot = slotOf(ident), s = sides[side];
    if (!s) return;
    const name = resolve(side, speciesOf(details));
    nick[side][nickOf(ident)] = name;
    const added = !s.brought.includes(name);
    if (added) s.brought.push(name);
    const led = !started && !s.leads.includes(name);
    if (led) s.leads.push(name);
    last[slot] = { name, added, led };
  };

  for (const line of String(json.log || '').split('\n')) {
    if (line[0] !== '|') continue;
    const p = line.split('|');
    const side = String(p[2] || '').slice(0, 2);
    switch (p[1]) {
      case 't:':
        if (!sawTime) { game.time = Number(p[2]) || game.time; sawTime = true; }
        break;
      case 'player':
        if (sides[p[2]] && p[3]) {
          sides[p[2]].name = p[3];
          if (p[5] && sides[p[2]].eloStart == null) sides[p[2]].eloStart = Number(p[5]) || null;
        }
        break;
      case 'tier': game.format = p[2] || game.format; break;
      case 'uhtml': {
        const m = /Game (\d+)<\/strong> of <a href="\/(game-bestof\d+-[a-z0-9-]+)"/.exec(line);
        if (p[2] === 'bestof' && m) game.set = { id: m[2], game: Number(m[1]) };
        break;
      }
      case 'poke':
        if (sides[p[2]]) sides[p[2]].team.push(speciesOf(p[3]).replace(/-\*$/, ''));
        break;
      case 'showteam':
        if (sides[p[2]]) { sides[p[2]].ots = true; sides[p[2]].sheet = unpackSheet(p.slice(3).join('|')); }
        break;
      case 'start': break;
      case 'turn': started = true; game.turns = Number(p[2]) || game.turns; break;
      case 'switch': case 'drag': enter(p[2], p[3]); break;
      case 'replace': {                     // Illusion broke: the Pokémon in this slot was someone else
        const slot = slotOf(p[2]), s = sides[side], was = last[slot];
        if (!s) break;
        if (was?.added) s.brought = s.brought.filter((n) => n !== was.name);
        const name = resolve(side, speciesOf(p[3]));
        nick[side][nickOf(p[2])] = name;
        if (!s.brought.includes(name)) s.brought.push(name);
        if (was?.led) s.leads = s.leads.map((n) => (n === was.name ? name : n));
        last[slot] = { name, added: true, led: !!was?.led };
        break;
      }
      case 'move': {
        const s = sides[side];
        if (!s || p.slice(5).some((x) => x.startsWith('[from]'))) break;   // called or forced moves
        const name = nick[side][nickOf(p[2])];
        if (!name || !p[3]) break;
        (s.moves[name] ||= {})[p[3]] = (s.moves[name][p[3]] || 0) + 1;
        break;
      }
      case '-mega':
        if (sides[side]) { sides[side].mega = nick[side][nickOf(p[2])] || p[3]; sides[side].megaStone = p[4] || null; }
        break;
      case 'detailschange':
        if (sides[side] && !sides[side].mega && /-Mega/.test(p[3] || '')) sides[side].mega = nick[side][nickOf(p[2])] || speciesOf(p[3]);
        break;
      case '-terastallize':
        if (sides[side]) sides[side].tera = { mon: nick[side][nickOf(p[2])] || nickOf(p[2]), type: p[3] };
        break;
      case 'win':
        game.winner = sides.p1.name === p[2] ? 'p1' : sides.p2.name === p[2] ? 'p2'
          : toID(sides.p1.name) === toID(p[2]) ? 'p1' : toID(sides.p2.name) === toID(p[2]) ? 'p2' : null;
        break;
      case 'raw': {
        const m = /^(.+)'s rating: (\d+) &rarr; <strong>(\d+)<\/strong>/.exec(p.slice(2).join('|'));
        if (!m) break;
        const s = toID(sides.p1.name) === toID(m[1]) ? sides.p1 : toID(sides.p2.name) === toID(m[1]) ? sides.p2 : null;
        if (s) { s.eloStart = Number(m[2]); s.eloEnd = Number(m[3]); }
        break;
      }
      default:
    }
  }
  if (!sides.p1.name && json.players) { sides.p1.name = json.players[0] || ''; sides.p2.name = json.players[1] || ''; }
  return game;
}

// ---------------------------------------------------------------- whose game is it

/** "name one, name two" -> a set of ids. */
export const nameIds = (names) => new Set(String(names || '').split(/[,\n]/).map(toID).filter(Boolean));

/** The name that appears in the most games: a guess at who "you" are when no name is set. */
export function guessName(games) {
  const count = {}, shown = {};
  for (const g of games) for (const s of ['p1', 'p2']) {
    const id = toID(g.sides[s].name);
    if (!id) continue;
    count[id] = (count[id] || 0) + 1; shown[id] = g.sides[s].name;
  }
  const best = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  return best && (games.length === 1 || count[best] > 1) ? shown[best] : '';
}

/** Games seen from your side: [{game, me, my, opp, result}] ('W' | 'L' | 'T'); games without you are left out. */
export function views(games, names) {
  const ids = names instanceof Set ? names : nameIds(names);
  const out = [];
  for (const game of games) {
    const me = ids.has(toID(game.sides.p1.name)) ? 'p1' : ids.has(toID(game.sides.p2.name)) ? 'p2' : null;
    if (!me) continue;
    const them = me === 'p1' ? 'p2' : 'p1';
    out.push({ game, me, my: game.sides[me], opp: game.sides[them],
               result: game.winner == null ? 'T' : game.winner === me ? 'W' : 'L' });
  }
  return out.sort((a, b) => (a.game.time || 0) - (b.game.time || 0));
}

export const teamKey = (side) => [...side.team].map(toID).sort().join(',');
export const backOf = (side) => side.brought.filter((n) => !side.leads.includes(n));

// ---------------------------------------------------------------- statistics

const pct = (w, n) => (n ? Math.round((1000 * w) / n) / 10 : null);
const tally = () => ({ games: 0, wins: 0 });
const add = (t, won) => { t.games += 1; if (won) t.wins += 1; };
const done = (t) => ({ ...t, winPct: pct(t.wins, t.games) });

/** Overall record, and the split by open or closed team sheets. */
export function summary(vs) {
  const all = tally(), ots = tally(), cts = tally();
  for (const v of vs) { const w = v.result === 'W'; add(all, w); add(v.opp.ots || v.my.ots ? ots : cts, w); }
  return { all: done(all), ots: done(ots), cts: done(cts) };
}

/** Your own Pokémon: how often each is brought and led, and how those games go; plus Megas and lead pairs. */
export function usageStats(vs) {
  const mons = {}, megas = {}, leads = {};
  const mon = (n) => (mons[n] ||= { name: n, onTeam: 0, brought: tally(), led: tally() });
  for (const v of vs) {
    const w = v.result === 'W';
    for (const n of v.my.team) mon(n).onTeam += 1;
    for (const n of v.my.brought) add(mon(n).brought, w);
    for (const n of v.my.leads) add(mon(n).led, w);
    add(megas[v.my.mega || ''] ||= tally(), w);
    if (v.my.leads.length === 2) add(leads[[...v.my.leads].sort().join(' + ')] ||= tally(), w);
  }
  return {
    mons: Object.values(mons).map((m) => ({ ...m, brought: done(m.brought), led: done(m.led),
                                             bringPct: pct(m.brought.games, m.onTeam) }))
      .sort((a, b) => b.brought.games - a.brought.games || a.name.localeCompare(b.name)),
    megas: Object.entries(megas).map(([name, t]) => ({ name, ...done(t) })).sort((a, b) => b.games - a.games),
    leads: Object.entries(leads).map(([pair, t]) => ({ pair, mons: pair.split(' + '), ...done(t) }))
      .sort((a, b) => b.games - a.games || b.winPct - a.winPct),
  };
}

/** Opposing Pokémon: how you do against teams that have each one, how often it comes, and how those games go. */
export function matchupStats(vs) {
  const mons = {};
  const mon = (n) => (mons[n] ||= { name: n, faced: tally(), brought: tally(), led: tally() });
  for (const v of vs) {
    const w = v.result === 'W';
    for (const n of v.opp.team) add(mon(n).faced, w);
    for (const n of v.opp.brought) add(mon(n).brought, w);
    for (const n of v.opp.leads) add(mon(n).led, w);
  }
  return Object.values(mons).map((m) => ({ name: m.name, faced: done(m.faced), brought: done(m.brought), led: done(m.led),
                                           attendance: pct(m.brought.games, m.faced.games) }))
    .sort((a, b) => b.faced.games - a.faced.games || a.name.localeCompare(b.name));
}

/** Your moves: for each Pokémon, how many times each move was used and in how many of its games. */
export function moveStats(vs) {
  const mons = {};
  for (const v of vs) {
    for (const n of v.my.brought) {
      const m = (mons[n] ||= { name: n, games: 0, total: 0, moves: {} });
      m.games += 1;
      for (const [move, uses] of Object.entries(v.my.moves[n] || {})) {
        const e = (m.moves[move] ||= { move, uses: 0, games: 0 });
        e.uses += uses; e.games += 1; m.total += uses;
      }
    }
  }
  return Object.values(mons).map((m) => ({ ...m, moves: Object.values(m.moves).sort((a, b) => b.uses - a.uses) }))
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

/**
 * Games grouped into sets. A best-of-three carries its set id; other games count as
 * one set when they are against the same player and team within 90 minutes of each other.
 */
export function matches_(vs) {
  const sets = [], open = {};
  for (const v of vs) {
    const g = v.game;
    let key;
    if (g.set) key = g.set.id;
    else {
      const base = `${toID(v.opp.name)}|${teamKey(v.opp)}`;
      const prev = open[base];
      key = prev && (g.time || 0) - prev.time < 5400 ? prev.key : `${base}|${g.id}`;
      open[base] = { key, time: g.time || 0 };
    }
    let set = sets.find((s) => s.key === key);
    if (!set) sets.push(set = { key, opp: v.opp, games: [], wins: 0, losses: 0 });
    set.games.push(v);
    if (v.result === 'W') set.wins += 1; else if (v.result === 'L') set.losses += 1;
  }
  for (const s of sets) {
    s.games.sort((a, b) => (a.game.set?.game || 0) - (b.game.set?.game || 0) || (a.game.time || 0) - (b.game.time || 0));
    s.result = s.wins > s.losses ? 'W' : s.wins < s.losses ? 'L' : 'T';
  }
  return sets;
}
export { matches_ as matchSets };

// ---------------------------------------------------------------- filters

export const NO_FILTER = { team: '', format: '', result: '', opp: '', myLead: '', myBack: '', oppLead: '', oppBack: '',
                           myMega: '', sheets: '', minElo: '' };

export function applyFilter(vs, f) {
  return vs.filter((v) => {
    if (f.team && teamKey(v.my) !== f.team) return false;
    if (f.format && v.game.format !== f.format) return false;
    if (f.result && v.result !== f.result) return false;
    if (f.opp && !v.opp.team.includes(f.opp)) return false;
    if (f.myLead && !v.my.leads.includes(f.myLead)) return false;
    if (f.myBack && !backOf(v.my).includes(f.myBack)) return false;
    if (f.oppLead && !v.opp.leads.includes(f.oppLead)) return false;
    if (f.oppBack && !backOf(v.opp).includes(f.oppBack)) return false;
    if (f.myMega && (v.my.mega || 'none') !== f.myMega) return false;
    if (f.sheets === 'ots' && !(v.opp.ots || v.my.ots)) return false;
    if (f.sheets === 'cts' && (v.opp.ots || v.my.ots)) return false;
    if (f.minElo && !((v.opp.eloStart || 0) >= Number(f.minElo))) return false;
    return true;
  });
}

// ---------------------------------------------------------------- scouting an opponent

/**
 * What the replays show of an opponent's six: [{species, item, ability, moves}].
 * Pools every game against the same player and team: the open team sheet when one
 * was shown, otherwise the moves each Pokémon was seen using (most used first) and
 * the Mega Stone if it Mega Evolved.
 */
export function scoutedTeam(vs, v) {
  const same = vs.filter((x) => toID(x.opp.name) === toID(v.opp.name) && teamKey(x.opp) === teamKey(v.opp));
  return v.opp.team.map((name) => {
    const mon = { species: name, item: '', ability: '', moves: [] };
    const seen = {};
    for (const x of same) {
      const sheet = (x.opp.sheet || []).find((m) => toID(m.species) === toID(name) || matches(name, m.species));
      if (sheet) {
        mon.species = sheet.species.replace(/-Mega(-[XY])?$/, '');
        mon.item = sheet.item || mon.item; mon.ability = sheet.ability || mon.ability;
        if (sheet.moves.length) mon.moves = sheet.moves.slice(0, 4);
      }
      if (x.opp.mega === name && x.opp.megaStone && !mon.item) mon.item = x.opp.megaStone;
      for (const [move, n] of Object.entries(x.opp.moves[name] || {})) seen[move] = (seen[move] || 0) + n;
    }
    if (!mon.moves.length) mon.moves = Object.keys(seen).filter((m) => m !== 'Struggle').sort((a, b) => seen[b] - seen[a]).slice(0, 4);
    return mon;
  });
}

/** One scouted Pokémon as a Showdown paste block. */
export const pasteOf = (mon) => [
  mon.item ? `${mon.species} @ ${mon.item}` : mon.species,
  ...(mon.ability ? [`Ability: ${mon.ability}`] : []),
  ...mon.moves.map((m) => `- ${m}`),
].join('\n');
