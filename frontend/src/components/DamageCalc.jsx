import React, { useContext, useEffect, useRef, useState } from 'react';
import { DataCtx } from '../App.jsx';
import { post, combatant, emptySlot, SETS_KEY, loadSets } from '../api.js';
import {
  TYPE_HEX, MoveSelect, PokemonPicker, ItemIcon, MovePill, Sprite, StatPointsEditor, TypeChip, AbilityNote, abilityTitle,
  useFullMon, useLearnset, HpBarFull, ItemPicker, CategoryIcon, MoveTags, FieldEffects
} from './shared.jsx';

const emptySide = () => ({ ...emptySlot(), hpPct: 100 });
const WEATHER_ABILITIES = { Drought: 'sun', Drizzle: 'rain',
  'Sand Stream': 'sand', 'Snow Warning': 'snow' };
const TERRAIN_ABILITIES = { 'Electric Surge': 'electric', 'Grassy Surge': 'grassy',
  'Misty Surge': 'misty', 'Psychic Surge': 'psychic' };
const WEATHER_LABELS = { sun: 'Sun', rain: 'Rain', sand: 'Sand', snow: 'Snow' };
const TERRAIN_LABELS = { electric: 'Electric Terrain', grassy: 'Grassy Terrain',
  misty: 'Misty Terrain', psychic: 'Psychic Terrain' };
const SIDE_FIELD = () => ({
  protect: false, helpingHand: false, reflect: false,
  lightScreen: false, auroraVeil: false, friendGuard: false, crit: false,
  singleTarget: false, battery: false, powerSpot: false, steelySpirit: false,
  charge: false, flashFire: false, flowerGift: false, commander: false, weaknessPolicy: false,
  tailwind: false, stealthRock: false, spikes: 0, leechSeed: false, saltCure: false,
  curse: false, binding: false, seaOfFire: false, aquaRing: false, ingrain: false,
});
const KIND_NOTE = {
  def: 'affects damage it takes', atk: 'affects damage it deals', both: 'affects damage it deals and takes',
  stat: 'changes its stat stages', speed: 'changes its Speed', eot: 'counted in the KO chances',
};
// Per-side field buttons. 'def' ones protect the side they're on (they change the
// damage that side takes); 'atk' ones boost that side's own attacks. Rows of two
// sit side by side, like the Nimbasa calc.
const SIDE_ROWS = [
  [['protect', 'Protect', 'def', 'Protected: only Piercing Drill gets through (at 1/4)']],
  [['helpingHand', 'Helping Hand', 'atk', 'Ally used Helping Hand: x1.5 power']],
  [['auroraVeil', 'Aurora Veil', 'def', 'Physical and special damage taken x2/3 in doubles (x1/2 singles)']],
  [['reflect', 'Reflect', 'def', 'Physical damage taken x2/3 in doubles (x1/2 singles)'],
   ['lightScreen', 'Light Screen', 'def', 'Special damage taken x2/3 in doubles (x1/2 singles)']],
  [['friendGuard', 'Friend Guard', 'def', "Ally's Friend Guard: damage taken x3/4"]],
  [['crit', 'Critical Hit', 'atk', "This side's attacks crit: x1.5, ignores bad stat stages and screens"]],
  [['singleTarget', 'Single Target', 'atk', 'Spread moves hit one target only: no x0.75 spread penalty']],
  [['battery', 'Battery', 'atk', "Ally's Battery: special moves x1.3"],
   ['powerSpot', 'Power Spot', 'atk', "Ally's Power Spot: all moves x1.3"]],
  [['steelySpirit', 'Steely Spirit', 'atk', "Ally's Steely Spirit: Steel moves x1.5"]],
  [['flashFire', 'Flash Fire Boost', 'atk', 'Flash Fire activated: Fire moves x1.5']],
  [['charge', 'Charge', 'atk', 'Used Charge: next Electric move x2']],
  [['flowerGift', 'Flower Gift', 'both', "Ally's Flower Gift in sun: Atk and Sp. Def x1.5"]],
  [['commander', 'Commander', 'stat', 'Commander: +2 to every stat (Dondozo with Tatsugiri inside)']],
  [['weaknessPolicy', 'Weakness Policy', 'stat', 'Weakness Policy activated: +2 Atk and Sp. Atk']],
  [['tailwind', 'Tailwind', 'speed', 'Tailwind: Speed x2 (shown next to its Speed stat)']],
];
// Damage over time / entry hazards on this side's Pokémon (Spikes has its own 0-3 row).
const RESIDUAL_ROWS = [
  [['stealthRock', 'Stealth Rock', 'eot', 'Takes Stealth Rock damage on entry (by Rock effectiveness)']],
  [['leechSeed', 'Leech Seed', 'eot', 'Loses 1/8 HP each turn'], ['saltCure', 'Salt Cure', 'eot', 'Loses 1/8 HP each turn (1/4 if Water or Steel)']],
  [['curse', 'Curse', 'eot', 'Loses 1/4 HP each turn'], ['binding', 'Binding', 'eot', 'Trapped: loses 1/8 HP each turn']],
  [['seaOfFire', 'Sea of Fire', 'eot', 'Loses 1/8 HP each turn (not Fire types)']],
  [['aquaRing', 'Aqua Ring', 'eot', 'Recovers 1/16 HP each turn'], ['ingrain', 'Ingrain', 'eot', 'Recovers 1/16 HP each turn']],
];
const SIDE_LABEL = Object.fromEntries([...SIDE_ROWS, ...RESIDUAL_ROWS].flat().map(([k, label]) => [k, label]));
const STAGE_KEYS = ['atk', 'def', 'spa', 'spd', 'spe'];

