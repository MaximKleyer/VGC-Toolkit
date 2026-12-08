import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import ITEM_SPRITES from '../itemSprites.json';
import { DataCtx } from '../App.jsx';
import { get } from '../api.js';

const STAT_LABELS = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
export const MAX_SP_TOTAL = 66;
export const MAX_SP_STAT = 32;

// Bright type colours for accents (card stripes); the chips keep their own darker fills.
export const TYPE_HEX = {
  Normal: '#a8a77a', Fire: '#f08030', Water: '#5b8def', Electric: '#f2c531', Grass: '#5fbd58', Ice: '#74cec0',
  Fighting: '#c03028', Poison: '#a040a0', Ground: '#d8b85a', Flying: '#8f9be8', Psychic: '#f85888', Bug: '#a8b820',
  Rock: '#b8a038', Ghost: '#705898', Dragon: '#6f38f8', Dark: '#6b5a50', Steel: '#8e97b5', Fairy: '#ee99ac',
};

export function TypeChip({ t }) {
  return <span className={`type-chip type-${t.toLowerCase()}`}>{t}</span>;
}

// ---- field effect listings (Damage Calc field panel, Battle tab field strip) ----
export const FIELD_EFFECTS = {
  terrain: {
    electric: [
      'Electric moves x1.3 from grounded users',
      'Grounded Pokémon cannot fall asleep (Yawn fails on them)',
      'Rising Voltage doubles into grounded targets · Terrain Pulse becomes Electric, 100 BP',
      'Surge Surfer doubles Speed · Electric Seed gives +1 Def',
    ],
    grassy: [
      'Grass moves x1.3 from grounded users',
      'Grounded Pokémon heal 1/16 of their HP each turn',
      'Earthquake, Bulldoze and Magnitude do half damage to grounded targets',
      'Grassy Glide gets +1 priority (grounded user) · Terrain Pulse becomes Grass, 100 BP · Grassy Seed gives +1 Def',
    ],
    psychic: [
      'Psychic moves x1.3 from grounded users',
      'Grounded Pokémon cannot be hit by priority moves aimed at them: Fake Out, Sucker Punch, Aqua Jet, Extreme Speed, Prankster status moves (moves on an ally still work)',
      'Expanding Force x1.5 and hits both opponents (grounded user) · Terrain Pulse becomes Psychic, 100 BP',
      'Psychic Seed gives +1 SpD',
    ],
    misty: [
      'Dragon moves do half damage to grounded targets',
      'Grounded Pokémon cannot be statused or confused (a status they already have stays)',
      'Misty Explosion x1.5 (grounded user) · Terrain Pulse becomes Fairy, 100 BP',
      'Misty Seed gives +1 SpD',
    ],
  },
  weather: {
    sun: [
      'Fire moves x1.5, Water moves x0.5 · nothing can be frozen',
      'Solar Beam and Solar Blade skip their charge turn · Weather Ball is Fire, 100 BP',
      'Chlorophyll doubles Speed · Solar Power, Flower Gift, Leaf Guard, Dry Skin (damage) apply',
    ],
    rain: [
      'Water moves x1.5, Fire moves x0.5',
      'Hurricane and Thunder never miss · Electro Shot skips its charge turn · Weather Ball is Water, 100 BP',
      'Swift Swim doubles Speed · Rain Dish and Dry Skin heal',
    ],
    sand: [
      'Rock types get x1.5 Sp. Def',
      '1/16 chip damage each turn to anything not Rock, Ground or Steel (Overcoat, Sand Veil, Sand Rush, Sand Force are exempt)',
      'Sand Rush doubles Speed · Sand Force x1.3 on Rock, Ground and Steel moves · Weather Ball is Rock, 100 BP',
    ],
    snow: [
      'Ice types get x1.5 Defense',
      'Blizzard never misses · Aurora Veil can be set · Weather Ball is Ice, 100 BP',
      'Slush Rush doubles Speed · Ice Body heals',
    ],
  },
};
// Terrains and weather last 5 turns (8 with the matching Rock for weather).
export function FieldEffects({ kind, k, className = '' }) {
  const lines = FIELD_EFFECTS[kind]?.[k];
  if (!lines) return null;
  return (
    <ul className={`field-effects ${className}`}>
      {lines.map((l) => <li key={l}>{l}</li>)}
    </ul>
  );
}

