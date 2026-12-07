import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DataCtx } from '../App.jsx';
import { post, padTeam, slotsFromImport } from '../api.js';
import { BattleSprite } from './BattleView.jsx';
import { MovePill } from './shared.jsx';
import {
  parseReplay, replayPaths, replayUrl, views, guessName, summary, usageStats, matchupStats,
  moveStats, matchSets, applyFilter, NO_FILTER, teamKey, backOf, scoutedTeam, pasteOf, toID,
} from '../replays.js';

// The Replays tab: paste Showdown replay links and get your record, picks,
// leads, matchups and move usage out of them. Everything is kept in this
// browser (localStorage); Export / Import moves it between devices.
const STORE_KEY = 'vgc-toolkit-replays-v1';
const VIEWS = [['games', 'Games'], ['sets', 'Sets'], ['usage', 'Usage'], ['matchups', 'Matchups'], ['moves', 'Moves']];

function loadStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    if (raw && Array.isArray(raw.games)) return { names: raw.names || '', games: raw.games };
  } catch { /* fall through */ }
  return { names: '', games: [] };
}

const fmtDate = (t) => (t ? new Date(t * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—');
const tone = (p) => (p == null ? '' : p >= 55 ? 'good' : p <= 45 ? 'bad' : '');

function Mon({ name, size = 36, dim = false, lead = false }) {
  return (
    <span className={`rp-mon ${dim ? 'dim-mon' : ''} ${lead ? 'lead' : ''}`} title={name}>
      <BattleSprite species={name} size={size} />
    </span>
  );
}
const Mons = ({ names, size, empty = '—' }) => (
  names.length ? <span className="rp-mons">{names.map((n) => <Mon key={n} name={n} size={size} />)}</span>
    : <span className="dim">{empty}</span>
);
// A team's six, with the four that came shown solid and the leads underlined.
const Six = ({ side, size = 36 }) => (
  <span className="rp-mons">
    {side.team.map((n) => <Mon key={n} name={n} size={size} dim={!side.brought.includes(n)} lead={side.leads.includes(n)} />)}
  </span>
);
const Result = ({ r }) => <span className={`rp-res rp-${r}`}>{r === 'W' ? 'Win' : r === 'L' ? 'Loss' : 'Tie'}</span>;

function WinRate({ t, min = 1 }) {
  if (!t || !t.games) return <span className="dim">—</span>;
  return (
    <span className={`rp-wr ${t.games >= min ? tone(t.winPct) : ''}`} title={`${t.wins} won of ${t.games}`}>
      <span className="rp-wr-track"><i style={{ width: `${t.winPct}%` }} /></span>
      <span className="mono">{t.winPct.toFixed(0)}%</span>
      <span className="mono dim small">{t.wins}–{t.games - t.wins}</span>
    </span>
  );
}

function Tile({ label, t, hint }) {
  return (
    <div className="rp-tile" title={hint}>
      <div className="rp-tile-label">{label}</div>
      <div className={`rp-tile-num ${t.games ? tone(t.winPct) : ''}`}>{t.games ? `${t.winPct.toFixed(1)}%` : '—'}</div>
      <div className="dim small mono">{t.games ? `${t.wins}–${t.games - t.wins} in ${t.games}` : 'no games'}</div>
    </div>
  );
}

function Select({ label, value, onChange, options, any = 'any' }) {
  return (
    <label className={value ? 'on' : ''}>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{any}</option>
        {options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>))}
      </select>
    </label>
  );
}

// Load this opponent's team into the Damage Calc or the Team Preview tab.
const SendButtons = ({ v, onSend, sending }) => (
  <span className="rp-send">
    <button type="button" disabled={sending} title="Load their team as the opponent in the Damage Calc, with what these replays show of their sets"
      onClick={() => onSend(v, 'damage')}>Calc</button>
    <button type="button" disabled={sending} title="Load their team as the opponent in Team Preview"
      onClick={() => onSend(v, 'preview')}>Preview</button>
  </span>
);

// ---------------------------------------------------------------- views

