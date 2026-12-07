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
  return (
    <div className="ts-focus">
      <div className="ts-focus-head">
        <Sprite id={id} size={56} />
        <div>
          <div className="ts-focus-name">{m.name}</div>
          <div className="ts-stats">
            <span title={`${m.teams} of ${data.teams} teams`}><b>{pct(m.usage)}</b> usage · #{m.rank}</span>
            <span title={`${m.games} matches; a tie counts half`}><b className={wrClass(m.win_rate)}>{pct(m.win_rate)}</b> win rate</span>
            <span title={`Share of its teams that finished top 8 (all teams: ${data.top_cut_base}%)`}>
              <b className={cut >= 2 ? 'ok' : cut <= -2 ? 'danger' : ''}>{pct(m.top_cut)}</b> top 8
            </span>
            <span>trend <Trend v={m.trend} /></span>
          </div>
          <div className="ts-sets small dim">
            {m.items.slice(0, 3).map(([n, s]) => `${n} ${s}%`).join(' · ')}
            {m.natures[0] && ` · ${m.natures[0][0]} ${m.natures[0][1]}%`}
          </div>
          <div className="ts-sets small dim">{m.moves.slice(0, 6).map(([n, s]) => `${n} ${s}%`).join(' · ')}</div>
        </div>
      </div>
      <div className="ts-cols">
        <div>
          <div className="fbtn-seg ts-seg">
            {[['best', 'Best teammates'], ['common', 'Most common']].map(([k, label]) => (
              <button key={k} type="button" className={`fbtn ${mateSort === k ? 'on' : ''}`} onClick={() => setMateSort(k)}>{label}</button>
            ))}
          </div>
          <Rows title="" rows={mateRows} mons={mons} onFocus={onFocus}
            cols={(r) => (<>
              <span className="mono dim" title="Share of its teams with this partner">{r.share}%</span>
              <span className={`mono ${wrClass(r.wr)}`} title={`Win rate together · ${r.games} matches`}>{pct(r.wr)}</span>
            </>)} />
        </div>
        <Rows title="Weak against" hint="Lowest win rate when its team faces a team with this Pokémon"
          rows={weak} mons={mons} onFocus={onFocus}
          cols={(r) => (<>
            <span className="mono dim" title="Matches">{r.games}</span>
            <span className={`mono ${wrClass(r.wr)}`}>{pct(r.wr)}</span>
          </>)} />
        <Rows title="Strong against" hint="Highest win rate when its team faces a team with this Pokémon"
          rows={strong} mons={mons} onFocus={onFocus}
          cols={(r) => (<>
            <span className="mono dim" title="Matches">{r.games}</span>
            <span className={`mono ${wrClass(r.wr)}`}>{pct(r.wr)}</span>
          </>)} />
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

export default function TournamentStats({ slots, activeId, onAdd }) {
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
  const cores = useMemo(() => {
    const rows = (data?.[coreSize] || []).filter((c) => c.usage >= 1);
    return [...rows].sort((a, b) => (coreSort === 'win' ? b.win_rate - a.win_rate
      : coreSort === 'lift' ? b.lift - a.lift : b.teams - a.teams)).slice(0, 12);
  }, [data, coreSize, coreSort]);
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
                <Rows title={`Suggested for your open slot${teamIds.length < 5 ? 's' : ''}`}
                  hint="Pokémon with the best win rate alongside the ones you've picked"
                  rows={ideas} mons={mons} onFocus={setFocus}
                  cols={(r) => (<>
                    <span className="mono dim" title={`Pairs with ${r.with} of your Pokémon, on ${r.share.toFixed(0)}% of their teams on average`}>×{r.with}</span>
                    <span className={`mono ${wrClass(r.wr)}`} title="Average win rate together (small samples pulled toward 50%)">{pct(r.wr)}</span>
                    <button type="button" className="bm-add" title="Add to the first open slot" onClick={() => onAdd(r.id)}>+ add</button>
                  </>)} />
              )}
              {teamIds.length >= 2 && (
                <Rows title="Your team struggles against" hint="Opposing Pokémon your picks lose to most, weighted by matches (3%+ usage)"
                  rows={threats.slice(0, 8)} mons={mons} onFocus={setFocus}
                  cols={(r) => (<>
                    <span className="mono dim" title="Its usage">{r.usage}%</span>
                    <span className={`mono ${wrClass(r.wr)}`} title={`Your picks' win rate into it · ${r.games} matches across ${r.n} of your Pokémon`}>{pct(r.wr)}</span>
                  </>)} />
              )}
              {teamIds.length >= 2 && (
                <Rows title="Your team does well against" hint="Opposing Pokémon your picks beat most (3%+ usage)"
                  rows={[...threats].reverse().slice(0, 8)} mons={mons} onFocus={setFocus}
                  cols={(r) => (<>
                    <span className="mono dim" title="Its usage">{r.usage}%</span>
                    <span className={`mono ${wrClass(r.wr)}`}>{pct(r.wr)}</span>
                  </>)} />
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
                <div className="row ts-core-ctl">
                  <div className="fbtn-seg">
                    {[['pairs', 'Pairs'], ['trios', 'Trios']].map(([k, label]) => (
                      <button key={k} type="button" className={`fbtn ${coreSize === k ? 'on' : ''}`} onClick={() => setCoreSize(k)}>{label}</button>
                    ))}
                  </div>
                  <div className="fbtn-seg">
                    {[['win', 'Best win rate'], ['common', 'Most common'], ['lift', 'Best synergy']].map(([k, label]) => (
                      <button key={k} type="button" className={`fbtn ${coreSort === k ? 'on' : ''}`} onClick={() => setCoreSort(k)}>{label}</button>
                    ))}
                  </div>
                </div>
                {cores.map((c) => (
                  <div key={c.mons.join('+')} className="ts-row ts-core">
                    <span className="ts-core-mons">
                      {c.mons.map((id) => <Mon key={id} id={id} mons={mons} onFocus={setFocus} size={24} />)}
                    </span>
                    <span className="mono dim" title={`${c.teams} teams`}>{c.usage}%</span>
                    <span className={`mono ${wrClass(c.win_rate)}`} title={`${c.games} matches`}>{pct(c.win_rate)}</span>
                    <span className={`mono small ${c.lift > 0 ? 'ok' : 'dim'}`} title="Win rate above its best member's own win rate">
                      {c.lift > 0 ? '+' : ''}{c.lift}
                    </span>
                  </div>
                ))}
                <div className="dim small">Cores on at least 1% of teams.</div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