// ---- move labels: category icon, the flags abilities and items key off, accuracy ----
const CATEGORY_INFO = {
  Physical: { glyph: '⚔', desc: 'Physical: Attack against Defense' },
  Special: { glyph: '✦', desc: 'Special: Sp. Atk against Sp. Def' },
  Status: { glyph: '◌', desc: 'Status: no damage' },
};
export function CategoryIcon({ category, withText = false }) {
  const info = CATEGORY_INFO[category] || CATEGORY_INFO.Status;
  return (
    <span className={`cat-icon cat-${String(category || 'status').toLowerCase()}`} title={info.desc}>
      {info.glyph}{withText && <span className="cat-text">{category}</span>}
    </span>
  );
}
// [flag, glyph, label, why it matters in Champions]
const FLAG_TAGS = [
  ['contact', '👊', 'Contact', 'Contact move: Rough Skin, Rocky Helmet, Poison Touch, Spicy Spray, Tough Claws and Aura Guard apply'],
  ['sound', '🔊', 'Sound', 'Sound move: goes through Substitute; blocked by Soundproof; Liquid Voice makes it Water; Punk Rock'],
  ['pulse', '🌀', 'Pulse', 'Pulse move: Mega Launcher x1.5'],
  ['bullet', '⚫', 'Ball', 'Ball / bomb move: blocked by Bulletproof'],
  ['punch', '🥊', 'Punch', 'Punch move: Iron Fist x1.2'],
  ['bite', '🦷', 'Bite', 'Biting move: Strong Jaw x1.5'],
  ['slicing', '🔪', 'Slicing', 'Slicing move: Sharpness x1.5'],
  ['wind', '🌬', 'Wind', 'Wind move: Wind Rider / Wind Power'],
  ['dance', '💃', 'Dance', 'Dance move: copied by Dancer'],
  ['powder', '🌫', 'Powder', 'Powder move: Grass types, Overcoat and Safety Goggles are immune'],
  ['charge', '⏳', 'Charge', 'Charges for a turn first (weather or Power Herb can skip it)'],
  ['recharge', '💤', 'Recharge', 'Must recharge the turn after it hits'],
];
const SPREAD_TARGETS = { allAdjacentFoes: 'both opponents', allAdjacent: 'everyone else, your partner included' };
export const accuracyLabel = (m) => (m == null || m.accuracy == null ? '—' : `${m.accuracy}%`);
export function AccuracyLabel({ m }) {
  if (!m) return null;
  return (
    <span className="move-acc mono" title={m.accuracy == null ? 'Never misses' : `${m.accuracy}% accuracy`}>
      {accuracyLabel(m)}
    </span>
  );
}
// Category, spread / priority and flag tags for a move-db entry. `compact`
// shows glyphs only (the tooltip keeps the words).
export function moveTagList(m) {
  if (!m) return [];
  const flags = m.flags || {};
  const out = [];
  const spread = SPREAD_TARGETS[m.target];
  if (spread) out.push({ key: 'spread', glyph: '⇶', label: 'Spread', desc: `Spread move: hits ${spread} (x0.75 with two targets)` });
  if (m.priority) {
    const p = `${m.priority > 0 ? '+' : ''}${m.priority}`;
    out.push({ key: 'priority', glyph: `⚡${p}`, label: `Priority ${p}`, desc: `Priority ${p}: moves ${m.priority > 0 ? 'before' : 'after'} normal-priority moves` });
  }
  for (const [f, glyph, label, desc] of FLAG_TAGS) if (flags[f]) out.push({ key: f, glyph, label, desc });
  return out;
}
// `compact` shows glyphs only (the tooltip keeps the words); `max` folds the
// rest into a "+n" tag so rows stay one line.
export function MoveTags({ m, compact = false, showCategory = true, showAccuracy = false, max = Infinity }) {
  if (!m) return null;
  const tags = moveTagList(m);
  const shown = tags.slice(0, max);
  const rest = tags.slice(max);
  return (
    <span className={`move-tags ${compact ? 'compact' : ''}`}>
      {showCategory && <CategoryIcon category={m.category} withText={!compact} />}
      {shown.map((t) => (
        <span key={t.key} className={`move-tag flag-${t.key}`} title={t.desc}>{t.glyph}{!compact && ` ${t.label}`}</span>
      ))}
      {rest.length > 0 && (
        <span className="move-tag more" title={rest.map((t) => t.label).join(', ')}>+{rest.length}</span>
      )}
      {showAccuracy && <AccuracyLabel m={m} />}
    </span>
  );
}

// ---- keyboard navigation shared by the searchable pickers ----
// Rows a key moves the highlight by (0 = not a navigation key).
const listStep = (key) => ({ ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[key] || 0);

// Keep the highlighted row of an open list scrolled into view.
function useKeepVisible(listRef, open, index, query) {
  useEffect(() => {
    if (open) listRef.current?.querySelector('li.hl')?.scrollIntoView({ block: 'nearest' });
  }, [listRef, open, index, query]);
}

export function PokemonPicker({ value, onPick, placeholder = 'Search Pokémon…' }) {
  const { pokemon } = useContext(DataCtx);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);          // keyboard-highlighted row
  const boxRef = useRef(null);
  const listRef = useRef(null);

  const selected = pokemon.find((p) => p.id === value);
  const results = useMemo(() => {
    if (!query) return pokemon.slice(0, 12);
    const q = query.toLowerCase();
    return pokemon.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 12);
  }, [pokemon, query]);

  useEffect(() => {
    const close = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const at = Math.min(hi, results.length - 1);
  useKeepVisible(listRef, open, at, query);
  const pick = (p) => { onPick(p); setOpen(false); setQuery(''); };
  // Arrows move the highlight, Enter picks it, Escape closes; Tab moves on.
  const onKey = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setQuery(''); setHi(0); setOpen(true); }
      return;
    }
    const step = listStep(e.key);
    if (step) { e.preventDefault(); setHi(Math.max(0, Math.min(results.length - 1, at + step))); }
    else if (e.key === 'Enter') { e.preventDefault(); if (results[at]) pick(results[at]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };

  return (
    <div className={`picker ${selected && !open ? 'has-icon' : ''}`} ref={boxRef}>
      {selected && !open && (
        <span className="picker-icon" aria-hidden="true"><Sprite id={selected.id} size={28} /></span>
      )}
      <input
        value={open ? query : selected ? selected.name : ''}
        placeholder={placeholder}
        role="combobox" aria-expanded={open} aria-autocomplete="list"
        onFocus={() => { setOpen(true); setQuery(''); setHi(0); }}
        onBlur={() => setOpen(false)}
        onChange={(e) => { setQuery(e.target.value); setHi(0); setOpen(true); }}
        onKeyDown={onKey}
      />
      {selected && !open && (
        <span className="picker-types">
          {selected.types.map((t) => <TypeChip key={t} t={t} />)}
        </span>
      )}
      {open && (
        <ul className="picker-list" ref={listRef} role="listbox">
          {results.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === at}
                className={i === at ? 'hl' : ''}
                onMouseMove={() => i !== at && setHi(i)}
                onMouseDown={(e) => { e.preventDefault(); pick(p); }}>
              <span className="picker-name">
                <span className="picker-row-icon" aria-hidden="true"><Sprite id={p.id} size={24} /></span>
                {p.name}
                {p.abilities_provisional && (
                  <span className="prov-tag" style={{ marginLeft: 6 }}
                    title="Champions hasn't announced this form's ability — set one in the Team Builder">
                    ability?
                  </span>
                )}
                {p.experimental && (
                  <span className="prov-tag" style={{ marginLeft: 6 }}
                    title="A prediction from Reg M-C Experimental, not a confirmed Champions Pokémon">
                    predicted
                  </span>
                )}
              </span>
              <span className="picker-types">
                {p.types.map((t) => <TypeChip key={t} t={t} />)}
              </span>
              <span className="mono dim">{p.base.hp}/{p.base.atk}/{p.base.def}/{p.base.spa}/{p.base.spd}/{p.base.spe}</span>
            </li>
          ))}
          {results.length === 0 && <li className="dim">No matches</li>}
        </ul>
      )}
    </div>
  );
}