function GamesTable({ vs, onNote, onDelete, onSend, sending }) {
  return (
    <div className="rp-scroll">
      <table className="data-table pretty rp-table">
        <thead>
          <tr>
            <th>#</th><th>Result</th><th>Date</th><th>Opponent</th><th>Their team</th>
            <th>Your leads</th><th>Your back</th><th>Their leads</th><th>Their back</th>
            <th title="The Pokémon that Mega Evolved (or Terastallized, in older formats)">Mega</th>
            <th title="Open or closed team sheets">Sheets</th><th>Rating</th><th>Turns</th><th title="Send their team to another tab">Their team to</th><th>Notes</th><th />
          </tr>
        </thead>
        <tbody>
          {vs.map((v, i) => {
            const g = v.game;
            const gain = v.my.eloEnd != null && v.my.eloStart != null ? v.my.eloEnd - v.my.eloStart : null;
            return (
              <tr key={g.id}>
                <td className="mono dim">{i + 1}</td>
                <td><Result r={v.result} /></td>
                <td className="small">{fmtDate(g.time)}</td>
                <td>
                  <a href={replayUrl(g.path)} target="_blank" rel="noreferrer" title="Open the replay">{v.opp.name || '?'} ↗</a>
                  {v.opp.eloStart != null && <div className="mono dim small">{v.opp.eloStart}</div>}
                </td>
                <td><Six side={v.opp} /></td>
                <td><Mons names={v.my.leads} /></td>
                <td><Mons names={backOf(v.my)} /></td>
                <td><Mons names={v.opp.leads} /></td>
                <td><Mons names={backOf(v.opp)} empty="not seen" /></td>
                <td>
                  <div className="rp-mega">
                    <span className="dim small">you</span>
                    {v.my.mega ? <Mon name={v.my.mega} size={30} /> : v.my.tera ? <span className="small">{v.my.tera.mon} · {v.my.tera.type}</span> : <span className="dim">—</span>}
                    <span className="dim small">opp</span>
                    {v.opp.mega ? <Mon name={v.opp.mega} size={30} /> : v.opp.tera ? <span className="small">{v.opp.tera.mon} · {v.opp.tera.type}</span> : <span className="dim">—</span>}
                  </div>
                </td>
                <td className="small">{v.opp.ots || v.my.ots ? 'Open' : 'Closed'}</td>
                <td className="mono small">
                  {v.my.eloStart ?? '—'}
                  {gain != null && <span className={gain >= 0 ? 'rp-up' : 'rp-down'}> {gain >= 0 ? '+' : ''}{gain}</span>}
                </td>
                <td className="mono small">{g.turns || '—'}</td>
                <td><SendButtons v={v} onSend={onSend} sending={sending} /></td>
                <td><input className="rp-note" value={g.notes || ''} placeholder="note…" onChange={(e) => onNote(g.id, e.target.value)} /></td>
                <td><button type="button" className="chip-x" title="Remove this replay" onClick={() => onDelete(g.id)}>✕</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SetsTable({ vs, onSend, sending }) {
  const sets = useMemo(() => matchSets(vs), [vs]);
  const won = sets.filter((s) => s.result === 'W').length, lost = sets.filter((s) => s.result === 'L').length;
  return (
    <>
      <p className="dim small">
        {sets.length} set{sets.length === 1 ? '' : 's'}: {won} won, {lost} lost{sets.length - won - lost ? `, ${sets.length - won - lost} level or unfinished` : ''}.
        Best-of-three games are grouped by Showdown's set; other games against the same player and team within 90 minutes count as one set.
      </p>
      <div className="rp-scroll">
        <table className="data-table pretty rp-table">
          <thead><tr><th>#</th><th>Set</th><th>Opponent</th><th>Their team</th><th>Games</th><th title="Send their team to another tab">Their team to</th><th>Notes</th></tr></thead>
          <tbody>
            {sets.map((s, i) => (
              <tr key={s.key}>
                <td className="mono dim">{i + 1}</td>
                <td><Result r={s.result} /> <span className="mono">{s.wins}–{s.losses}</span></td>
                <td>{s.opp.name || '?'}<div className="dim small">{fmtDate(s.games[0].game.time)}</div></td>
                <td><Mons names={s.opp.team} /></td>
                <td>
                  <div className="rp-set-games">
                    {s.games.map((v, gi) => (
                      <a key={v.game.id} className={`rp-res rp-${v.result}`} href={replayUrl(v.game.path)} target="_blank" rel="noreferrer"
                        title={`Their four: ${v.opp.brought.join(', ') || 'not seen'}`}>
                        G{v.game.set?.game || gi + 1} {v.result} ↗
                      </a>
                    ))}
                  </div>
                </td>
                <td><SendButtons v={s.games[0]} onSend={onSend} sending={sending} /></td>
                <td className="small">{s.games.map((v) => v.game.notes).filter(Boolean).join(' · ') || <span className="dim">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function UsageView({ vs }) {
  const u = useMemo(() => usageStats(vs), [vs]);
  const best = [...u.leads].filter((l) => l.games >= 2).sort((a, b) => b.winPct - a.winPct || b.games - a.games);
  const LeadTable = ({ rows, title, hint }) => (
    <div className="rp-box">
      <h4 title={hint}>{title}</h4>
      {!rows.length && <p className="dim small">Not enough games yet.</p>}
      <table className="rp-mini"><tbody>
        {rows.slice(0, 8).map((l) => (
          <tr key={l.pair}><td><Mons names={l.mons} /></td><td className="mono dim small">{l.games} game{l.games === 1 ? '' : 's'}</td><td><WinRate t={l} /></td></tr>
        ))}
      </tbody></table>
    </div>
  );
  return (
    <div className="rp-usage">
      <div className="rp-box rp-wide">
        <h4>Your Pokémon</h4>
        <table className="rp-mini rp-full">
          <thead><tr><th /><th>Pokémon</th><th title="Games it was one of your four, of the games it was on your team">Brought</th>
            <th>Win rate when brought</th><th>Led</th><th>Win rate when leading</th></tr></thead>
          <tbody>
            {u.mons.map((m) => (
              <tr key={m.name}>
                <td><Mon name={m.name} size={40} /></td>
                <td>{m.name}</td>
                <td className="mono">{m.brought.games}<span className="dim"> / {m.onTeam}</span> <span className="dim small">({m.bringPct?.toFixed(0) ?? 0}%)</span></td>
                <td><WinRate t={m.brought} /></td>
                <td className="mono">{m.led.games}</td>
                <td><WinRate t={m.led} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rp-box">
        <h4>Mega used</h4>
        <table className="rp-mini"><tbody>
          {u.megas.map((m) => (
            <tr key={m.name || 'none'}>
              <td>{m.name ? <Mon name={m.name} size={40} /> : <span className="dim">no Mega</span>}</td>
              <td>{m.name}</td><td className="mono dim small">{m.games} game{m.games === 1 ? '' : 's'}</td><td><WinRate t={m} /></td>
            </tr>
          ))}
        </tbody></table>
      </div>
      <LeadTable rows={u.leads} title="Most common leads" />
      <LeadTable rows={best} title="Best leads" hint="Lead pairs used in at least two games, best win rate first" />
    </div>
  );
}

const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name),
  faced: (a, b) => b.faced.games - a.faced.games,
  win: (a, b) => (b.faced.winPct ?? -1) - (a.faced.winPct ?? -1),
  attendance: (a, b) => (b.attendance ?? -1) - (a.attendance ?? -1),
  brought: (a, b) => (b.brought.winPct ?? -1) - (a.brought.winPct ?? -1),
  led: (a, b) => b.led.games - a.led.games,
};
function MatchupView({ vs, onPick }) {
  const all = useMemo(() => matchupStats(vs), [vs]);
  const [min, setMin] = useState(3);
  const [sort, setSort] = useState('faced');
  const rows = all.filter((m) => m.faced.games >= min);
  const ranked = [...rows].sort(SORTS.win);
  const attend = [...rows].sort(SORTS.attendance);
  const List = ({ title, items, value }) => (
    <div className="rp-box">
      <h4>{title}</h4>
      {!items.length && <p className="dim small">Nothing seen in {min}+ games yet.</p>}
      <table className="rp-mini"><tbody>
        {items.slice(0, 5).map((m) => (
          <tr key={m.name}><td><Mon name={m.name} size={36} /></td><td>{m.name}</td><td className="mono dim small">{m.faced.games} games</td><td>{value(m)}</td></tr>
        ))}
      </tbody></table>
    </div>
  );
  const Th = ({ id, children, title }) => (
    <th title={title}><button type="button" className={`rp-sort ${sort === id ? 'on' : ''}`} onClick={() => setSort(id)}>{children}{sort === id ? ' ▾' : ''}</button></th>
  );
  return (
    <>
      <div className="rp-minrow small">
        <span className="dim">Show Pokémon seen in at least</span>
        <select value={min} onChange={(e) => setMin(Number(e.target.value))}>
          {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n} game{n === 1 ? '' : 's'}</option>)}
        </select>
      </div>
      <div className="rp-lists">
        <List title="Best matchups" items={ranked} value={(m) => <WinRate t={m.faced} />} />
        <List title="Worst matchups" items={[...ranked].reverse()} value={(m) => <WinRate t={m.faced} />} />
        <List title="Highest attendance" items={attend} value={(m) => <span className="mono">{m.attendance.toFixed(0)}%</span>} />
        <List title="Lowest attendance" items={[...attend].reverse()} value={(m) => <span className="mono">{m.attendance.toFixed(0)}%</span>} />
      </div>
      <div className="rp-scroll">
        <table className="data-table pretty rp-table">
          <thead>
            <tr>
              <th /><Th id="name">Opposing Pokémon</Th>
              <Th id="faced" title="Games against a team that had it">On their team</Th>
              <Th id="win" title="Your win rate against teams that had it">Win rate</Th>
              <Th id="attendance" title="How often it was one of their four when it was on the team">Attendance</Th>
              <Th id="brought" title="Your win rate in the games it came">Win rate when it came</Th>
              <Th id="led" title="Games it led">Led</Th>
              <th />
            </tr>
          </thead>
          <tbody>
            {[...rows].sort(SORTS[sort]).map((m) => (
              <tr key={m.name}>
                <td><Mon name={m.name} size={36} /></td>
                <td>{m.name}</td>
                <td className="mono">{m.faced.games}</td>
                <td><WinRate t={m.faced} min={min} /></td>
                <td className="mono">{m.attendance.toFixed(0)}% <span className="dim small">({m.brought.games})</span></td>
                <td><WinRate t={m.brought} min={min} /></td>
                <td className="mono">{m.led.games}</td>
                <td><button type="button" className="rp-link" onClick={() => onPick(m.name)}>show games</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function MovesView({ vs }) {
  const mons = useMemo(() => moveStats(vs), [vs]);
  return (
    <div className="rp-moves">
      {mons.map((m) => {
        const top = Math.max(1, ...m.moves.map((x) => x.uses));
        return (
          <div key={m.name} className="rp-box">
            <div className="rp-move-head">
              <Mon name={m.name} size={48} />
              <div><div className="rp-move-name">{m.name}</div><div className="dim small">{m.games} game{m.games === 1 ? '' : 's'} · {m.total} moves used</div></div>
            </div>
            {!m.moves.length && <p className="dim small">Never got a move off.</p>}
            {m.moves.map((x) => (
              <div key={x.move} className="rp-move-row" title={`Used in ${x.games} of ${m.games} games`}>
                <MovePill name={x.move} />
                <span className="rp-move-track"><i style={{ width: `${(100 * x.uses) / top}%` }} /></span>
                <span className="mono">{x.uses}</span>
                <span className="mono dim small">{m.total ? Math.round((100 * x.uses) / m.total) : 0}%</span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- the tab

export default function Replays({ goTo }) {
  const { pokemon, regulation, setOppTeam, moves: moveDb, items, abilities } = useContext(DataCtx);
  const [sending, setSending] = useState(false);
  const [store, setStore] = useState(loadStore);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(null);          // {done, total} while fetching
  const [problems, setProblems] = useState([]);
  const [filter, setFilter] = useState(NO_FILTER);
  const [view, setView] = useState('games');
  const fileRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* storage full or blocked */ }
  }, [store]);

  const guessed = useMemo(() => (store.names.trim() ? '' : guessName(store.games)), [store]);
  const all = useMemo(() => views(store.games, store.names.trim() || guessed), [store, guessed]);
  const shown = useMemo(() => applyFilter(all, filter), [all, filter]);
  const sum = useMemo(() => summary(shown), [shown]);
  const strangers = store.games.length - all.length;

  const opts = useMemo(() => {
    const uniq = (xs) => [...new Set(xs)].sort((a, b) => a.localeCompare(b));
    const teams = {};
    for (const v of all) (teams[teamKey(v.my)] ||= { names: v.my.team, n: 0 }).n += 1;
    return {
      teams: Object.entries(teams).sort((a, b) => b[1].n - a[1].n).map(([k, t]) => [k, `${t.names.join(' / ')} (${t.n})`]),
      formats: uniq(all.map((v) => v.game.format)),
      opp: uniq(all.flatMap((v) => v.opp.team)),
      mine: uniq(all.flatMap((v) => v.my.brought)),
      megas: uniq(all.map((v) => v.my.mega).filter(Boolean)),
    };
  }, [all]);
  const set = (patch) => setFilter((f) => ({ ...f, ...patch }));
  const filtering = Object.keys(NO_FILTER).some((k) => filter[k]);

  async function addReplays() {
    const have = new Set(store.games.flatMap((g) => [g.id, g.path]));
    const paths = replayPaths(text).filter((p) => !have.has(p));
    if (!paths.length) {
      setProblems([replayPaths(text).length ? 'Those replays are already in your list.' : 'No replay links found. They look like https://replay.pokemonshowdown.com/…']);
      return;
    }
    const added = [], failed = [];
    setProblems([]); setBusy({ done: 0, total: paths.length });
    for (const [i, path] of paths.entries()) {
      try {
        const r = await fetch(`${replayUrl(path)}.json`);
        if (!r.ok) throw new Error(r.status === 404 ? 'not found (was it saved, and is the link complete?)' : `Showdown answered ${r.status}`);
        const game = parseReplay(await r.json(), path);
        if (!game.sides.p1.team.length) throw new Error('no teams in the log');
        if (!have.has(game.id)) { added.push(game); have.add(game.id); }
      } catch (e) {
        failed.push(`${path}: ${e.message}`);
      }
      setBusy({ done: i + 1, total: paths.length });
    }
    setStore((s) => ({ ...s, games: [...s.games, ...added] }));
    setProblems(failed);
    setBusy(null);
    if (!failed.length) setText('');
  }

  // Their six go through the paste importer one at a time, so a Pokémon this
  // regulation doesn't have is skipped instead of failing the whole team.
  async function sendOpp(v, where) {
    // An open team sheet writes names without spaces ("ShadowBall"): put the real names back.
    const named = (list) => { const m = {}; for (const n of list) m[toID(n)] = n; return (x) => m[toID(x)] || x; };
    const move = named(Object.keys(moveDb || {})), item = named((items || []).map((i) => i.name || i)), ability = named((abilities || []).map((a) => a.name || a));
    const team = scoutedTeam(all, v).map((m) => ({ ...m, item: m.item && item(m.item), ability: m.ability && ability(m.ability), moves: m.moves.map(move) }));
    setSending(true); setProblems([]);
    try {
      const got = await Promise.all(team.map((mon) => post('/team/import', { paste: pasteOf(mon), regulation })
        .then((r) => slotsFromImport(r, pokemon)[0])
        .catch(() => post('/team/import', { paste: mon.species, regulation }).then((r) => slotsFromImport(r, pokemon)[0]).catch(() => null))));
      const slots = got.filter((s) => s?.pokemonId);
      const missed = team.filter((_, i) => !got[i]?.pokemonId).map((m) => m.species);
      if (!slots.length) throw new Error(`none of their Pokémon are in the toolkit for ${regulation}`);
      setOppTeam(padTeam(slots));
      const lead = got[team.findIndex((m, i) => got[i]?.pokemonId && v.opp.leads.includes(v.opp.team[i]))] || slots[0];
      if (missed.length) {
        setProblems([`${missed.join(', ')} ${missed.length === 1 ? "isn't" : "aren't"} in the toolkit for ${regulation}. The other ${slots.length} are loaded as the opponent team: open the ${where === 'damage' ? 'Damage Calc' : 'Team Preview'} tab to use them.`]);
      } else goTo?.(where, lead);
    } catch (e) {
      setProblems([`Couldn't send ${v.opp.name}'s team: ${e.message}`]);
    } finally {
      setSending(false);
    }
  }

  const onNote = (id, notes) => setStore((s) => ({ ...s, games: s.games.map((g) => (g.id === id ? { ...g, notes } : g)) }));
  const onDelete = (id) => setStore((s) => ({ ...s, games: s.games.filter((g) => g.id !== id) }));
  function exportFile() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(store, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'vgc-toolkit-replays.json'; a.click();
    URL.revokeObjectURL(url);
  }
  async function importFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const games = (raw.games || []).filter((g) => g && g.id && g.sides?.p1 && g.sides?.p2);
      if (!games.length) throw new Error('no replays in that file');
      setStore((s) => {
        const have = new Set(s.games.map((g) => g.id));
        return { names: s.names || raw.names || '', games: [...s.games, ...games.filter((g) => !have.has(g.id))] };
      });
      setProblems([]);
    } catch (err) {
      setProblems([`Couldn't import ${file.name}: ${err.message}`]);
    }
  }
  function clearAll() {
    if (confirm(`Remove all ${store.games.length} replays from this browser? Export first if you want a copy.`)) {
      setStore((s) => ({ ...s, games: [] })); setFilter(NO_FILTER);
    }
  }

  return (
    <div className="replays">
      <section className="panel">
        <h3 className="panel-title">Your replays</h3>
        <div className="rp-setup">
          <label className="rp-names">
            Your Showdown name(s)
            <input value={store.names} placeholder={guessed ? `${guessed} (guessed)` : 'name, alt name'}
              onChange={(e) => setStore((s) => ({ ...s, names: e.target.value }))} />
            <span className="dim small">
              {guessed ? `Using ${guessed}, the player in most of these replays. Type your names to change it.`
                : 'Separate several accounts with commas.'}
            </span>
          </label>
          <label className="rp-links">
            Replay links
            <textarea rows={3} value={text} placeholder={'Paste Showdown replay links, one per line or all together\nhttps://replay.pokemonshowdown.com/gen9championsvgc2026regmd-…'}
              onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="rp-actions">
            <button type="button" className="primary" disabled={!!busy || !text.trim()} onClick={addReplays}>
              {busy ? `Reading ${busy.done} / ${busy.total}…` : 'Add replays'}
            </button>
            <div className="row-actions">
              <button type="button" disabled={!store.games.length} onClick={exportFile} title="Save your replay list to a file">Export</button>
              <button type="button" onClick={() => fileRef.current?.click()} title="Add the replays from an exported file">Import</button>
              <button type="button" disabled={!store.games.length} onClick={clearAll}>Clear all</button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importFile} />
            </div>
            <span className="dim small">Kept in this browser only.</span>
          </div>
        </div>
        {problems.length > 0 && <ul className="errors">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        {strangers > 0 && (
          <p className="warn small">
            {strangers} replay{strangers === 1 ? ' has' : 's have'} none of your names in {strangers === 1 ? 'it' : 'them'} and {strangers === 1 ? 'is' : 'are'} left out.
            Add the name you played under ({[...new Set(store.games.filter((g) => !all.some((v) => v.game === g)).flatMap((g) => [g.sides.p1.name, g.sides.p2.name]))].slice(0, 6).join(', ')}).
          </p>
        )}
      </section>

      {!store.games.length && (
        <section className="panel rp-empty">
          <p>Save a battle on Pokémon Showdown ("Upload and share replay"), paste the link above, and this tab works out the rest:
            your record, what each side brought and led, which opposing Pokémon you beat or lose to, and which moves you actually use.</p>
          <p className="dim small">Only Showdown replays can be read. Games played in Champions itself have no log to import.</p>
        </section>
      )}

      {all.length > 0 && (
        <section className="panel">
          <div className="rp-tiles">
            <Tile label={filtering ? 'Win rate (filtered)' : 'Win rate'} t={sum.all} />
            <Tile label="Open team sheets" t={sum.ots} hint="Games where a team sheet was shown" />
            <Tile label="Closed team sheets" t={sum.cts} />
            <div className="rp-tile">
              <div className="rp-tile-label">Games</div>
              <div className="rp-tile-num">{shown.length}</div>
              <div className="dim small mono">{filtering ? `of ${all.length}` : 'all replays'}</div>
            </div>
          </div>
          <div className="row rp-filters">
            {opts.teams.length > 1 && <Select label="Your team" value={filter.team} onChange={(v) => set({ team: v })} options={opts.teams} any="every team" />}
            {opts.formats.length > 1 && <Select label="Format" value={filter.format} onChange={(v) => set({ format: v })} options={opts.formats} />}
            <Select label="Result" value={filter.result} onChange={(v) => set({ result: v })} options={[['W', 'Wins'], ['L', 'Losses']]} />
            <Select label="Their team has" value={filter.opp} onChange={(v) => set({ opp: v })} options={opts.opp} />
            <Select label="Their lead" value={filter.oppLead} onChange={(v) => set({ oppLead: v })} options={opts.opp} />
            <Select label="Their back" value={filter.oppBack} onChange={(v) => set({ oppBack: v })} options={opts.opp} />
            <Select label="Your lead" value={filter.myLead} onChange={(v) => set({ myLead: v })} options={opts.mine} />
            <Select label="Your back" value={filter.myBack} onChange={(v) => set({ myBack: v })} options={opts.mine} />
            <Select label="Your Mega" value={filter.myMega} onChange={(v) => set({ myMega: v })} options={[...opts.megas, ['none', 'no Mega']]} />
            <Select label="Team sheets" value={filter.sheets} onChange={(v) => set({ sheets: v })} options={[['ots', 'Open'], ['cts', 'Closed']]} />
            <label className={filter.minElo ? 'on' : ''}>
              Their rating at least
              <input type="number" min="1000" step="50" value={filter.minElo} placeholder="any" onChange={(e) => set({ minElo: e.target.value })} />
            </label>
            {filtering && <button type="button" className="rp-clear" onClick={() => setFilter(NO_FILTER)}>Clear filters</button>}
          </div>
          <div className="fbtn-seg rp-views" role="group" aria-label="View">
            {VIEWS.map(([id, label]) => (
              <button key={id} type="button" className={`fbtn ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>{label}</button>
            ))}
          </div>
          {!shown.length && <p className="dim">No games match these filters.</p>}
          {shown.length > 0 && view === 'games' && <GamesTable vs={shown} onNote={onNote} onDelete={onDelete} onSend={sendOpp} sending={sending} />}
          {shown.length > 0 && view === 'sets' && <SetsTable vs={shown} onSend={sendOpp} sending={sending} />}
          {shown.length > 0 && view === 'usage' && <UsageView vs={shown} />}
          {shown.length > 0 && view === 'matchups' && <MatchupView vs={shown} onPick={(name) => { set({ opp: name }); setView('games'); }} />}
          {shown.length > 0 && view === 'moves' && <MovesView vs={shown} />}
        </section>
      )}
    </div>
  );
}