// The combatant the calc sends: Commander / Weakness Policy add their stages.
function combatantFor(side, sideField) {
  const c = combatant(side);
  const bonus = {};
  if (sideField?.commander) STAGE_KEYS.forEach((k) => { bonus[k] = (bonus[k] || 0) + 2; });
  if (sideField?.weaknessPolicy) ['atk', 'spa'].forEach((k) => { bonus[k] = (bonus[k] || 0) + 2; });
  if (!Object.keys(bonus).length) return c;
  const stages = { ...c.stages };
  for (const [k, v] of Object.entries(bonus)) stages[k] = Math.max(-6, Math.min(6, (stages[k] || 0) + v));
  return { ...c, stages };
}

const SPEED_ABILITIES = { 'Swift Swim': 'rain', Chlorophyll: 'sun', 'Sand Rush': 'sand', 'Slush Rush': 'snow' };
// In-battle Speed multiplier for the stat editor (Tailwind, Scarf, paralysis, weather abilities).
function speedModFor(side, sideField, field, ability) {
  let mult = 1;
  const why = [];
  const stage = (side.stages?.spe || 0) + (sideField?.commander ? 2 : 0);
  if (sideField?.commander && stage !== (side.stages?.spe || 0)) {
    const s = Math.max(-6, Math.min(6, stage));
    const base = Math.max(-6, Math.min(6, side.stages?.spe || 0));
    const f = (x) => (x >= 0 ? (2 + x) / 2 : 2 / (2 - x));
    mult *= f(s) / f(base); why.push('Commander +2');
  }
  if (sideField?.tailwind) { mult *= 2; why.push('Tailwind x2'); }
  if (side.item === 'Choice Scarf') { mult *= 1.5; why.push('Choice Scarf x1.5'); }
  if (SPEED_ABILITIES[ability] && SPEED_ABILITIES[ability] === field.weather) { mult *= 2; why.push(`${ability} x2`); }
  if (side.status === 'paralysis') { mult *= 0.5; why.push('paralysis x0.5'); }
  return { mult, why: why.join(', ') };
}

const TYPES = Object.keys(TYPE_HEX);
// Per-move controls under each move (Nimbasa style): BP, type, category, Crit, 2x BP.
function MoveOptions({ move, opts, onChange }) {
  const { moves: moveDb } = useContext(DataCtx) || {};
  const m = moveDb?.[move];
  if (!m || m.category === 'Status') return null;
  const set = (patch) => onChange({ ...opts, ...patch });
  return (
    <div className="move-opts">
      <input type="number" min={1} max={999} className="mono mo-bp" title="Base power (blank = the move's own)"
        placeholder={m.base_power || '?'} value={opts.bp || ''}
        onChange={(e) => set({ bp: Math.max(0, Math.min(999, Number(e.target.value) || 0)) || null })} />
      <select className="mo-type" title="Move type" value={opts.type || m.type}
        onChange={(e) => set({ type: e.target.value === m.type ? null : e.target.value })}>
        {TYPES.map((t) => <option key={t}>{t}</option>)}
      </select>
      <select className="mo-cat" title="Physical or special" value={opts.category || m.category}
        onChange={(e) => set({ category: e.target.value === m.category ? null : e.target.value })}>
        <option>Physical</option><option>Special</option>
      </select>
      <button type="button" className={`fbtn mo-btn ${opts.crit ? 'on' : ''}`} aria-pressed={!!opts.crit}
        title="This move lands a critical hit" onClick={() => set({ crit: !opts.crit })}>Crit</button>
      <button type="button" className={`fbtn mo-btn ${opts.double ? 'on' : ''}`} aria-pressed={!!opts.double}
        title="Double this move's base power (Stomping Tantrum after a miss, Payback, Avalanche ...)"
        onClick={() => set({ double: !opts.double })}>2x</button>
    </div>
  );
}

/* ---------------- roll readout: 16 numbers, KO-coded ---------------- */
function RollNumbers({ result }) {
  const maxHp = result.defender_hp;
  const curHp = result.defender_current_hp ?? maxHp;
  const chipped = curHp < maxHp;
  return (
    <div className="rollnums mono">
      {result.rolls.map((r, i) => {
        const pctMax = ((r / maxHp) * 100).toFixed(1);
        // KO color uses CURRENT HP (matches ko_chances); keep the tooltip in sync.
        const tip = chipped
          ? `${pctMax}% of max HP · ${((r / curHp) * 100).toFixed(1)}% of current HP`
          : `${pctMax}% of max HP`;
        return (
          <span key={i}
            className={r >= curHp ? 'roll-ko' : 'roll-live'}
            title={tip}>
            {r}{i < result.rolls.length - 1 ? ',' : ''}
          </span>
        );
      })}
    </div>
  );
}

