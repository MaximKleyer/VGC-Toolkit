import React, { useContext, useEffect, useMemo, useState } from 'react';
import { DataCtx } from '../App.jsx';
import { get } from '../api.js';
import { Sprite } from './shared.jsx';

// Tournament results from Limitless for the regulation picked in the header
// (GET /api/tournament-stats, built by scripts/ingest_limitless.py): how each
// Pokémon and core actually performs, who it pairs with, and what beats it.
const WINDOWS = [['30d', 'Past 30 days'], ['all', 'Whole regulation']];
const WINDOW_KEY = 'vgc-tstats-window';
const fmtDay = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const wrClass = (wr) => (wr == null ? 'dim' : wr >= 52 ? 'ok' : wr <= 48 ? 'danger' : '');
const pct = (v) => (v == null ? '—' : `${v.toFixed(1)}%`);
// Pull small samples toward 50% before ranking, so 5-0 doesn't beat 60-40.
const shrunk = (wr, games, k = 30) => (wr * games + 50 * k) / (games + k);
const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const speciesOf = (id) => id.replace(/-mega(-[xyz])?$/, '');

function Mon({ id, mons, onFocus, size = 26 }) {
  const name = mons[id]?.name || id;
  return (
    <button type="button" className="ts-mon" title={`Show ${name}'s tournament stats`} onClick={() => onFocus(id)}>
      <Sprite id={id} size={size} /> <span>{name}</span>
    </button>
  );
}

function Trend({ v }) {
  if (v == null) return <span className="dim" title="Needs 30 days of events to compare">—</span>;
  if (Math.abs(v) < 0.5) return <span className="dim">steady</span>;
  return <span className={v > 0 ? 'ok' : 'danger'} title="Usage in the last 15 days vs the 15 before">{v > 0 ? '▲' : '▼'} {Math.abs(v).toFixed(1)}</span>;
}

function Rows({ title, hint, rows, mons, onFocus, cols }) {
  return (
    <div className="ts-col">
      <div className="ts-col-head" title={hint}>{title}</div>
      {rows.length === 0 && <div className="dim small">Not enough games yet.</div>}
      {rows.map((r) => (
        <div key={r.id} className="ts-row">
          <Mon id={r.id} mons={mons} onFocus={onFocus} size={24} />
          {cols(r)}
        </div>
      ))}
    </div>
  );
}