export function SpreadEditor({ spread, onChange }) {
  const total = Object.values(spread).reduce((a, b) => a + b, 0);
  const remaining = MAX_SP_TOTAL - total;
  const set = (k, v) => {
    v = Math.max(0, Math.min(MAX_SP_STAT, Number(v) || 0));
    const next = { ...spread, [k]: v };
    const nextTotal = Object.values(next).reduce((a, b) => a + b, 0);
    if (nextTotal <= MAX_SP_TOTAL) onChange(next);
  };
  return (
    <div className="spread">
      <div className="spread-grid">
        {Object.keys(STAT_LABELS).map((k) => (
          <label key={k}>
            <span>{STAT_LABELS[k]}</span>
            <input
              type="number" min="0" max={MAX_SP_STAT}
              value={spread[k]}
              onChange={(e) => set(k, e.target.value)}
              className="mono"
            />
          </label>
        ))}
      </div>
      <div className="sp-budget">
        <div className="sp-bar">
          <div className="sp-fill" style={{ width: `${(total / MAX_SP_TOTAL) * 100}%` }} />
        </div>
        <span className={`mono ${remaining === 0 ? 'ok' : ''}`}>{total}/{MAX_SP_TOTAL} SP</span>
      </div>
    </div>
  );
}

export function useLearnset(pokemonId) {
  const [moves, setMoves] = useState([]);
  useEffect(() => {
    if (!pokemonId) { setMoves([]); return; }
    let live = true;
    get(`/pokemon/${pokemonId}/learnset`)
      .then((r) => live && setMoves(r.moves))
      .catch(() => live && setMoves([]));
    return () => { live = false; };
  }, [pokemonId]);
  return moves;
}

export function useFullMon(pokemonId) {
  // dataVersion is bumped by App when server-side data is edited (e.g. a
  // provisional ability saved), so an already-loaded form refetches.
  const { dataVersion } = useContext(DataCtx) || {};
  const [mon, setMon] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!pokemonId) { setMon(null); setError(null); return; }
    let live = true;
    setError(null);
    get(`/pokemon/${pokemonId}`)
      .then((m) => live && setMon(m))
      .catch((e) => live && (setMon(null), setError(e.message)));
    return () => { live = false; };
  }, [pokemonId, dataVersion]);
  return { mon, error };
}

// "Ability: what it does / Boosts / Counters / Countered by" as a hover title.
export function abilityTitle(info, name) {
  const a = name && info ? info[name] : null;
  if (!a) return name || '';
  return [`${name}: ${a.desc || 'no description'}`,
    a.boosts && `Boosts: ${a.boosts}`, a.counters && `Counters: ${a.counters}`,
    a.countered_by && `Countered by: ${a.countered_by}`].filter(Boolean).join('\n');
}

// The note under an ability picker: what the selected ability does, what it
// boosts, what it stops and what stops it.
export function AbilityNote({ name }) {
  const { abilityInfo } = useContext(DataCtx);
  const a = name && abilityInfo ? abilityInfo[name] : null;
  if (!a) return null;
  return (
    <div className="ability-note" title={abilityTitle(abilityInfo, name)}>
      <div>{a.desc}</div>
      {a.boosts && <div><span className="an-k boost">Boosts</span> {a.boosts}</div>}
      {a.counters && <div><span className="an-k counter">Counters</span> {a.counters}</div>}
      {a.countered_by && <div><span className="an-k weak">Countered by</span> {a.countered_by}</div>}
    </div>
  );
}