/* ---------------- side panel ---------------- */
function SidePanel({ label, side, setSide, sets, onSaveSet, onDeleteSet, teamStrip,
  onAbility, opponent, attackField, sideNo, sideField, myCombatant, oppCombatant, speedModFn }) {
  const { mon, error: monError } = useFullMon(side.pokemonId);
  const learnset = useLearnset(side.pokemonId);
  const { alignments, metaSets, abilityInfo } = useContext(DataCtx);
  const metaEntries = Object.entries(metaSets?.pokemon || {});
  const [setName, setSetName] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState(null);
  const [bestOpen, setBestOpen] = useState(false);
  const [best, setBest] = useState(null);
  const [bestErr, setBestErr] = useState(null);
  const upd = (patch) => setSide({ ...side, ...patch });

  useEffect(() => {
    if (mon && mon.mega_stone && side.item !== mon.mega_stone)
      upd({ item: mon.mega_stone });
  }, [mon && mon.id]); // eslint-disable-line

  // Weather/terrain setters announce themselves so the field can follow.
  const resolvedAbility = side.ability || (mon && mon.abilities[0]) || '';
  useEffect(() => {
    if (resolvedAbility && onAbility) onAbility(resolvedAbility);
  }, [mon && mon.id, resolvedAbility]); // eslint-disable-line

  // Best moves vs the opposing Pokémon (opt-in; refreshes like the calc does).
  const oppId = opponent && opponent.pokemonId;
  const bestKey = JSON.stringify([
    side.pokemonId ? myCombatant : null,
    oppId ? oppCombatant : null, attackField]);
  useEffect(() => {
    if (!bestOpen || !side.pokemonId || !oppId) { setBest(null); return; }
    let live = true;
    const t = setTimeout(() => {
      post('/damage/best-moves', {
        attacker: myCombatant, defender: oppCombatant,
        field: attackField, top_n: 6,
      }).then((r) => { if (live) { setBest(r.moves); setBestErr(null); } })
        .catch((e) => { if (live) setBestErr(e.message); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [bestOpen, bestKey]); // eslint-disable-line

  // All sets, always visible — loading one switches this side to that Pokemon.
  const mySets = [...sets].sort((a, b) =>
    (a.displayName + a.name).localeCompare(b.displayName + b.name));

  const loadSet = (id) => {
    if (id.startsWith('meta|')) {
      const [, pid, idx] = id.split('|');
      const entry = metaSets.pokemon[pid];
      const s = entry?.sets[Number(idx)];
      if (!s) return;
      setSide({
        ...emptySide(), pokemonId: pid, displayName: entry.name,
        spread: s.spread, alignment: s.alignment,
        ability: s.ability || '', item: s.item || '',
        moves: [...s.moves, '', '', '', ''].slice(0, 4),
      });
      return;
    }
    const s = sets.find((x) => x.id === id);
    if (s) setSide({ ...emptySide(), ...s.state, pokemonId: s.pokemonId,
                     displayName: s.displayName, types: s.types, moves: s.moves });
  };

  const doImport = async () => {
    setErr(null);
    try {
      const r = await post('/team/import', { paste });
      const m = r.team[0];
      if (!m) throw new Error('no set found in paste');
      setSide({
        ...emptySide(),
        pokemonId: m.pokemon.pokemon_id,
        spread: m.pokemon.spread,
        alignment: m.pokemon.alignment,
        ability: m.pokemon.ability || '',
        item: m.pokemon.item || '',
        moves: [...m.moves, '', '', '', ''].slice(0, 4),
      });
      setShowImport(false); setPaste('');
    } catch (e) { setErr(e.message); }
  };

  const setMove = (i, name) => {
    const next = [...side.moves]; next[i] = name;
    const opts = [...(side.moveOpts || [{}, {}, {}, {}])]; opts[i] = {};   // a new move starts clean
    upd({ moves: next, moveOpts: opts });
  };
  const setMoveOpts = (i, o) => {
    const opts = [...(side.moveOpts || [{}, {}, {}, {}])]; opts[i] = o; upd({ moveOpts: opts });
  };

  // Fill a suggested move into the first empty slot (or replace the last).
  const addBestMove = (name) => {
    if (side.moves.includes(name)) return;
    const next = [...side.moves];
    const empty = next.findIndex((m) => !m);
    next[empty === -1 ? next.length - 1 : empty] = name;
    upd({ moves: next });
  };


  return (
    <section className={`panel side-panel side-${sideNo}`}>
      <h3 className="panel-title">{label}</h3>
      <ActiveOnSide sideField={sideField} />
      {teamStrip}
      <div className="row">
        <label style={{ flex: 2 }}>
          Pokémon
          <PokemonPicker value={side.pokemonId}
            onPick={(p) => setSide({ ...emptySide(), pokemonId: p.id,
                                     displayName: p.name, types: p.types })} />
        </label>
        <label>
          Saved set
          <select value="" onChange={(e) => e.target.value && loadSet(e.target.value)}>
            <option value="">{mySets.length || metaEntries.length ? '(load a set…)' : '(no saved sets)'}</option>
            {mySets.length > 0 && (
              <optgroup label="My sets">
                {mySets.map((s) => (
                  <option key={s.id} value={s.id}>{s.displayName} — {s.name}</option>
                ))}
              </optgroup>
            )}
            {metaEntries.some(([pid]) => !side.pokemonId || pid === side.pokemonId) && (
              <optgroup label={`Meta sets (${metaSets.info?.label || 'ladder'}${metaSets.info?.regulation ? ` · Reg ${metaSets.info.regulation}` : ''})`}>
                {metaEntries
                  .filter(([pid]) => !side.pokemonId || pid === side.pokemonId)
                  .flatMap(([pid, e]) => e.sets.map((s, i) => (
                    <option key={`${pid}-${i}`} value={`meta|${pid}|${i}`}>
                      {e.name} — {s.name} ({e.usage}%)
                    </option>
                  )))}
              </optgroup>
            )}
          </select>
        </label>
      </div>

      {mon && (
        <>
          <div className="row">
            <label>
              Ability
              <select value={side.ability} onChange={(e) => upd({ ability: e.target.value })}
                title={abilityTitle(abilityInfo, side.ability || mon.abilities[0])}>
                <option value="">{mon.abilities[0] ? `${mon.abilities[0]} (default)` : '—'}</option>
                {mon.abilities.map((a) => <option key={a} value={a} title={abilityTitle(abilityInfo, a)}>{a}</option>)}
              </select>
              <AbilityNote name={side.ability || mon.abilities[0]} />
            </label>
            <label>
              Item
              {mon.mega_stone ? (
                <div className="locked-item small">{mon.mega_stone}</div>
              ) : (
                <ItemPicker value={side.item} onChange={(item) => upd({ item })} mon={mon} />
              )}
            </label>
            <label>
              Alignment
              <select value={side.alignment} onChange={(e) => upd({ alignment: e.target.value })}>
                {Object.keys(alignments).map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          </div>
          <HpBarFull baseStats={mon.base} spread={side.spread}
            alignment={side.alignment} pct={side.hpPct}
            onChange={(v) => upd({ hpPct: v })} />
          <StatPointsEditor baseStats={mon.base} spread={side.spread}
            alignment={side.alignment} onChange={(spread) => upd({ spread })}
            stages={side.stages} speedMod={speedModFn && speedModFn(resolvedAbility)}
            onStage={(k, v) => upd({ stages: { ...side.stages, [k]: v } })} />
          <div className="row battle-state">
            <label>
              Status
              <select value={side.status || ''} onChange={(e) => upd({ status: e.target.value || null })}>
                <option value="">Healthy</option>
                <option value="burn">Burned</option>
                <option value="paralysis">Paralyzed</option>
              </select>
            </label>
            <label title="Weight in kg (Low Kick, Grass Knot, Heavy Slam, Heat Crash). Blank = the Pokédex weight">
              Weight (kg)
              <input type="number" min={0.1} step={0.1} className="mono" placeholder={mon.weight_kg ?? '?'}
                value={side.weightKg ?? ''}
                onChange={(e) => upd({ weightKg: Number(e.target.value) > 0 ? Number(e.target.value) : null })} />
            </label>
            {side.item === 'Metronome' && (
              <label title="Metronome: x1.2 per consecutive use of the same move, up to x2 from the 5th repeat">
                Consecutive uses
                <input type="number" min={0} max={5} value={side.moveStreak || 0}
                  onChange={(e) => upd({ moveStreak: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })} />
              </label>
            )}
          </div>
          <div className="calc-moves">
            {side.moves.map((m, i) => (
              <div key={i} className="calc-move-row">
                <MoveSelect moves={learnset} value={m} onChange={(v) => setMove(i, v)} />
                {m && <MoveOptions move={m} opts={side.moveOpts?.[i] || {}} onChange={(o) => setMoveOpts(i, o)} />}
              </div>
            ))}
          </div>
          {oppId && (
            <button className="best-moves-toggle"
              onClick={() => setBestOpen((o) => !o)}>
              {bestOpen ? '▾' : '▸'} Best moves vs {opponent.displayName || 'opponent'}
            </button>
          )}
          {bestOpen && oppId && (
            <div className="best-moves">
              {bestErr && <div className="dim small">Couldn't rank moves ({bestErr})</div>}
              {!best && !bestErr && <div className="dim small">Ranking…</div>}
              {best && best.length === 0 && (
                <div className="dim small">No damaging move hits this target.</div>
              )}
              {best && best.map((bm) => {
                const used = side.moves.includes(bm.move);
                return (
                  <div key={bm.move} className="best-move-row">
                    <TypeChip t={bm.type} />
                    <span className="bm-name">{bm.move}</span>
                    <span className="mono bm-pct">{bm.pct_range[0]}–{bm.pct_range[1]}%</span>
                    {bm.ohko_chance >= 100 ? <span className="chip ko">OHKO</span>
                      : bm.ohko_chance > 0
                        ? <span className="chip">{bm.ohko_chance}% OHKO</span>
                      : bm.guaranteed_2hko ? <span className="chip">2HKO</span> : null}
                    {bm.recharge && (
                      <span className="dim small" title="Forces a recharge turn">recharge</span>
                    )}
                    <button className="bm-add" disabled={used}
                      title={used ? 'Already in moveset' : 'Add to moveset'}
                      onClick={() => addBestMove(bm.move)}>
                      {used ? '✓' : '+ use'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="row set-actions">
            <input placeholder="Set name…" value={setName}
              onChange={(e) => setSetName(e.target.value)} />
            <button disabled={!setName.trim()}
              onClick={() => { onSaveSet(setName.trim(), side, mon); setSetName(''); }}>
              Save set
            </button>
            <button onClick={() => setShowImport(!showImport)}>Import</button>
          </div>
          {sets.some((s) => s.pokemonId === side.pokemonId) && (
            <div className="set-chips">
              {sets.filter((s) => s.pokemonId === side.pokemonId).map((s) => (
                <span key={s.id} className="chip">
                  {s.name}
                  <button className="chip-x" onClick={() => onDeleteSet(s.id)}>×</button>
                </span>
              ))}
            </div>
          )}
        </>
      )}
      {showImport && (
        <div className="paste-box">
          <textarea rows={8} value={paste} onChange={(e) => setPaste(e.target.value)}
            placeholder={'Kingambit @ Chople Berry\nAbility: Defiant\nEVs: 32 HP / 32 Atk / 2 SpD\nAdamant Nature\n- Kowtow Cleave\n- Sucker Punch\n- Iron Head\n- Protect'} />
          <button className="primary" onClick={doImport} disabled={!paste.trim()}>
            Import into this side
          </button>
        </div>
      )}
      {monError && (
        <div className="errors banner">
          Couldn't load this Pokémon ({monError}) — is the backend running?
        </div>
      )}
      {err && <div className="errors banner">{err}</div>}
    </section>
  );
}

/* ---------------- field panel ---------------- */
// The effects switched on for one side, shown on that Pokémon's panel in its side colour.
function ActiveOnSide({ sideField }) {
  const on = Object.keys(SIDE_LABEL).filter((k) => sideField?.[k]);
  if (sideField?.spikes) on.push('spikes');
  if (!on.length) return null;
  return (
    <div className="side-active">
      {on.map((k) => (
        <span key={k} className="side-chip">
          {k === 'spikes' ? `Spikes ×${sideField.spikes}` : SIDE_LABEL[k]}
        </span>
      ))}
    </div>
  );
}

function FieldBtn({ on, onClick, title, children, sideNo }) {
  return (
    <button type="button" className={`fbtn ${on ? 'on' : ''} ${sideNo ? `fbtn-s${sideNo}` : ''}`}
      aria-pressed={!!on} title={title} onClick={onClick}>
      {children}
    </button>
  );
}

function SideColumn({ side, setSide, sideNo, name }) {
  const who = name || `Pokémon ${sideNo}`;
  const renderRow = (row) => (
    <div key={row[0][0]} className="fbtn-row">
      {row.map(([k, label, kind, tip]) => (
        <FieldBtn key={k} on={side[k]} sideNo={sideNo}
          title={`${who}'s side: ${tip} (${KIND_NOTE[kind]})`}
          onClick={() => setSide((s) => ({ ...s, [k]: !s[k] }))}>
          {label}
        </FieldBtn>
      ))}
    </div>
  );
  return (
    <div className={`field-side field-side-${sideNo}`}>
      <div className="field-side-head">{sideNo === 1 ? '◀ ' : ''}{who}{sideNo === 2 ? ' ▶' : ''}</div>
      {SIDE_ROWS.map((row) => renderRow(row))}
      <div className="field-side-sub">Hazards &amp; over time</div>
      {renderRow(RESIDUAL_ROWS[0])}
      <div className="fbtn-row fbtn-seg-row" role="group" aria-label="Spikes layers">
        <span className="spikes-label">Spikes</span>
        {[0, 1, 2, 3].map((n) => (
          <FieldBtn key={n} on={(side.spikes || 0) === n} sideNo={n ? sideNo : 0}
            title={`${who}'s side: ${n ? `${n} layer${n > 1 ? 's' : ''} of Spikes on entry` : 'no Spikes'} (${KIND_NOTE.eot})`}
            onClick={() => setSide((s) => ({ ...s, spikes: n }))}>
            {n}
          </FieldBtn>
        ))}
      </div>
      {RESIDUAL_ROWS.slice(1).map((row) => renderRow(row))}
    </div>
  );
}

function FieldPanel({ field, setField, left, setLeft, right, setRight, names }) {
  const seg = (key, opts) => (
    <div className="fbtn-seg" role="group">
      {opts.map(([v, label]) => (
        <FieldBtn key={v} on={field[key] === v} onClick={() => setField((f) => ({ ...f, [key]: v }))}>
          {label}
        </FieldBtn>
      ))}
    </div>
  );
  return (
    <section className="panel field-panel">
      <h3 className="panel-title">Field</h3>
      {seg('mode', [['Singles', 'Singles'], ['Doubles', 'Doubles']])}
      {seg('terrain', [['none', 'None'], ['electric', 'Electric'], ['grassy', 'Grassy'], ['misty', 'Misty'], ['psychic', 'Psychic']])}
      {seg('weather', [['none', 'None'], ['sun', 'Sun'], ['rain', 'Rain'], ['sand', 'Sand'], ['snow', 'Snow']])}
      <div className="fbtn-row center">
        {[['fairyAura', 'Fairy Aura', 'Fairy moves x1.33'], ['darkAura', 'Dark Aura', 'Dark moves x1.33'],
          ['auraBreak', 'Aura Break', 'Fairy and Dark Aura weaken those moves instead (x0.75)'],
          ['gravity', 'Gravity', 'Grounds everyone: Ground moves hit Flying types and Levitate'],
          ['neutralizingGas', 'Neutralizing Gas', 'Every ability is suppressed']].map(([k, label, tip]) => (
          <FieldBtn key={k} on={field[k]} title={`Both sides: ${tip}`}
            onClick={() => setField((f) => ({ ...f, [k]: !f[k] }))}>{label}</FieldBtn>
        ))}
      </div>
      <div className="fbtn-row center">
        {[['tabletsOfRuin', 'Tablets of Ruin (-Atk)', 'Attack x0.75'], ['vesselOfRuin', 'Vessel of Ruin (-SpA)', 'Sp. Atk x0.75'],
          ['swordOfRuin', 'Sword of Ruin (-Def)', 'Defense x0.75'], ['beadsOfRuin', 'Beads of Ruin (-SpD)', 'Sp. Def x0.75']].map(([k, label, tip]) => (
          <FieldBtn key={k} on={field[k]} title={`Everyone but the ability's holder: ${tip}`}
            onClick={() => setField((f) => ({ ...f, [k]: !f[k] }))}>{label}</FieldBtn>
        ))}
      </div>
      <FieldEffects kind="weather" k={field.weather} className="small dim" />
      <FieldEffects kind="terrain" k={field.terrain} className="small dim" />
      <hr className="field-rule" />
      <div className="field-sides">
        <SideColumn side={left} setSide={setLeft} sideNo={1} name={names[0]} />
        <SideColumn side={right} setSide={setRight} sideNo={2} name={names[1]} />
      </div>
    </section>
  );
}

/* ---------------- custom set library (middle column) ---------------- */
function CustomSets({ sets, onSave, onDelete }) {
  const { pokemon } = useContext(DataCtx);
  const [name, setName] = useState('');
  const [paste, setPaste] = useState('');
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const save = async () => {
    setErr(null); setMsg(null);
    try {
      const r = await post('/team/import', { paste });
      const m = r.team[0];
      if (!m) throw new Error('no set found in paste');
      const info = pokemon.find((p) => p.id === m.pokemon.pokemon_id);
      const side = {
        ...emptySide(),
        pokemonId: m.pokemon.pokemon_id,
        spread: m.pokemon.spread,
        alignment: m.pokemon.alignment,
        ability: m.pokemon.ability || '',
        item: m.pokemon.item || '',
        moves: [...m.moves, '', '', '', ''].slice(0, 4),
      };
      const label = name.trim() || 'Custom set';
      onSave(label, side, { name: info?.name || m.pokemon.pokemon_id,
                            types: info?.types || [] });
      setMsg(`Saved: ${info?.name || m.pokemon.pokemon_id} — ${label}`);
      setName('');
      setPaste('');
    } catch (e) { setErr(e.message); }
  };

  return (
    <section className="panel field-panel">
      <h3 className="panel-title">Custom sets</h3>
      <input placeholder="Set name (e.g. Bulky Chople)" value={name}
        onChange={(e) => setName(e.target.value)} style={{ width: '100%' }} />
      <textarea rows={8} value={paste} onChange={(e) => setPaste(e.target.value)}
        style={{ width: '100%', fontFamily: 'var(--mono)', fontSize: 12 }}
        placeholder={'Kingambit @ Chople Berry\nAbility: Defiant\nEVs: 32 HP / 32 Atk / 2 SpD\nAdamant Nature\n- Kowtow Cleave\n- Sucker Punch\n- Iron Head\n- Protect'} />
      <button className="primary" style={{ width: '100%' }}
        onClick={save} disabled={!paste.trim()}>
        Save to set library
      </button>
      {msg && <div className="ok small">{msg}</div>}
      {err && <div className="errors banner">{err}</div>}
      <button onClick={() => setShowAll(!showAll)} style={{ width: '100%' }}>
        {showAll ? 'Hide' : 'Manage'} saved sets ({sets.length})
      </button>
      {showAll && (
        <ul className="set-manage">
          {sets.length === 0 && <li className="dim small">Nothing saved yet.</li>}
          {sets.map((s) => (
            <li key={s.id}>
              <Sprite id={s.pokemonId} size={26} />
              <span className="small">{s.displayName} — {s.name}</span>
              <button className="chip-x" onClick={() => onDelete(s.id)}>×</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- move list (top of page, per side) ---------------- */
// Who is attacking: sprite, name, types, item and ability above its move list.
function Identity({ side, sideNo, fallback }) {
  const { pokemon } = useContext(DataCtx) || {};
  if (!side.pokemonId) return <div className={`calc-id side-${sideNo} empty`}><span className="dim">{fallback}</span></div>;
  const info = (pokemon || []).find((p) => p.id === side.pokemonId);
  const types = side.types?.length ? side.types : (info?.types || []);
  const item = side.item || info?.mega_stone || '';
  return (
    <div className={`calc-id side-${sideNo}`}>
      <Sprite id={side.pokemonId} size={72} />
      <div className="calc-id-text">
        <div className="calc-id-name">{side.displayName || info?.name || side.pokemonId}</div>
        <div className="calc-id-types">{types.map((t) => <TypeChip key={t} t={t} />)}</div>
        <div className="calc-id-meta small">
          {item ? <span className="calc-id-item"><ItemIcon name={item} size={18} /> {item}</span> : <span className="dim">no item</span>}
          <span className="dim">{side.ability || info?.abilities?.[0] || ''}</span>
          <span className="dim">{side.alignment}</span>
        </div>
      </div>
    </div>
  );
}

function MoveList({ sideKey, side, results, selected, setSelected }) {
  const { moves: moveDb } = useContext(DataCtx) || {};
  const sideNo = sideKey === 'p1' ? 1 : 2;
  return (
    <div className={`movelist side-${sideNo}`}>
      <Identity side={side} sideNo={sideNo} fallback={`Pokémon ${sideNo}`} />
      {side.moves.map((m, i) => {
        const r = results[`${sideKey}-${i}`];
        if (!m) return <div key={i} className="movelist-row empty dim">(no move)</div>;
        const info = moveDb?.[m];
        const status = r?.category === 'Status' || info?.category === 'Status';
        return (
          <button key={i}
            className={`movelist-row ${selected === `${sideKey}-${i}` ? 'on' : ''}`}
            style={{ '--mt': TYPE_HEX[r?.type || info?.type] || 'var(--border)' }}
            onClick={() => setSelected(`${sideKey}-${i}`)}>
            <span className="movelist-name">
              <CategoryIcon category={info?.category} /> <b>{m}</b>
              <MoveTags m={info} compact showCategory={false} showAccuracy />
            </span>
            <span className="movelist-pct">
              {!r ? <span className="dim">…</span> : status ? <span className="dim">status</span> : (
                <>
                  {/* Plain numbers: green when your move always KOs (red when theirs does), amber when it might. */}
                  <span className={`mono dmg-num ${r.ko_chances?.['1hko'] === 100 ? (sideNo === 1 ? 'kills' : 'kills-me') : r.ko_chances?.['1hko'] > 0 ? 'may-kill' : ''}`}>
                    {r.pct_range[0]} – {r.pct_range[1]}%
                  </span>
                  {r.ko_chances?.['1hko'] > 0 && (
                    <span className={`ko-tag ${r.ko_chances['1hko'] === 100 ? (sideNo === 1 ? 'kills' : 'kills-me') : 'may-kill'}`}>
                      {r.ko_chances['1hko'] === 100 ? 'OHKO' : `${r.ko_chances['1hko']}% to OHKO`}
                    </span>
                  )}
                </>
              )}
              {r?.recoil && (
                <span className="recoil mono" title="HP the attacker loses (recoil, Steel Beam, Life Orb)">
                  {r.recoil.pct[0]}–{r.recoil.pct[1]}% recoil
                </span>
              )}
              {r?.drain && (
                <span className="drain mono" title="HP the attacker recovers">
                  +{r.drain.pct[0]}–{r.drain.pct[1]}%
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// The defender's HP after the selected hit: what is certainly left, and what might be.
function HpAfter({ result, attacker, defender }) {
  const max = result.defender_hp || 1;
  const cur = result.defender_current_hp ?? max;
  const [lo, hi] = result.damage_range;
  const leftMin = Math.max(0, cur - hi), leftMax = Math.max(0, cur - lo);
  const pct = (v) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  const tone = leftMax === 0 ? 'ko' : leftMin === 0 ? 'maybe' : leftMax / max <= 0.5 ? 'mid' : 'ok';
  return (
    <div className="hp-after">
      <div className="hp-after-mon"><Sprite id={attacker.pokemonId} size={56} /><span className="small">{attacker.displayName}</span></div>
      <div className="hp-after-mid">
        <div className="hp-after-move">
          <MovePill name={result.move} />
          <span className="dim small">{defender.displayName}'s HP after this hit</span>
        </div>
        <div className={`hp-after-track tone-${tone}`} title={`${defender.displayName}: ${leftMin}–${leftMax} of ${max} HP left`}>
          <span className="hp-after-cur" style={{ width: pct(cur) }} />
          <span className="hp-after-max" style={{ width: pct(leftMax) }} />
          <span className="hp-after-min" style={{ width: pct(leftMin) }} />
        </div>
        <div className="small mono hp-after-text">
          {leftMax === 0 ? 'Always knocked out'
            : leftMin === 0 ? `Knocked out on a high roll, otherwise up to ${leftMax} / ${max} HP left (${Math.round((leftMax / max) * 100)}%)`
              : `${leftMin}–${leftMax} / ${max} HP left (${Math.round((leftMin / max) * 100)}–${Math.round((leftMax / max) * 100)}%)`}
          <span className="hp-after-legend">
            <i className="lg-min" /> always left <i className="lg-max" /> left on a low roll <i className="lg-gone" /> removed
          </span>
        </div>
      </div>
      <div className="hp-after-mon"><Sprite id={defender.pokemonId} size={56} /><span className="small">{defender.displayName}</span></div>
    </div>
  );
}

/* ---------------- main ---------------- */
export default function DamageCalc({ team, preset, onPresetConsumed }) {
  const { oppTeam } = useContext(DataCtx);   // Team Builder -> Opponent team
  const [p1, setP1] = useState(emptySide());
  const [p2, setP2] = useState(emptySide());
  const [field, setField] = useState({ mode: 'Doubles', weather: 'none',
    terrain: 'none', gravity: false, fairyAura: false, darkAura: false, auraBreak: false,
    neutralizingGas: false, tabletsOfRuin: false, vesselOfRuin: false, swordOfRuin: false,
    beadsOfRuin: false });
  const [copied, setCopied] = useState(false);
  const [s1, setS1] = useState(SIDE_FIELD());
  const [s2, setS2] = useState(SIDE_FIELD());
  const [results, setResults] = useState({});
  const [selected, setSelected] = useState(null);
  const [sets, setSets] = useState(loadSets);
  const [fieldNote, setFieldNote] = useState(null);  // transient "ability set the field" bubble
  const fieldRef = useRef(field);
  const noteTimer = useRef(null);
  const seq = useRef(0);
  useEffect(() => { fieldRef.current = field; }, [field]);

  useEffect(() => {
    if (!preset) return;
    if (preset.p1) setP1({ ...emptySide(), ...preset.p1 });
    if (preset.p2) setP2({ ...emptySide(), ...preset.p2 });
    onPresetConsumed && onPresetConsumed();
  }, [preset]); // eslint-disable-line

  const persistSets = (next) => {
    setSets(next);
    localStorage.setItem(SETS_KEY, JSON.stringify(next));
  };
  const saveSet = (name, side, mon) => persistSets([...sets, {
    id: `${Date.now()}`, name, pokemonId: side.pokemonId,
    displayName: mon.name, types: mon.types,
    state: { spread: side.spread, alignment: side.alignment, ability: side.ability,
             item: side.item, status: side.status, stages: side.stages, hpPct: side.hpPct },
    moves: side.moves,
  }]);
  const deleteSet = (id) => persistSets(sets.filter((s) => s.id !== id));

  const buildField = (atkSide, defSide) => ({
    weather: field.weather, terrain: field.terrain,
    is_doubles: field.mode === 'Doubles',
    gravity: field.gravity, fairy_aura: field.fairyAura, dark_aura: field.darkAura,
    is_crit: atkSide.crit, helping_hand: atkSide.helpingHand,
    is_spread: atkSide.singleTarget ? false : null,
    battery: atkSide.battery, power_spot: atkSide.powerSpot, steely_spirit: atkSide.steelySpirit,
    charge: atkSide.charge, flash_fire: atkSide.flashFire,
    reflect: defSide.reflect, light_screen: defSide.lightScreen,
    aurora_veil: defSide.auroraVeil, friend_guard: defSide.friendGuard,
    defender_protected: defSide.protect,
    flower_gift_attacker: atkSide.flowerGift, flower_gift_defender: defSide.flowerGift,
    aura_break: field.auraBreak, neutralizing_gas: field.neutralizingGas,
    tablets_of_ruin: field.tabletsOfRuin, vessel_of_ruin: field.vesselOfRuin,
    sword_of_ruin: field.swordOfRuin, beads_of_ruin: field.beadsOfRuin,
    stealth_rock: defSide.stealthRock, spikes: defSide.spikes || 0, leech_seed: defSide.leechSeed,
    salt_cure: defSide.saltCure, curse: defSide.curse, binding: defSide.binding,
    sea_of_fire: defSide.seaOfFire, aqua_ring: defSide.aquaRing, ingrain: defSide.ingrain,
  });
  const c1 = p1.pokemonId ? combatantFor(p1, s1) : null;
  const c2 = p2.pokemonId ? combatantFor(p2, s2) : null;

  const calcKey = JSON.stringify([c1, c2, p1.moves, p2.moves, p1.moveOpts, p2.moveOpts, field, s1, s2]);
  useEffect(() => {
    if (!p1.pokemonId || !p2.pokemonId) { setResults({}); return; }
    const mySeq = ++seq.current;
    const t = setTimeout(async () => {
      const out = {};
      const jobs = [];
      const fire = (key, attacker, defender, move, f, o = {}) =>
        jobs.push(post('/damage', {
          attacker, defender, move, field: { ...f, is_crit: f.is_crit || !!o.crit },
          bp_override: o.bp || null, type_override: o.type || null,
          category_override: o.category || null, double_bp: !!o.double,
        }).then((r) => { out[key] = r; }).catch(() => {}));
      p1.moves.forEach((m, i) => m &&
        fire(`p1-${i}`, c1, c2, m, buildField(s1, s2), p1.moveOpts?.[i]));
      p2.moves.forEach((m, i) => m &&
        fire(`p2-${i}`, c2, c1, m, buildField(s2, s1), p2.moveOpts?.[i]));
      await Promise.all(jobs);
      if (seq.current !== mySeq) return;
      setResults(out);
      setSelected((sel) => (sel && out[sel] ? sel : Object.keys(out)[0] || null));
    }, 350);
    return () => clearTimeout(t);
  }, [calcKey]); // eslint-disable-line

  const sel = selected && results[selected];
  const copyText = (text) => {
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 1500); };
    try { navigator.clipboard.writeText(text).then(done, () => {}); } catch { /* no clipboard */ }
  };

  const onAbility = (ability) => {
    const cur = fieldRef.current;
    let next = cur;
    const changes = [];
    const w = WEATHER_ABILITIES[ability];
    if (w && cur.weather !== w) {
      next = { ...next, weather: w };
      changes.push(WEATHER_LABELS[w]);
    }
    const t = TERRAIN_ABILITIES[ability];
    if (t && cur.terrain !== t) {
      next = { ...next, terrain: t };
      changes.push(TERRAIN_LABELS[t]);
    }
    if (next === cur) return;          // ability isn't a setter, or field already matches
    fieldRef.current = next;
    setField(next);
    setFieldNote(`${ability} set the field to ${changes.join(' + ')}`);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setFieldNote(null), 4000);
  };

  const teamStrip = (
    <div className="team-strip">
      {team.map((slot, i) => (
        <button key={i} className="team-strip-btn" disabled={!slot.pokemonId}
          title={slot.displayName || `Slot ${i + 1}`}
          onClick={() => setP1({ ...emptySide(), ...slot, hpPct: 100 })}>
          {slot.pokemonId ? <Sprite id={slot.pokemonId} size={34} />
            : <span className="dim">{i + 1}</span>}
        </button>
      ))}
    </div>
  );

  // The opponent team's six as a strip for Pokémon 2, mirroring your team's strip on Pokémon 1.
  const oppStrip = oppTeam?.some((s) => s.pokemonId) ? (
    <div className="team-strip" title="Opponent team (Team Builder → Opponent team): click to load that set">
      {oppTeam.map((slot, i) => (
        <button key={i} className="team-strip-btn opp" disabled={!slot.pokemonId}
          title={slot.pokemonId
            ? `${slot.nickname ? `${slot.nickname} · ` : ''}${slot.displayName || slot.pokemonId}${slot.item ? ` @ ${slot.item}` : ''}`
            : `Slot ${i + 1}`}
          onClick={() => setP2({ ...emptySide(), ...slot, hpPct: 100 })}>
          {slot.pokemonId ? <Sprite id={slot.pokemonId} size={34} />
            : <span className="dim">{i + 1}</span>}
        </button>
      ))}
    </div>
  ) : null;

  return (
    <div className="page calc-page">
      <section className="panel results-top">
        <div className="movelists">
          <MoveList sideKey="p1" side={p1} results={results} selected={selected} setSelected={setSelected} />
          <div className="calc-vs" aria-hidden="true">VS</div>
          <MoveList sideKey="p2" side={p2} results={results} selected={selected} setSelected={setSelected} />
        </div>
        {sel ? (
          <div className="sel-result">
            {sel.category !== 'Status' && p1.pokemonId && p2.pokemonId && (
              <HpAfter result={sel} attacker={selected.startsWith('p1') ? p1 : p2} defender={selected.startsWith('p1') ? p2 : p1} />
            )}
            <p className="description mono copyable" role="button" tabIndex={0}
              title="Click to copy the result"
              onClick={() => copyText(sel.description)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), copyText(sel.description))}>
              {sel.description}
              <span className={`copied ${copied ? 'show' : ''}`}>{copied ? 'Copied!' : 'Click to copy'}</span>
            </p>
            <RollNumbers result={sel} />
            <div className="result-line">
              <span className="ko-chips">
                {Object.entries(sel.ko_chances).filter(([, v]) => v > 0).map(([k, v]) => (
                  <span key={k} className={`chip ${v === 100 ? 'ko' : ''}`}>
                    {k.toUpperCase()} {v}%
                  </span>
                ))}
              </span>
            </div>
            {sel.notes.length > 0 && (
              <ul className="notes">{sel.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            )}
          </div>
        ) : (
          <p className="dim">Pick both Pokémon and at least one move — results appear here.</p>
        )}
      </section>

      <div className="calc3">
        <SidePanel label="Pokémon 1" side={p1} setSide={setP1} sets={sets}
          onSaveSet={saveSet} onDeleteSet={deleteSet} teamStrip={teamStrip}
          onAbility={onAbility} opponent={p2} attackField={buildField(s1, s2)}
          sideNo={1} sideField={s1} myCombatant={c1} oppCombatant={c2}
          speedModFn={(a) => speedModFor(p1, s1, field, a)} />
        <div className="calc-middle">
          {fieldNote && (
            <div className="field-note" role="status" aria-live="polite">
              {fieldNote}
            </div>
          )}
          <FieldPanel field={field} setField={setField}
            left={s1} setLeft={setS1} right={s2} setRight={setS2}
            names={[p1.displayName, p2.displayName]} />
          <CustomSets sets={sets} onSave={saveSet} onDelete={deleteSet} />
        </div>
        <SidePanel label="Pokémon 2" side={p2} setSide={setP2} sets={sets}
          onSaveSet={saveSet} onDeleteSet={deleteSet} teamStrip={oppStrip}
          onAbility={onAbility} opponent={p1} attackField={buildField(s2, s1)}
          sideNo={2} sideField={s2} myCombatant={c2} oppCombatant={c1}
          speedModFn={(a) => speedModFor(p2, s2, field, a)} />
      </div>
    </div>
  );
}
