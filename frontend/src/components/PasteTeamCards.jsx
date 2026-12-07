import React, { useContext, useMemo } from 'react';
import { DataCtx } from '../App.jsx';
import { TYPE_HEX, TypeChip, ItemIcon, CategoryIcon } from './shared.jsx';
import { BattleSprite } from './BattleView.jsx';

// A Showdown paste shown as six cards (sprite, item, ability, nature, SP, moves),
// for the Battle tab's setup screen. Read-only: the paste itself stays the source.
const STAT = { HP: 'HP', Atk: 'Atk', Def: 'Def', SpA: 'SpA', SpD: 'SpD', Spe: 'Spe' };

export function parsePaste(text) {
  return String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return null;
    const [head, item = ''] = lines[0].split(/\s+@\s+/);
    let name = head.replace(/\s*\((M|F)\)\s*$/, '').trim();
    let nickname = '';
    const m = name.match(/^(.*)\(([^()]+)\)$/);
    if (m) { nickname = m[1].trim(); name = m[2].trim(); }
    const set = { species: name, nickname, item: item.trim(), ability: '', nature: '', spread: '', moves: [] };
    for (const l of lines.slice(1)) {
      if (l.startsWith('-')) set.moves.push(l.replace(/^-\s*/, ''));
      else if (/^Ability:/i.test(l)) set.ability = l.split(':')[1].trim();
      else if (/ Nature$/i.test(l)) set.nature = l.replace(/ Nature$/i, '').trim();
      else if (/^EVs:/i.test(l)) set.spread = l.split(':')[1].trim();
    }
    return name ? set : null;
  }).filter(Boolean);
}

const idOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function PasteTeamCards({ paste, empty }) {
  const { pokemon, moves: moveDb, alignments } = useContext(DataCtx) || {};
  const sets = useMemo(() => parsePaste(paste), [paste]);
  const byId = useMemo(() => {
    const m = {};
    for (const p of pokemon || []) { m[p.id] = p; m[idOf(p.name)] = p; }
    return m;
  }, [pokemon]);
  if (!sets.length) return empty ? <p className="dim small ptc-empty">{empty}</p> : null;
  return (
    <div className="ptc">
      {sets.slice(0, 6).map((s, i) => {
        const mon = byId[idOf(s.species)];
        const types = mon?.types || [];
        const nat = alignments?.[s.nature];
        return (
          <div key={`${s.species}-${i}`} className="ptc-card"
            style={{ '--t1': TYPE_HEX[types[0]], '--t2': TYPE_HEX[types[1]] || TYPE_HEX[types[0]] }}>
            <div className="ptc-head">
              <BattleSprite species={s.species} size={64} />
              <div className="ptc-id">
                <div className="ptc-name" title={s.species}>{s.nickname ? `${s.nickname} (${mon?.name || s.species})` : (mon?.name || s.species)}</div>
                <div className="ptc-types">{types.map((t) => <TypeChip key={t} t={t} />)}</div>
              </div>
            </div>
            <div className="ptc-item" title={s.item || 'no item'}>
              {s.item ? <><ItemIcon name={s.item} size={20} /> <span>{s.item}</span></> : <span className="dim">no item</span>}
            </div>
            <div className="ptc-meta small">
              {s.ability && <span title="Ability">{s.ability}</span>}
              {s.nature && (
                <span title={nat?.boost ? `+${nat.boost} −${nat.reduce}` : 'neutral'}>
                  <span className="warn">{s.nature}</span>
                </span>
              )}
            </div>
            {/* All six stats in fixed cells, so every card has the same rows. */}
            <div className="ptc-spread mono small" title="Stat Points">
              {Object.keys(STAT).map((stat) => {
                const n = Number((s.spread.split('/').map((x) => x.trim().split(/\s+/)).find(([, k]) => k === stat) || [0])[0]) || 0;
                return <span key={stat} className={n ? '' : 'zero'}><b>{n}</b> {stat}</span>;
              })}
            </div>
            <ul className="ptc-moves small">
              {[...s.moves, '', '', '', ''].slice(0, 4).map((mv, mi) => {
                if (!mv) return <li key={`empty-${mi}`} className="empty">&nbsp;</li>;
                const info = moveDb?.[mv];
                return (
                  <li key={mv} title={info?.short_desc} style={{ '--mt': TYPE_HEX[info?.type] || 'var(--border)' }}>
                    <CategoryIcon category={info?.category} /> {mv}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
