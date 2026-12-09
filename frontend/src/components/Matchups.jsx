import React, { useContext, useEffect, useMemo, useState } from 'react';
import { DataCtx } from '../App.jsx';
import { post, combatant, emptySlot } from '../api.js';
import { Sprite, TypeChip, ItemIcon, DamageBar, MovePill } from './shared.jsx';

// Threat Scan's "Matchups" mode: one of your Pokémon, or the whole team, against the
// common sets of the regulation's most used Pokémon (POST /api/matchup/matrix). Every
// damaging move is calculated both ways with both spreads, speed is compared, and each
// pairing is read as a one-on-one trade.
const VERDICT = {
  win: ['Favoured', 'You knock it out first'],
  even: ['Even', 'Same number of hits and a speed tie'],
  lose: ['Unfavoured', 'It knocks you out first'],
  neutral: ['No KO', 'Neither side knocks the other out within 4 hits'],
};
const POOLS = [['10', 'Top 10'], ['20', 'Top 20'], ['30', 'Top 30'], ['one', 'One Pokémon']];
const STAT_LABEL = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
const spreadText = (sp) => Object.entries(sp || {}).filter(([, v]) => v).map(([k, v]) => `${v} ${STAT_LABEL[k] || k}`).join(' / ') || 'no SP';

// The move that ends it soonest, then the one that hits hardest.
const bestLine = (lines) => [...(lines || [])].filter((l) => l.pct_range)
  .sort((a, b) => (a.hits || 9) - (b.hits || 9) || b.pct_range[1] - a.pct_range[1])[0] || null;

// "OHKO", "62% to OHKO", "2HKO", "5+ hits"...
export function koText(line) {
  if (!line) return 'no attack';
  if (line.varies) return 'power varies';
  if (line.pct_range[1] <= 0) return 'no effect';
  for (let n = 1; n <= 4; n++) {
    const c = line.ko[`${n}hko`] || 0;
    const label = n === 1 ? 'OHKO' : `${n}HKO`;
    if (c >= 100) return label;
    if (c > 0) return `${c}% to ${label}`;
  }
  return '5+ hits';
}
const speedWord = (d) => (d.first === 'you' ? 'You move first' : d.first === 'them' ? 'It moves first' : 'Speed tie');