// One of the focus panel's three tables: the same header row and column widths in each, so they line up.
// cols: [[heading, value(row), class or class(row), hint]].
function FocusTable({ title, hint, extra, rows, mons, onFocus, cols, action }) {
  return (
    <div className="ts-col">
      <div className="ts-col-top"><span className="ts-col-head" title={hint}>{title}</span>{extra}</div>
      <table className="ts-table">
        <thead>
          <tr><th>Pokémon</th>{cols.map(([h, , , tip]) => <th key={h} className="num" title={tip}>{h}</th>)}{action && <th className="act" />}</tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={cols.length + (action ? 2 : 1)} className="dim small">Not enough games yet.</td></tr>}
          {rows.map((r) => (
            <tr key={r.id}>
              <td><Mon id={r.id} mons={mons} onFocus={onFocus} size={28} /></td>
              {cols.map(([h, value, cls]) => <td key={h} className={`num mono ${typeof cls === 'function' ? cls(r) : cls || ''}`}>{value(r)}</td>)}
              {action && <td className="act">{action(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Focus({ id, data, onFocus, mateSort, setMateSort }) {
  const mons = data.pokemon;
  const m = mons[id];
  if (!m) {
    return <p className="dim small">No tournament data for this Pokémon in this window (too few teams ran it).</p>;
  }
  const mates = m.teammates.map(([o, share, wr, games]) => ({ id: o, share, wr, games }))
    .filter((r) => r.wr != null && mons[r.id]);
  const mateRows = (mateSort === 'common'
    ? [...mates].sort((a, b) => b.share - a.share)
    : mates.filter((r) => r.games >= 30).sort((a, b) => shrunk(b.wr, b.games) - shrunk(a.wr, a.games))).slice(0, 8);
  const ms = m.matchups.map(([o, wr, games]) => ({ id: o, wr, games })).filter((r) => mons[r.id]);
  const weak = ms.filter((r) => r.wr < 50).slice(0, 8);
  const strong = [...ms].reverse().filter((r) => r.wr > 50).slice(0, 8);
  const cut = m.top_cut - data.top_cut_base;
  const Stat = ({ label, title, children }) => (
    <div className="ts-stat" title={title}><div className="ts-stat-label">{label}</div><div className="ts-stat-num">{children}</div></div>
  );
  const Chips = ({ label, list }) => (list.length > 0 && (
    <div className="ts-chipline">
      <span className="ts-chip-label">{label}</span>
      {list.map(([n, share]) => <span key={n} className="ts-chip">{n} <b className="mono">{share}%</b></span>)}
    </div>
  ));
  const matchCols = [['Matches', (r) => r.games, 'dim'], ['Win rate', (r) => pct(r.wr), (r) => wrClass(r.wr)]];
  return (
    <div className="ts-focus">
      <div className="ts-focus-head">
        <div className="ts-focus-id">
          <Sprite id={id} size={64} />
          <div className="ts-focus-name">{m.name}</div>
        </div>
        <div className="ts-stat-row">
          <Stat label="Usage" title={`${m.teams} of ${data.teams} teams`}>{pct(m.usage)} <span className="dim small">#{m.rank}</span></Stat>
          <Stat label="Win rate" title={`${m.games} matches; a tie counts half`}><span className={wrClass(m.win_rate)}>{pct(m.win_rate)}</span></Stat>
          <Stat label="Top 8" title={`Share of its teams that finished top 8 (all teams: ${data.top_cut_base}%)`}>
            <span className={cut >= 2 ? 'ok' : cut <= -2 ? 'danger' : ''}>{pct(m.top_cut)}</span>
          </Stat>
          <Stat label="Trend"><Trend v={m.trend} /></Stat>
        </div>
        <div className="ts-chips">
          <Chips label="Items" list={m.items.slice(0, 4)} />
          <Chips label="Nature" list={m.natures.slice(0, 2)} />
          <Chips label="Moves" list={m.moves.slice(0, 6)} />
        </div>
      </div>
      <div className="ts-cols">
        <FocusTable title="Teammates" rows={mateRows} mons={mons} onFocus={onFocus}
          extra={(
            <div className="fbtn-seg ts-seg">
              {[['best', 'Best'], ['common', 'Most common']].map(([k, label]) => (
                <button key={k} type="button" className={`fbtn ${mateSort === k ? 'on' : ''}`} onClick={() => setMateSort(k)}>{label}</button>
              ))}
            </div>
          )}
          cols={[['On its teams', (r) => `${r.share}%`, 'dim', 'Share of its teams with this partner'],
                 ['Win rate', (r) => pct(r.wr), (r) => wrClass(r.wr), 'Win rate together']]} />
        <FocusTable title="Weak against" hint="Lowest win rate when its team faces a team with this Pokémon"
          rows={weak} mons={mons} onFocus={onFocus} cols={matchCols} />
        <FocusTable title="Strong against" hint="Highest win rate when its team faces a team with this Pokémon"
          rows={strong} mons={mons} onFocus={onFocus} cols={matchCols} />
      </div>
    </div>
  );
}

// Partners for the open slots: Pokémon that win alongside the ones already picked.
function suggest(teamIds, mons) {
  const taken = new Set(teamIds.map(speciesOf));
  const tally = {};
  teamIds.forEach((x) => (mons[x]?.teammates || []).forEach(([o, share, wr, games]) => {
    if (wr == null || games < 30 || taken.has(speciesOf(o)) || !mons[o]) return;
    (tally[o] = tally[o] || []).push({ share, wr: shrunk(wr, games) });
  }));
  const known = teamIds.filter((x) => mons[x]).length;
  const need = Math.max(1, Math.ceil(known / 2));
  return Object.entries(tally).filter(([, v]) => v.length >= need)
    .map(([id, v]) => ({ id, with: v.length, wr: v.reduce((s, e) => s + e.wr, 0) / v.length,
                         share: v.reduce((s, e) => s + e.share, 0) / v.length }))
    .sort((a, b) => b.wr - a.wr).slice(0, 8);
}

// Opposing Pokémon the team's members collectively lose to.
function teamThreats(teamIds, mons) {
  const acc = {};
  teamIds.forEach((x) => (mons[x]?.matchups || []).forEach(([o, wr, games]) => {
    const a = (acc[o] = acc[o] || { w: 0, g: 0, n: 0 });
    a.w += wr * games; a.g += games; a.n += 1;
  }));
  const need = Math.max(2, Math.ceil(teamIds.filter((x) => mons[x]).length / 2));
  return Object.entries(acc).filter(([o, a]) => a.n >= need && mons[o] && mons[o].usage >= 3 && !teamIds.includes(o))
    .map(([id, a]) => ({ id, wr: a.w / a.g, games: a.g, usage: mons[id].usage, n: a.n }))
    .sort((a, b) => a.wr - b.wr);
}

export default function TournamentStats({ slots, activeId, onAdd, onLoadTeam }) {
  const { regulation } = useContext(DataCtx);
  const [win, setWin] = useState(() => {
    try { return localStorage.getItem(WINDOW_KEY) === 'all' ? 'all' : '30d'; } catch { return '30d'; }
  });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [focus, setFocus] = useState(null);
  const [mateSort, setMateSort] = useState('best');
  const [coreSize, setCoreSize] = useState('pairs');
  const [coreSort, setCoreSort] = useState('win');
  const [showMeta, setShowMeta] = useState(false);

  useEffect(() => {
    let live = true;
    setData(null); setError(null);
    get(`/tournament-stats?regulation=${encodeURIComponent(regulation)}&window=${win}`)
      .then((r) => { if (live) setData(r); })
      .catch((e) => { if (live) setError(String(e.message || e)); });
    try { localStorage.setItem(WINDOW_KEY, win); } catch { /* ignore */ }
    return () => { live = false; };
  }, [regulation, win]);
  // Selecting a slot points the panel at that Pokémon.
  useEffect(() => { if (activeId) setFocus(activeId); }, [activeId]);

  const teamIds = slots.filter((s) => s.pokemonId).map((s) => s.pokemonId);
  const mons = data?.pokemon || {};
  const teamKey = teamIds.join(',');
  const ideas = useMemo(() => (data?.available && teamIds.length && teamIds.length < 6 ? suggest(teamIds, mons) : []), [data, teamKey]); // eslint-disable-line
  const threats = useMemo(() => (data?.available && teamIds.length >= 2 ? teamThreats(teamIds, mons) : []), [data, teamKey]); // eslint-disable-line
  // Full teams exist only for the current regulation; elsewhere fall back to pairs.
  const size = coreSize === 'sixes' && !data?.sixes ? 'pairs' : coreSize;
  const six = size === 'sixes';
  const cores = useMemo(() => {
    // Full teams of six are ranked by `score` (win rate pulled toward 50% on few matches).
    if (size === 'sixes') {
      return [...(data?.sixes || [])].sort((a, b) => (coreSort === 'common' ? b.teams - a.teams || b.score - a.score
        : b.score - a.score)).slice(0, 12);
    }
    const rows = (data?.[size] || []).filter((c) => c.usage >= 1);
    return [...rows].sort((a, b) => (coreSort === 'win' ? b.win_rate - a.win_rate
      : coreSort === 'lift' ? b.lift - a.lift : b.teams - a.teams)).slice(0, 12);
  }, [data, size, coreSort]);
  const shown = focus && mons[focus] ? focus : (activeId && mons[activeId] ? activeId : Object.keys(mons)[0]);

  return (
    <section className="panel tstats">
      <div className="row ts-top">
        <h3 className="panel-title">Tournament data</h3>
        <div className="fbtn-seg" role="group" aria-label="Time window">
          {WINDOWS.map(([k, label]) => (
            <button key={k} type="button" className={`fbtn ${win === k ? 'on' : ''}`} aria-pressed={win === k}
              onClick={() => setWin(k)}>{label}</button>
          ))}
        </div>
      </div>
      {error && <div className="errors banner">Couldn't load tournament data ({error})</div>}
      {!data && !error && <p className="dim small">Loading…</p>}
      {data && !data.available && (
        <p className="dim small">
          No tournament data for Regulation {regulation} yet
          {data.regulations?.length ? ` (available: ${data.regulations.join(', ')})` : ''}.
          Run <code>python scripts/ingest_limitless.py</code> to pull it.
        </p>
      )}
      {data?.available && (
        <>
          <p className="dim small ts-info">
            Regulation {regulation} · {fmtDay(data.from)} – {fmtDay(data.to)} · {data.events} events
            · {data.teams.toLocaleString()} teams · {data.matches.toLocaleString()} head-to-head matches
            · online tournaments with {data.info.min_players}+ players, from Limitless · updated {fmtDay(data.info.generated)}
          </p>

          <Focus id={shown} data={data} onFocus={setFocus} mateSort={mateSort} setMateSort={setMateSort} />

          {teamIds.length > 0 && (
            <div className="ts-cols ts-team">
              {teamIds.length < 6 && (
                <FocusTable title={`Suggested for your open slot${teamIds.length < 5 ? 's' : ''}`}
                  hint="Pokémon with the best win rate alongside the ones you've picked"
                  rows={ideas} mons={mons} onFocus={setFocus}
                  cols={[['Pairs with', (r) => `${r.with} of ${teamIds.length}`, 'dim', 'How many of your Pokémon it has tournament results alongside'],
                         ['Win rate', (r) => pct(r.wr), (r) => wrClass(r.wr), 'Average win rate together (small samples pulled toward 50%)']]}
                  action={(r) => <button type="button" className="bm-add" title="Add to the first open slot" onClick={() => onAdd(r.id)}>+ add</button>} />
              )}
              {teamIds.length >= 2 && (
                <FocusTable title="Your team struggles against" hint="Opposing Pokémon your picks lose to most, weighted by matches (3%+ usage)"
                  rows={threats.slice(0, 8)} mons={mons} onFocus={setFocus}
                  cols={[['Usage', (r) => `${r.usage}%`, 'dim'], ['Win rate', (r) => pct(r.wr), (r) => wrClass(r.wr), "Your picks' win rate into it"]]} />
              )}
              {teamIds.length >= 2 && (
                <FocusTable title="Your team does well against" hint="Opposing Pokémon your picks beat most (3%+ usage)"
                  rows={[...threats].reverse().slice(0, 8)} mons={mons} onFocus={setFocus}
                  cols={[['Usage', (r) => `${r.usage}%`, 'dim'], ['Win rate', (r) => pct(r.wr), (r) => wrClass(r.wr), "Your picks' win rate into it"]]} />
              )}
            </div>
          )}

          <button className="best-moves-toggle" onClick={() => setShowMeta((v) => !v)}>
            {showMeta ? '▾' : '▸'} Meta overview: top Pokémon and best cores
          </button>
          {showMeta && (
            <div className="ts-cols ts-meta">
              <Rows title="Most used" rows={Object.keys(mons).slice(0, 16).map((id) => ({ id, ...mons[id] }))}
                mons={mons} onFocus={setFocus}
                cols={(r) => (<>
                  <span className="mono dim">{r.usage}%</span>
                  <span className={`mono ${wrClass(r.win_rate)}`}>{pct(r.win_rate)}</span>
                  <span className="mono small"><Trend v={r.trend} /></span>
                </>)} />
              <div className="ts-col ts-cores">
                <div className="ts-core-ctl">
                  <span className="ts-col-head">{six ? 'Best teams' : 'Best cores'}</span>
                  <div className="fbtn-seg">
                    {[['pairs', 'Pairs'], ['trios', 'Trios'], ['sixes', 'Full teams']].filter(([k]) => k !== 'sixes' || data.sixes).map(([k, label]) => (
                      <button key={k} type="button" className={`fbtn ${size === k ? 'on' : ''}`} onClick={() => { setCoreSize(k); if (k === 'sixes' && coreSort === 'lift') setCoreSort('win'); }}>{label}</button>
                    ))}
                  </div>
                  <div className="fbtn-seg">
                    {[['win', 'Best win rate'], ['common', 'Most common'], ['lift', 'Best synergy']].filter(([k]) => !six || k !== 'lift').map(([k, label]) => (
                      <button key={k} type="button" className={`fbtn ${coreSort === k ? 'on' : ''}`} onClick={() => setCoreSort(k)}>{label}</button>
                    ))}
                  </div>
                </div>
                {/* One table for all three sizes: Pokémon in fixed columns, the same number columns on the right. */}
                <table className="ts-table ts-core-table" data-size={size}>
                  <thead>
                    <tr>
                      <th>{six ? 'Team' : size === 'trios' ? 'Trio' : 'Pair'}</th>
                      <th className="num" title={six ? 'Times this exact six was entered' : 'Share of teams running it'}>{six ? 'Entries' : 'Usage'}</th>
                      <th className="num" title="Match win rate; a tie counts half">Win rate</th>
                      <th className="num" title={six ? 'Top-8 finishes' : "Win rate above its best member's own win rate"}>{six ? 'Top 8s' : 'Synergy'}</th>
                      {six && onLoadTeam && <th className="act" />}
                    </tr>
                  </thead>
                  <tbody>
                    {cores.length === 0 && (
                      <tr><td colSpan={5} className="dim small">
                        {six ? 'No six has been entered 3 times with 20+ matches in this window yet.' : 'Not enough games yet.'}
                      </td></tr>
                    )}
                    {cores.map((c) => (
                      <tr key={c.mons.join('+')}>
                        <td>
                          <div className="ts-core-grid">
                            {c.mons.map((id, i) => <Mon key={id} id={id} mons={mons[id] ? mons : { ...mons, [id]: { name: c.names?.[i] } }} onFocus={setFocus} size={24} />)}
                          </div>
                        </td>
                        <td className="num mono dim" title={six ? '' : `${c.teams} teams`}>{six ? c.teams : `${c.usage}%`}</td>
                        <td className={`num mono ${wrClass(c.win_rate)}`} title={`${c.games} matches`}>{pct(c.win_rate)}</td>
                        {six
                          ? <td className="num mono dim" title={c.best ? `Best finish: ${ordinal(c.best)} place` : ''}>{c.top8}</td>
                          : <td className={`num mono ${c.lift > 0 ? 'ok' : 'dim'}`}>{c.lift > 0 ? '+' : ''}{c.lift}</td>}
                        {six && onLoadTeam && (
                          <td className="act">
                            <button type="button" className="bm-add" title="Load this team into the builder, each Pokémon with its most common set"
                              onClick={() => onLoadTeam(c.mons)}>Load</button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="dim small">
                  {six ? 'The same six Pokémon entered at least 3 times with 20+ matches; sets can differ between entries. Ranked with few-match records pulled toward 50%.'
                    : 'Cores on at least 1% of teams.'}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