export function MoveSelect({ moves, value, onChange, placeholder = '— move —', autoFocus = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hi, setHi] = useState(0);          // keyboard-highlighted row
  const boxRef = useRef(null);
  const btnRef = useRef(null);
  const listRef = useRef(null);
  const selected = moves.find((m) => m.name === value);
  // Grouped by type (alphabetical), then by move name within each type.
  const shown = (query
    ? moves.filter((m) => m.name.toLowerCase().includes(query.toLowerCase()))
    : [...moves]
  ).sort((a, b) => String(a.type || '').localeCompare(String(b.type || '')) || a.name.localeCompare(b.name));

  const close = () => { setOpen(false); setQuery(''); };
  const at = Math.min(hi, shown.length - 1);
  useKeepVisible(listRef, open, at, query);
  // Opens on the current move (query is empty while closed, so `shown` is the
  // whole list); typing a letter on the closed button opens already filtered.
  const openWith = (q = '') => {
    setQuery(q);
    setHi(q ? 0 : Math.max(0, shown.findIndex((m) => m.name === value)));
    setOpen(true);
  };
  // Focus goes back to the button so Tab carries on to the next field.
  const pick = (name) => { onChange(name); btnRef.current?.focus(); close(); };
  const onBtnKey = (e) => {
    if (open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openWith(); }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && value) { e.preventDefault(); onChange(''); }
    else if (e.key.length === 1 && e.key !== ' ') { e.preventDefault(); openWith(e.key); }
  };
  const onInputKey = (e) => {
    const step = listStep(e.key);
    if (step) { e.preventDefault(); setHi(Math.max(0, Math.min(shown.length - 1, at + step))); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[at]) pick(shown[at].name); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); btnRef.current?.focus(); close(); }
  };

  return (
    <div className="move-select" ref={boxRef} tabIndex={-1}
      onBlur={(e) => {
        if (!boxRef.current.contains(e.relatedTarget)) close();
      }}>
      <button type="button" className="move-select-btn" ref={btnRef} autoFocus={autoFocus}
        aria-haspopup="listbox" aria-expanded={open}
        title={selected ? `${selected.name}: ${selected.short_desc || selected.category}` : undefined}
        onKeyDown={onBtnKey}
        onClick={() => (open ? close() : openWith())}>
        {selected ? (
          <>
            <span className="ms-name">{selected.name}</span>
            <span className="ms-meta">
              <TypeChip t={selected.type} />
              <CategoryIcon category={selected.category} />
              <MoveTags m={selected} compact showCategory={false} max={3} />
              <span className="ms-bp mono" title="base power">{pickerBp(selected)}</span>
              <AccuracyLabel m={selected} />
            </span>
          </>
        ) : (
          <span className="dim">{placeholder}</span>
        )}
      </button>
      {open && (
        <div className="move-select-pop">
          <input autoFocus placeholder="Filter moves…  ↑↓ to move, Enter to pick" value={query}
            onChange={(e) => { setQuery(e.target.value); setHi(0); }}
            onKeyDown={onInputKey} />
          <div className="ms-head dim">
            <span>Move</span><span>Type</span><span title="Physical / Special / Status">Cat</span>
            <span title="Spread, priority, contact, sound, pulse, ball, punch, bite, slicing, wind, dance, powder, charge, recharge — hover a glyph">Flags</span>
            <span title="base power">BP</span><span title="accuracy">Acc</span>
          </div>
          <ul ref={listRef} role="listbox">
            {value && (
              <li className="ms-clear" onMouseDown={(e) => {
                e.preventDefault(); pick('');
              }}>× clear move</li>
            )}
            {shown.map((m, i) => (
              <li key={m.name} title={m.short_desc || m.category}
                role="option" aria-selected={i === at}
                className={`${m.name === value ? 'active' : ''} ${i === at ? 'hl' : ''}`}
                onMouseMove={() => i !== at && setHi(i)}
                onMouseDown={(e) => {
                  e.preventDefault(); pick(m.name);
                }}>
                <span className="ms-name">{m.name}</span>
                <TypeChip t={m.type} />
                <CategoryIcon category={m.category} />
                <MoveTags m={m} compact showCategory={false} max={3} />
                <span className="ms-bp mono" title="base power">{pickerBp(m)}</span>
                <AccuracyLabel m={m} />
              </li>
            ))}
            {!shown.length && <li className="dim">no matches</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

// Items scoped to an experimental regulation are labelled so a prediction is
// never mistaken for a confirmed Champions item.
export const itemLabel = (i) => (i.experimental ? `${i.name} · predicted` : i.name);

// The Mega Stones a base form can hold: every stone whose mega form belongs to
// this species (gender variants share one stone, so Meowstic-M can hold the
// stone that lists meowstic-f-mega). A mega form itself has its stone locked.
const speciesRoot = (id) => String(id || '').replace(/-mega(-[xyz])?$/, '').replace(/-(m|f)$/, '');
export function stonesFor(mon, items) {
  if (!mon || mon.mega_of || !items) return [];
  const root = speciesRoot(mon.id);
  return items.filter((i) => i.category === 'mega_stone' && i.mega_form && speciesRoot(i.mega_form) === root);
}

// The form a slot can switch to: a base form holding its own stone becomes
// the Mega the stone names (the species' own gender variant when the stone
// lists the other one); a Mega goes back to its base form. `mon` may be the
// full pokedex entry or just {id}; `roster` is the /pokemon list, used to
// resolve gendered megas when the full entry is not loaded.
export function megaSwitchTarget(slot, mon, items, roster) {
  const id = slot?.pokemonId;
  if (!id) return null;
  const isMega = !!(mon?.mega_of) || /-mega(-[xyz])?$/.test(id);
  if (isMega) return { id: mon?.mega_of || id.replace(/-mega(-[xyz])?$/, ''), label: 'Base form', mega: false };
  const stone = (items || []).find((i) => i.category === 'mega_stone' && i.name === slot.item);
  if (!stone?.mega_form || speciesRoot(stone.mega_form) !== speciesRoot(id)) return null;
  const forms = mon?.mega_forms || [];
  const own = `${id}-mega`;
  const known = (x) => forms.includes(x) || (roster || []).some((p) => p.id === x);
  const target = forms.includes(stone.mega_form) ? stone.mega_form : (known(own) ? own : stone.mega_form);
  return { id: target, label: 'Mega Evolve', mega: true };
}

// Switch a slot to another form of the same species, keeping spread, alignment,
// moves, item and nickname. The ability follows the form: kept if the new form
// has it, otherwise the form's first ability (blank for an unannounced one).
// ---- item picker: icon + name, searchable, keyboard-driven like MoveSelect ----
// Icons come from Showdown's item sprite sheet (24px cells, 16 per row; indexes in
// itemSprites.json, built by scripts/dump_item_sprites.mjs). An item the sheet
// index lacks falls back to the per-item file; the box keeps its size either
// way, so names stay aligned.
const ITEM_SHEET = 'https://play.pokemonshowdown.com/sprites/itemicons-sheet.png';
const itemIconUrl = (name) => `https://play.pokemonshowdown.com/sprites/itemicons/${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`;

export function ItemIcon({ name, size = 24 }) {
  const num = name ? ITEM_SPRITES[name] : undefined;
  const k = size / 24;
  const style = { width: size, height: size };
  if (num != null) Object.assign(style, {
    backgroundImage: `url(${ITEM_SHEET})`,
    backgroundSize: `${384 * k}px auto`,
    backgroundPosition: `${-(num % 16) * 24 * k}px ${-Math.floor(num / 16) * 24 * k}px`,
  });
  return (
    <span className="item-icon" style={style}>
      {name && num == null && <img key={name} src={itemIconUrl(name)} alt="" width={size} height={size} loading="lazy"
        onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
    </span>
  );
}

const itemBlurb = (i) => String(i.effect || '').replace(/^An item to be held by a Pok.mon\.\s*/, '');

// `mon` limits the Mega Stones to the ones this species can hold; `allStones`
// lists every stone (panels where the Pokemon is not tied to a form).
export function ItemPicker({ value, onChange, mon, allStones = false, placeholder = 'None' }) {
  const { items } = useContext(DataCtx);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hi, setHi] = useState(0);
  const boxRef = useRef(null);
  const btnRef = useRef(null);
  const listRef = useRef(null);

  const groups = useMemo(() => {
    const byName = (a, b) => a.name.localeCompare(b.name);
    const stones = allStones ? items.filter((i) => i.category === 'mega_stone') : stonesFor(mon, items);
    return [['Mega Stone', [...stones].sort(byName)],
      ['Held items', items.filter((i) => i.category === 'held').sort(byName)],
      ['Berries', items.filter((i) => i.category === 'berry').sort(byName)]];
  }, [items, mon, allStones]);

  // Flat option list the highlight walks: "None" first (unless filtering), then each group.
  const q = query.trim().toLowerCase();
  const opts = q ? [] : [{ none: true }];
  for (const [group, list] of groups)
    for (const item of list)
      if (!q || item.name.toLowerCase().includes(q)) opts.push({ item, group });

  const selected = items.find((i) => i.name === value);
  const close = () => { setOpen(false); setQuery(''); };
  const at = Math.min(hi, opts.length - 1);
  useKeepVisible(listRef, open, at, query);
  const openWith = (text = '') => {
    setQuery(text);
    setHi(text ? 0 : Math.max(0, opts.findIndex((o) => o.item && o.item.name === value)));
    setOpen(true);
  };
  const pick = (name) => { onChange(name); btnRef.current?.focus(); close(); };
  const onBtnKey = (e) => {
    if (open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openWith(); }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && value) { e.preventDefault(); onChange(''); }
    else if (e.key.length === 1 && e.key !== ' ') { e.preventDefault(); openWith(e.key); }
  };
  const onInputKey = (e) => {
    const step = listStep(e.key);
    if (step) { e.preventDefault(); setHi(Math.max(0, Math.min(opts.length - 1, at + step))); }
    else if (e.key === 'Enter') { e.preventDefault(); if (opts[at]) pick(opts[at].none ? '' : opts[at].item.name); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); btnRef.current?.focus(); close(); }
  };

  return (
    // preventDefault on click: inside a <label> a click on a row would otherwise
    // be forwarded to the button and reopen the list.
    <div className="move-select item-select" ref={boxRef} tabIndex={-1}
      onClick={(e) => e.preventDefault()}
      onBlur={(e) => { if (!boxRef.current.contains(e.relatedTarget)) close(); }}>
      <button type="button" className="move-select-btn" ref={btnRef}
        aria-haspopup="listbox" aria-expanded={open}
        title={selected ? `${selected.name}: ${itemBlurb(selected)}` : undefined}
        onKeyDown={onBtnKey}
        onClick={() => (open ? close() : openWith())}>
        {value ? (
          <span className="is-cur"><ItemIcon name={value} /><span className="ms-name">{selected ? itemLabel(selected) : value}</span></span>
        ) : (
          <span className="is-cur dim"><ItemIcon /><span className="ms-name">{placeholder}</span></span>
        )}
        <span className="is-caret dim">▾</span>
      </button>
      {open && (
        <div className="move-select-pop">
          <input autoFocus placeholder="Filter items…  ↑↓ to move, Enter to pick" value={query}
            onChange={(e) => { setQuery(e.target.value); setHi(0); }}
            onKeyDown={onInputKey} />
          <ul ref={listRef} role="listbox">
            {opts.map((o, i) => (
              <React.Fragment key={o.none ? '(none)' : o.item.id}>
                {!o.none && (i === 0 || opts[i - 1].group !== o.group) && (
                  <li className="is-group" role="presentation" onMouseDown={(e) => e.preventDefault()}>{o.group}</li>
                )}
                <li role="option" aria-selected={i === at}
                  title={o.none ? 'No held item' : `${o.item.name}: ${itemBlurb(o.item)}`}
                  className={`is-row ${(o.none ? !value : o.item.name === value) ? 'active' : ''} ${i === at ? 'hl' : ''}`}
                  onMouseMove={() => i !== at && setHi(i)}
                  onMouseDown={(e) => { e.preventDefault(); pick(o.none ? '' : o.item.name); }}>
                  <ItemIcon name={o.none ? '' : o.item.name} />
                  <span className="ms-name">{o.none ? 'None' : itemLabel(o.item)}</span>
                  <span className="is-effect dim">{o.none ? '' : itemBlurb(o.item)}</span>
                </li>
              </React.Fragment>
            ))}
            {!opts.length && <li className="dim">no matches</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export async function switchForm(slot, targetId) {
  const full = await get(`/pokemon/${targetId}`);
  const abilities = full.abilities || [];
  const ability = abilities.includes(slot.ability) ? slot.ability : (abilities[0] || '');
  return { ...slot, pokemonId: full.id, displayName: full.name, types: full.types, ability,
           item: full.mega_stone || slot.item, itemUserSet: true };
}

export function CombatantPanel({ slot, onChange, title, withBattleState = false }) {
  const { alignments, abilityInfo } = useContext(DataCtx);
  const { mon } = useFullMon(slot.pokemonId);
  const upd = (patch) => onChange({ ...slot, ...patch });

  return (
    <section className="panel">
      {title && <h3 className="panel-title">{title}</h3>}
      <PokemonPicker
        value={slot.pokemonId}
        onPick={(p) => upd({ pokemonId: p.id, ability: '', moves: ['', '', '', ''] })}
      />
      {mon && (
        <>
          <div className="row">
            <label>
              Ability
              <select value={slot.ability} onChange={(e) => upd({ ability: e.target.value })}
                title={abilityTitle(abilityInfo, slot.ability || mon.abilities[0])}>
                <option value="">{mon.abilities[0] ? `${mon.abilities[0]} (default)` : '—'}</option>
                {mon.abilities.map((a) => <option key={a} value={a} title={abilityTitle(abilityInfo, a)}>{a}</option>)}
              </select>
              <AbilityNote name={slot.ability || mon.abilities[0]} />
            </label>
            <label>
              Item
              <ItemPicker value={slot.item} onChange={(item) => upd({ item })} allStones />
            </label>
            <label>
              Alignment
              <select value={slot.alignment} onChange={(e) => upd({ alignment: e.target.value })}>
                {Object.entries(alignments).map(([name, a]) => (
                  <option key={name} value={name}>
                    {name}
                    {a.boost ? ` (+${STAT_LABELS[a.boost]} −${STAT_LABELS[a.reduce]})` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SpreadEditor spread={slot.spread} onChange={(spread) => upd({ spread })} />
          {withBattleState && (
            <div className="row battle-state">
              <label>
                Status
                <select value={slot.status || ''} onChange={(e) => upd({ status: e.target.value || null })}>
                  <option value="">Healthy</option>
                  <option value="burn">Burned</option>
                  <option value="paralysis">Paralyzed</option>
                </select>
              </label>
              {['atk', 'def', 'spa', 'spd'].map((k) => (
                <label key={k}>
                  {STAT_LABELS[k]} stage
                  <select
                    value={slot.stages?.[k] || 0}
                    onChange={(e) => upd({ stages: { ...slot.stages, [k]: Number(e.target.value) } })}
                    className="mono"
                  >
                    {[-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((s) => (
                      <option key={s} value={s}>{s > 0 ? `+${s}` : s}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ---- sprites (Showdown CDN with fallback chain) ---- */
const SPRITE_FIXES = {
  'tauros-paldea-combat': 'tauros-paldeacombat',
  'tauros-paldea-blaze': 'tauros-paldeablaze',
  'tauros-paldea-aqua': 'tauros-paldeaaqua',
  'lycanroc-day': 'lycanroc',
  'lycanroc-night': 'lycanroc-midnight',
  'basculegion-m': 'basculegion',
  'palafin-zero': 'palafin',
  'kommo-o': 'kommoo',
  'hakamo-o': 'hakamoo',
  'jangmo-o': 'jangmoo',
  'mr-rime': 'mrrime',
  'mr-mime': 'mrmime',
  'farfetch-d': 'farfetchd',
  'sirfetch-d': 'sirfetchd',
  'mime-jr': 'mimejr',
  'porygon-z': 'porygonz',
  'ho-oh': 'hooh',
  'indeedee-m': 'indeedee',
  'floette-eternal-mega': 'floette-mega',
  'tatsugiri-mega': 'tatsugiri-curlymega',
  'meowstic-m-mega': 'meowstic-mmega',
};

export function spriteId(id) {
  if (SPRITE_FIXES[id]) return SPRITE_FIXES[id];
  return id
    .replace('-mega-x', '-megax')
    .replace('-mega-y', '-megay')
    .replace('-mega-z', '-megaz')
    .replace('meowstic-m-mega', 'meowstic-mega')
    .replace(/^meowstic-m$/, 'meowstic');
}

// Sprite addresses to try, best first. Showdown's file names vary (suffix joined,
// all punctuation stripped) and its folders don't all hold the same Pokémon: the
// newest Megas are only in gen5/ or as an animated ani/ gif. Every folder is tried
// for the exact form before falling back to the base form's sprite.
const SPRITE_BASE = 'https://play.pokemonshowdown.com/sprites';
// Showdown's home/ image for these is a blank Poké Ball placeholder.
const HOME_PLACEHOLDER = new Set(['floette-eternal']);
export function spriteUrls(id) {
  const sid = spriteId(id);
  const names = [sid];
  const parts = sid.split('-');
  if (parts.length >= 3) names.push(`${parts[0]}-${parts.slice(1).join('')}`);
  if (parts.length >= 2) names.push(parts.join(''));
  const urls = [];
  const stills = (n) => {
    if (!HOME_PLACEHOLDER.has(n)) urls.push(`${SPRITE_BASE}/home/${n}.png`);
    urls.push(`${SPRITE_BASE}/dex/${n}.png`);
  };
  names.forEach(stills);
  for (const n of names) urls.push(`${SPRITE_BASE}/gen5/${n}.png`, `${SPRITE_BASE}/ani/${n}.gif`);
  if (/-mega/.test(id)) {
    const base = spriteId(id.replace(/-mega(-[xyz])?$/, ''));
    stills(base);
    urls.push(`${SPRITE_BASE}/gen5/${base}.png`);
  }
  return [...new Set(urls)];
}

export function Sprite({ id, size = 72, title }) {
  const [stage, setStage] = useState(0);
  useEffect(() => setStage(0), [id]);
  if (!id) return null;
  const urls = spriteUrls(id);
  if (stage >= urls.length)
    return (
      <div className="sprite-fallback" title={title || undefined}
        style={{ width: size, height: size }}>?</div>
    );
  return (
    <img
      className="sprite"
      src={urls[stage]}
      width={size}
      height={size}
      alt={title || id}
      title={title || undefined}
      onError={() => setStage(stage + 1)}
    />
  );
}

/* ---- client-side stat math (mirrors core/stats.py exactly) ---- */
export function calcStats(base, spread, alignment, alignments) {
  const a = alignments[alignment] || {};
  const out = { hp: Math.floor((2 * base.hp + 31 + 2 * spread.hp) / 2) + 60 };
  for (const k of ['atk', 'def', 'spa', 'spd', 'spe']) {
    const mult = a.boost === k ? 1.1 : a.reduce === k ? 0.9 : 1.0;
    out[k] = Math.floor((Math.floor((2 * base[k] + 31 + 2 * spread[k]) / 2) + 5) * mult);
  }
  return out;
}

/* ---- vertical stat rows: base / slider / input / computed total ---- */
const STAGES = [6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6];
const STAGE_STATS = new Set(['atk', 'def', 'spa', 'spd', 'spe']);

// Mirror of the backend apply_stage: floor(stat*(2+n)/2) up, floor(stat*2/(2-n)) down.
function applyStage(stat, stage) {
  if (!stage) return stat;
  return stage > 0
    ? Math.floor((stat * (2 + stage)) / 2)
    : Math.floor((stat * 2) / (2 - stage));
}

// Full-width HP bar (Damage Calc) — green/yellow/red, with live HP values.
export function HpBarFull({ baseStats, spread, alignment, pct, onChange }) {
  const { alignments } = useContext(DataCtx);
  const maxHp = calcStats(baseStats, spread, alignment, alignments).hp;
  const p = pct ?? 100;
  const cur = Math.round((maxHp * p) / 100);
  const color = p > 50 ? '#3fb950' : p > 20 ? '#d8a629' : '#f85149';
  return (
    <div className="hp-bar-full">
      <span className="hp-bar-full-label">HP</span>
      <input type="range" min="1" max="100" value={p} className="hp-bar"
        style={{ background: `linear-gradient(to right, ${color} ${p}%, #243044 ${p}%)` }}
        onChange={(e) => onChange(Number(e.target.value))} />
      <span className="mono hp-bar-full-val">{cur} / {maxHp} · {p}%</span>
    </div>
  );
}

export function StatPointsEditor({ baseStats, spread, alignment, onChange,
                                  stages, onStage, speedMod }) {
  const { alignments } = useContext(DataCtx);
  const total = Object.values(spread).reduce((a, b) => a + b, 0);
  const finals = calcStats(baseStats, spread, alignment, alignments);
  const align = alignments[alignment] || {};
  const calcMode = !!onStage;
  const set = (k, v) => {
    v = Math.max(0, Math.min(MAX_SP_STAT, Number(v) || 0));
    const next = { ...spread, [k]: v };
    if (Object.values(next).reduce((a, b) => a + b, 0) <= MAX_SP_TOTAL) onChange(next);
  };
  const LABELS = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
  return (
    <div className={`statpoints ${calcMode ? 'statpoints-calc' : ''}`}>
      <div className="statpoints-head">
        <span>STAT POINTS</span>
        <span className={`mono ${total === MAX_SP_TOTAL ? 'danger' : 'dim'}`}>
          {total}/{MAX_SP_TOTAL}
        </span>
      </div>
      {Object.keys(LABELS).map((k) => {
        const stage = calcMode && STAGE_STATS.has(k) ? (stages?.[k] || 0) : 0;
        const shown = applyStage(finals[k], stage);
        const totalClass = stage > 0 ? 'stat-up' : stage < 0 ? 'stat-down'
          : align.boost === k ? 'warn' : align.reduce === k ? 'cool' : '';
        return (
        <div className="stat-row" key={k}>
          <span className={`stat-label ${align.boost === k ? 'warn' : align.reduce === k ? 'cool' : ''}`}>
            {LABELS[k]}
          </span>
          <span className="mono dim stat-base">{baseStats[k]}</span>
          {/* Display-only meter: SP is typed in the box, so Tab moves box to box. */}
          <div className="sp-meter" aria-hidden="true">
            <span style={{ width: `${(spread[k] / MAX_SP_STAT) * 100}%` }} />
          </div>
          <input
            type="number" min="0" max={MAX_SP_STAT}
            className="mono stat-num"
            value={spread[k]}
            onChange={(e) => set(k, e.target.value)}
          />
          {calcMode && (
            STAGE_STATS.has(k) ? (
              <select className="stat-stage mono" value={stages?.[k] || 0}
                tabIndex={-1} title="Stat stage (click to change; Tab skips it so it moves between SP boxes)"
                onChange={(e) => onStage(k, Number(e.target.value))}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>{s > 0 ? `+${s}` : s}</option>
                ))}
              </select>
            ) : (
              <span className="stat-mod-empty" />
            )
          )}
          <span className={`mono stat-total ${totalClass}`}>
            {shown}
            {k === 'spe' && speedMod && speedMod.mult !== 1 && (
              <span className="spe-final" title={`In-battle Speed: ${speedMod.why}`}>
                {' → '}{Math.floor(shown * speedMod.mult)}
              </span>
            )}
          </span>
        </div>
        );
      })}
    </div>
  );
}

// Sliding on/off toggle switch — used for the Damage Calc field/side booleans.
export function Toggle({ checked, onChange, label, small }) {
  return (
    <label className={`switch ${small ? 'switch-sm' : ''}`}>
      <input type="checkbox" checked={!!checked} onChange={onChange} />
      <span className="switch-track"><span className="switch-thumb" /></span>
      {label && <span className="switch-label">{label}</span>}
    </label>
  );
}

// Base power label for move lists. Weight-based moves have no fixed number (Low
// Kick into a 460 kg Snorlax is 120 BP; the calc works it out from the weights),
// other variable-power moves show '?'.
const WEIGHT_MOVES = new Set(['Low Kick', 'Grass Knot', 'Heavy Slam', 'Heat Crash']);
export function bpLabel(m) {
  if (m.category === 'Status') return 'Status';
  if (m.base_power) return m.base_power;
  return WEIGHT_MOVES.has(m.name) ? 'wt' : '?';
}
// The move picker shows the category as an icon, so its BP cell needs no word.
const pickerBp = (m) => (m.category === 'Status' ? '—' : bpLabel(m));

// ---- compact pieces shared by the Threat Scan and Team Preview tabs ----

// A team as small cards: sprite, name, types and item (with its icon).
// slots: [{pokemonId, displayName, types, item, nickname}]; `note(slot)` adds a line.
export function MiniTeamCards({ slots, note, onPick, activeId }) {
  const { pokemon } = useContext(DataCtx) || {};
  return (
    <div className="mini-team">
      {slots.map((s, i) => {
        const info = (pokemon || []).find((p) => p.id === s.pokemonId);
        const types = s.types?.length ? s.types : (info?.types || []);
        const item = s.item || info?.mega_stone || '';
        const Tag = onPick ? 'button' : 'div';
        return (
          <Tag key={`${s.pokemonId}-${i}`} type={onPick ? 'button' : undefined}
            className={`mini-card ${activeId === s.pokemonId ? 'on' : ''}`} onClick={onPick ? () => onPick(s) : undefined}
            style={{ '--t1': TYPE_HEX[types[0]], '--t2': TYPE_HEX[types[1]] || TYPE_HEX[types[0]] }}>
            <Sprite id={s.pokemonId} size={52} />
            <div className="mini-name" title={s.displayName}>{s.nickname || s.displayName || info?.name || s.pokemonId}</div>
            <div className="mini-types">{types.map((t) => <TypeChip key={t} t={t} />)}</div>
            <div className="mini-item small" title={item || 'no item'}>
              {item ? <><ItemIcon name={item} size={16} /> <span>{item}</span></> : <span className="dim">no item</span>}
            </div>
            {note && <div className="mini-note small dim">{note(s)}</div>}
          </Tag>
        );
      })}
    </div>
  );
}

// A damage range as a bar: solid to the minimum roll, lighter up to the maximum.
// tone: 'bad' (they hit you) or 'good' (you hit them) decides what a big number means.
export function DamageBar({ lo, hi, tone = 'bad' }) {
  const sev = hi >= 100 ? 'ko' : hi >= 50 ? 'mid' : 'low';
  const w = (v) => `${Math.min(100, Math.max(0, v))}%`;
  return (
    <div className={`dmg-bar tone-${tone} sev-${sev}`} title={`${lo}–${hi}% of max HP`}>
      <div className="dmg-track">
        <span className="dmg-hi" style={{ width: w(hi) }} />
        <span className="dmg-lo" style={{ width: w(lo) }} />
      </div>
      <span className="mono dmg-text">{lo}–{hi}%</span>
    </div>
  );
}

// A move name tinted by its type, with its category icon.
export function MovePill({ name }) {
  const { moves } = useContext(DataCtx) || {};
  const m = moves?.[name];
  if (!name) return <span className="dim">—</span>;
  return (
    <span className="move-pill" title={m?.short_desc} style={{ '--mt': TYPE_HEX[m?.type] || 'var(--border)' }}>
      <CategoryIcon category={m?.category} /> {name}
    </span>
  );
}