function Lines({ title, lines, tone }) {
  return (
    <div className="mx-lines">
      <div className="ts-col-head">{title}</div>
      {lines.length === 0 && <div className="dim small">No damaging moves.</div>}
      <table className="mx-line-table">
        <tbody>
          {lines.map((l) => (
            <tr key={l.move}>
              <td><MovePill name={l.move} /></td>
              <td>{l.pct_range ? <DamageBar lo={l.pct_range[0]} hi={l.pct_range[1]} tone={tone} /> : <span className="dim small">—</span>}</td>
              <td className="mono small">{koText(l)}</td>
              <td className="dim small">
                {[l.eff != null && l.eff !== 1 && l.pct_range?.[1] > 0 ? `${l.eff}×` : '', l.spread ? 'spread' : '',
                  l.priority > 0 ? `priority +${l.priority}` : '', l.accuracy != null && l.accuracy < 100 ? `${l.accuracy}% acc` : '',
                  ...(l.notes || [])].filter(Boolean).join(' · ')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Detail({ opp, set, duel, member, onCalc }) {
  const status = set.moves.filter((m) => !duel.theirs.some((l) => l.move === m));
  return (
    <div className="mx-detail">
      <div className="mx-detail-head">
        <div>
          <b>{member.name}</b> <span className="dim">vs</span> <b>{opp.name}</b> <span className="dim">· {set.name}</span>
          <div className="dim small">
            {[set.item, set.ability, `${set.alignment} nature`, spreadText(set.spread)].filter(Boolean).join(' · ')}
            {set.spread_source === 'assumed' ? ' (spread assumed: the standard one for this nature)' : set.spread_source ? ` (spread from the ${set.spread_source})` : ''}
          </div>
          {status.length > 0 && <div className="dim small">Also carries: {status.join(', ')}</div>}
        </div>
        <button type="button" onClick={onCalc}>Open in Damage Calc →</button>
      </div>
      <div className="mx-detail-cols">
        <Lines title={`Your ${member.name} into ${opp.name}`} lines={duel.mine} tone="good" />
        <Lines title={`${opp.name} into your ${member.name}`} lines={duel.theirs} tone="bad" />
      </div>
      <div className="small">
        <b>{speedWord(duel)}</b> <span className="dim">· your Speed {duel.my_speed}, its Speed {duel.their_speed}</span>
        {(duel.weather !== 'none' || duel.terrain !== 'none') && (
          <span className="dim"> · calculated in {[duel.weather !== 'none' ? duel.weather : '', duel.terrain !== 'none' ? `${duel.terrain} terrain` : ''].filter(Boolean).join(' and ')}</span>
        )}
      </div>
      {duel.effects?.length > 0 && (
        <div className="small mx-effects">
          <span className="ts-col-head">On switching in</span>
          {duel.effects.map((e) => <span key={e} className="ts-chip">{e}</span>)}
        </div>
      )}
    </div>
  );
}

function OppCell({ opp }) {
  return (
    <div className="mon-cell">
      <Sprite id={opp.id} size={40} />
      <div>
        <div className="mon-cell-name">{opp.name} <span className="dim small mono">{opp.usage}%</span></div>
        <div className="mon-cell-types">{(opp.types || []).map((x) => <TypeChip key={x} t={x} />)}</div>
      </div>
    </div>
  );
}

function SetPick({ opp, idx, onPick, fixed }) {
  const s = opp.sets[idx];
  const label = (x) => `${x.name}${x.weight != null ? ` · ${Math.round(x.weight * 100)}%` : ''}`;
  return (
    <div className="set-cell">
      {s.item && <ItemIcon name={s.item} size={22} />}
      {opp.sets.length > 1 && !fixed ? (
        <select className="mx-set" value={idx} onChange={(e) => onPick(Number(e.target.value))} title="Which of its common sets to compare against">
          {opp.sets.map((x, i) => <option key={x.name} value={i}>{label(x)}</option>)}
        </select>
      ) : <span className="small">{label(s)}</span>}
      {s.spread_source === 'assumed' && <span className="dim small" title="Team sheets don't show SP: this is the standard spread for the nature">~SP</span>}
    </div>
  );
}

export default function Matchups({ team, build, buildPanel, sendToCalc }) {
  const { metaSets, regulation, pokemon } = useContext(DataCtx);
  const filled = team.filter((s) => s.pokemonId);
  const [scope, setScope] = useState('one');
  const [pool, setPool] = useState('20');
  const [oneId, setOneId] = useState('');
  const [field, setField] = useState({ trick_room: false, my_tailwind: false, their_tailwind: false, entry_effects: true });
  const [data, setData] = useState(null);
  const [slots, setSlots] = useState([]);      // the builds the current result was run with
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [setIdx, setSetIdx] = useState({});
  const [open, setOpen] = useState(null);      // "row key|member index"

  const ranked = useMemo(() => Object.entries(metaSets?.pokemon || {}).filter(([, e]) => e.sets?.length)
    .sort((a, b) => (b[1].usage || 0) - (a[1].usage || 0))
    .map(([id, e]) => ({ id, usage: e.usage, name: (pokemon || []).find((p) => p.id === id)?.name || e.name || id })), [metaSets, pokemon]);
  const mine = scope === 'team' ? filled : (build.pokemonId ? [build] : []);
  const ready = mine.length > 0 && (pool !== 'one' || oneId);

  const run = async (f = field) => {
    if (!ready) return;
    setBusy(true); setError(null);
    try {
      const r = await post('/matchup/matrix', {
        team: mine.map((s) => ({ pokemon: combatant(s), moves: s.moves.filter(Boolean) })),
        regulation, ...(pool === 'one' ? { opponents: [oneId] } : { top_n: Number(pool) }), ...f,
      });
      setData(r); setSlots(mine); setOpen(null);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  // A new regulation has a different pool: drop the old result.
  useEffect(() => { setData(null); setSetIdx({}); }, [regulation]);
  const toggle = (k) => { const f = { ...field, [k]: !field[k] }; setField(f); if (data) run(f); };

  // One opposing Pokémon: a row for each of its sets. A pool: one row each, with a set picker.
  const everySet = data?.opponents.length === 1;
  const rows = (data?.opponents || []).flatMap((opp) => {
    if (everySet) return opp.sets.map((set, idx) => ({ opp, idx, set, key: `${opp.id}#${idx}` }));
    const idx = Math.min(setIdx[opp.id] || 0, opp.sets.length - 1);
    return [{ opp, idx, set: opp.sets[idx], key: opp.id }];
  });
  const tally = (data?.members || []).map((_, i) => rows.reduce((t, r) => { t[r.set.vs[i].verdict] += 1; return t; }, { win: 0, even: 0, lose: 0, neutral: 0 }));
  const unanswered = rows.filter((r) => !r.set.vs.some((d) => d.verdict === 'win'));
  const single = data?.members.length === 1;
  const calc = (r, i) => sendToCalc({
    p1: { ...emptySlot(), ...slots[i] },
    p2: { ...emptySlot(), pokemonId: r.opp.id, displayName: r.opp.name, types: r.opp.types || [], spread: r.set.spread,
          alignment: r.set.alignment, ability: r.set.ability || '', item: r.set.item || '', stages: {}, status: null, hpPct: 100,
          moves: [...r.set.moves, '', '', '', ''].slice(0, 4) },
  });

  return (
    <>
      <div className="calc-grid">
        {buildPanel}
        <section className="panel">
          <h3 className="panel-title">Matchup settings</h3>
          <div className="segmented">
            <button className={scope === 'one' ? 'on' : ''} onClick={() => setScope('one')}>This Pokémon</button>
            <button className={scope === 'team' ? 'on' : ''} disabled={!filled.length}
              title={filled.length ? '' : 'Add Pokémon in the Team Builder first'} onClick={() => setScope('team')}>
              Whole team ({filled.length})
            </button>
          </div>
          <label>
            Against
            <div className="segmented">
              {POOLS.map(([k, label]) => <button key={k} className={pool === k ? 'on' : ''} onClick={() => setPool(k)}>{label}</button>)}
            </div>
          </label>
          {pool === 'one' && (
            <label>
              Opposing Pokémon
              <select value={oneId} onChange={(e) => setOneId(e.target.value)}>
                <option value="">(pick one…)</option>
                {ranked.map((p, i) => <option key={p.id} value={p.id}>#{i + 1} {p.name} · {p.usage}%</option>)}
              </select>
            </label>
          )}
          <div className="row toggles">
            {[['trick_room', 'Trick Room'], ['my_tailwind', 'Your Tailwind'], ['their_tailwind', 'Their Tailwind'],
              ['entry_effects', 'Switch-in effects', 'Intimidate (and Defiant, Competitive, Clear Body and the rest that answer it), Download, Fairy and Dark Aura, Unnerve and Cloud Nine, applied as if both Pokémon had just come in']].map(([k, label, tip]) => (
              <label key={k} className="toggle small" title={tip}><input type="checkbox" checked={field[k]} onChange={() => toggle(k)} /> {label}</label>
            ))}
          </div>
          <p className="dim small">
            Runs every damaging move both ways, your spread against each common set's spread
            ({metaSets?.info?.label || 'no meta sets for this regulation'}), and compares Speed.
            {scope === 'team' ? ' Uses the team in the Team Builder.' : ' Pick one of your team above or build a set on the left.'}
          </p>
          <button className="primary big" onClick={() => run()} disabled={busy || !ready}>
            {busy ? 'Calculating…' : scope === 'team' ? `Run team matchups (${filled.length})` : 'Run matchups'}
          </button>
          {!ranked.length && <p className="warn small">No common sets are recorded for Regulation {regulation}.</p>}
        </section>
      </div>

      {error && <div className="errors banner">{error}</div>}

      {data && (
        <section className="panel">
          <h3 className="panel-title">
            {single ? `${data.members[0].name}'s matchups` : 'Team matchups'}
            <span className="dim small"> · {everySet ? `${data.opponents[0].name}: ${rows.length} common set${rows.length === 1 ? '' : 's'}` : `${rows.length} Pokémon`} · {data.meta_label}</span>
          </h3>
          <div className="mx-summary">
            {data.members.map((m, i) => (
              <div key={`${m.id}-${i}`} className="mx-tally" title={`${m.name}: favoured into ${tally[i].win}, even with ${tally[i].even}, unfavoured into ${tally[i].lose}, no KO either way with ${tally[i].neutral}`}>
                <Sprite id={m.id} size={32} />
                <div>
                  <div className="small"><b>{m.name}</b></div>
                  <div className="mono small">
                    <span className="ok">{tally[i].win}</span> · <span className="warn">{tally[i].even}</span> · <span className="danger">{tally[i].lose}</span>
                    {tally[i].neutral > 0 && <span className="dim"> · {tally[i].neutral}</span>}
                  </div>
                </div>
              </div>
            ))}
            <div className="mx-legend dim small">
              <span className="ok">favoured</span> · <span className="warn">even</span> · <span className="danger">unfavoured</span> · no KO
            </div>
          </div>
          {!single && rows.length > 0 && (
            <p className="small">
              {unanswered.length === 0 ? <span className="ok">Every Pokémon here has at least one favoured answer on your team.</span>
                : <><b className="danger">No favoured answer for:</b> {unanswered.map((r) => r.opp.name).join(', ')}</>}
            </p>
          )}
          {rows.length === 0 && <p className="dim small">No common sets are recorded for that Pokémon in Regulation {regulation}.</p>}

          <div className="table-scroll">
            <table className={`pretty mx-table ${single ? 'mx-single' : ''}`}>
              <thead>
                {single ? (
                  <tr><th>#</th><th>Opponent</th><th>Set</th><th>Your best move</th><th>Its best move</th><th>Speed</th><th>Trade</th><th /></tr>
                ) : (
                  <tr>
                    <th>#</th><th>Opponent</th><th>Set</th>
                    {data.members.map((m, i) => (
                      <th key={`${m.id}-${i}`} className="th-mon"><Sprite id={m.id} size={36} title={m.name} /><div>{m.name}</div></th>
                    ))}
                    <th>Answers</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {rows.map((r, n) => {
                  const openIdx = open?.startsWith(`${r.key}|`) ? Number(open.split('|')[1]) : null;
                  const flip = (i) => setOpen(open === `${r.key}|${i}` ? null : `${r.key}|${i}`);
                  const d0 = r.set.vs[0];
                  const up0 = bestLine(d0.mine), dn0 = bestLine(d0.theirs);
                  return (
                    <React.Fragment key={r.key}>
                      <tr className={single ? `mx-row v-${d0.verdict}` : ''}>
                        <td className="mono dim">{n + 1}</td>
                        <td><OppCell opp={r.opp} /></td>
                        <td><SetPick opp={r.opp} idx={r.idx} fixed={everySet} onPick={(i) => setSetIdx({ ...setIdx, [r.opp.id]: i })} /></td>
                        {single ? (
                          <>
                            <td>{up0 ? <div className="mx-best"><MovePill name={up0.move} /><span className="mono small">{koText(up0)}</span><DamageBar lo={up0.pct_range[0]} hi={up0.pct_range[1]} tone="good" /></div> : <span className="dim small">no damaging move</span>}</td>
                            <td>{dn0 ? <div className="mx-best"><MovePill name={dn0.move} /><span className="mono small">{koText(dn0)}</span><DamageBar lo={dn0.pct_range[0]} hi={dn0.pct_range[1]} tone="bad" /></div> : <span className="dim small">no damaging move</span>}</td>
                            <td><span className={`chip ${d0.first === 'you' ? 'speed-ok' : d0.first === 'them' ? 'speed-bad' : 'speed-tie'}`} title={`Your Speed ${d0.my_speed}, its Speed ${d0.their_speed}`}>{speedWord(d0)}</span></td>
                            <td><span className={`mx-verdict v-${d0.verdict}`} title={VERDICT[d0.verdict][1]}>{VERDICT[d0.verdict][0]}</span></td>
                            <td className="row-actions">
                              <button onClick={() => flip(0)}>{openIdx === 0 ? 'Hide' : 'All moves'}</button>
                              <button onClick={() => calc(r, 0)}>→ Calc</button>
                            </td>
                          </>
                        ) : (
                          <>
                            {r.set.vs.map((d, i) => {
                              const up = bestLine(d.mine), dn = bestLine(d.theirs);
                              return (
                                <td key={i}>
                                  <button type="button" className={`mx-cell v-${d.verdict} ${openIdx === i ? 'open' : ''}`} onClick={() => flip(i)}
                                    title={`${VERDICT[d.verdict][0]}: ${VERDICT[d.verdict][1]}\nYou: ${up ? `${up.move} ${up.pct_range[0]}–${up.pct_range[1]}%` : 'no damaging move'}\nIt: ${dn ? `${dn.move} ${dn.pct_range[0]}–${dn.pct_range[1]}%` : 'no damaging move'}\n${speedWord(d)} (${d.my_speed} vs ${d.their_speed})${d.effects?.length ? `\n${d.effects.join('\n')}` : ''}\nClick for every move`}>
                                    <span><i className="mx-arrow">▲</i> {up ? koText(up) : '—'}</span>
                                    <span><i className="mx-arrow">▼</i> {dn ? koText(dn) : '—'}</span>
                                    <span className="mx-spd">{d.first === 'you' ? 'faster' : d.first === 'them' ? 'slower' : 'speed tie'}</span>
                                  </button>
                                </td>
                              );
                            })}
                            <td>
                              <div className="mx-answers">
                                {r.set.vs.map((d, i) => (d.verdict === 'win' ? <Sprite key={i} id={data.members[i].id} size={26} title={data.members[i].name} /> : null))}
                                {!r.set.vs.some((d) => d.verdict === 'win') && <span className="danger small">none</span>}
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                      {openIdx != null && r.set.vs[openIdx] && (
                        <tr className="mx-detail-row">
                          <td colSpan={single ? 8 : data.members.length + 4}>
                            <Detail opp={r.opp} set={r.set} duel={r.set.vs[openIdx]} member={data.members[openIdx]} onCalc={() => calc(r, openIdx)} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="dim small">
            Each pairing is read as a one-on-one trade: whoever needs fewer hits wins it, and Speed decides when the hits are equal.
            A KO in n hits counts once its chance reaches 50%. ▲ is your best move into it, ▼ its best move into you.
            Not counted: partners, Protect, switching, critical hits, secondary effects and accuracy. Spread moves include the doubles reduction,
            and a weather or terrain set by either Pokémon's ability is assumed to be up. With "Switch-in effects" on, Intimidate, Download,
            the auras, Unnerve and Cloud Nine are applied as if both had just come in; the detail view lists what was applied.
          </p>
        </section>
      )}
    </>
  );
}
