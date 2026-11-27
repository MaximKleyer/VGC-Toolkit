import React, { useContext, useEffect, useState } from 'react';
import { DataCtx } from '../App.jsx';
import { get, post, combatant } from '../api.js';

// Wolfe's "Identifying Weaknesses in a Team" applied to the working team, plus
// the local notes and transcript. Backed by POST /api/team/weakness and
// GET /api/notes/weaknesses.
const ICON = { pass: '✓', warn: '⚠', fail: '✗', info: 'ⓘ' };
const SECTIONS = [
  ['structural', 'Structural weaknesses'], ['luck', 'Exposure to luck'],
  ['metagame', 'Metagame weaknesses'], ['strength', 'Fundamental vs matchup strength'],
];
const GRADE_LABEL = { scary: 'Scary', difficult: 'Difficult', playable: 'Playable', comfortable: 'Comfortable' };
const GRADE_CLASS = { scary: 'danger', difficult: 'warn', playable: 'dim', comfortable: 'ok' };

function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// Just enough Markdown for the notes: headings, nested bullets and bold. Mermaid
// diagrams are skipped because the bullets around them say the same thing.
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (
    part.startsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : <span key={i}>{part}</span>
  ));
}

function NotesView({ text }) {
  const out = [];
  let fenced = false;
  text.split('\n').forEach((raw, i) => {
    const line = raw.trimEnd();
    if (line.startsWith('```')) { fenced = !fenced; return; }
    if (fenced || !line.trim()) return;
    const heading = line.match(/^(#+)\s+(.*)$/);
    const bullet = line.match(/^(\s*)- (.*)$/);
    if (heading) {
      out.push(<div key={i} className={heading[1].length <= 2 ? 'wk-h2' : 'wk-h3'}>{heading[2]}</div>);
    } else if (bullet) {
      out.push(<div key={i} className="wk-li" style={{ marginLeft: Math.floor(bullet[1].length / 4) * 14 }}>• {inline(bullet[2])}</div>);
    } else {
      out.push(<p key={i} className="wk-p">{inline(line)}</p>);
    }
  });
  return <div className="wk-notes small">{out}</div>;
}

export default function WeaknessReview({ slots }) {
  const { regulation } = useContext(DataCtx);
  const filled = slots.filter((s) => s.pokemonId && s.moves.some(Boolean));
  const key = useDebounced(JSON.stringify([regulation, filled.map((s) => [combatant(s), s.moves])]), 900);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notes, setNotes] = useState(null);
  const [view, setView] = useState(null);       // null | 'notes' | 'transcript'

  useEffect(() => { get('/notes/weaknesses').then(setNotes).catch(() => setNotes({})); }, []);

  useEffect(() => {
    if (filled.length < 2) { setResult(null); return; }
    setBusy(true);
    post('/team/weakness', {
      team: filled.map((s) => ({ pokemon: combatant(s), moves: s.moves.filter(Boolean) })),
      regulation,
    })
      .then((r) => { setResult(r); setError(null); })
      .catch((e) => setError(String(e.message || e)))
      .finally(() => setBusy(false));
  }, [key]); // eslint-disable-line

  const copyWorksheet = () => {
    if (!result) return;
    navigator.clipboard?.writeText(result.worksheet).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };
  const toggle = (which) => setView((v) => (v === which ? null : which));
  const visible = (result?.checks || []).filter((c) => showInfo || c.status !== 'info');
  const threats = result?.threats || [];
  const s = result?.summary || {};

  return (
    <section className="panel playbook">
      <div className="row">
        <h3 className="panel-title">Weakness review</h3>
        {result && (
          <span className="small">
            <span className="warn">{ICON.warn} {s.warn}</span>{' · '}
            <span className="danger">{ICON.fail} {s.fail}</span>
            {busy && <span className="dim"> · updating…</span>}
          </span>
        )}
        <span className="spacer" />
        <button onClick={() => toggle('notes')} disabled={!notes?.notes}>{view === 'notes' ? 'Hide notes' : 'Notes'}</button>
        <button onClick={() => toggle('transcript')} disabled={!notes?.transcript}>{view === 'transcript' ? 'Hide transcript' : 'Transcript'}</button>
        {result && <button onClick={copyWorksheet}>{copied ? 'Copied' : 'Copy worksheet'}</button>}
      </div>

      {notes && !notes.notes && !notes.transcript && (
        <p className="dim small">The notes aren't on this machine. Add them to <code>notes/wolfe/</code> to read them here.</p>
      )}
      {view && notes?.[view] && <NotesView text={notes[view]} />}

      {filled.length < 2 && (
        <p className="dim small">Add at least two Pokémon with moves to look for structural, luck and metagame weaknesses.</p>
      )}
      {error && <p className="danger small">{error}</p>}

      {result && (
        <>
          <p className="small dim">
            Theory finds candidates; only games against capable players confirm them. Grades are one-on-one estimates against
            the top ladder sets, using {result.data.label} ({result.data.regulation})
            {result.terrain !== 'none' ? `, with ${result.terrain} terrain up` : ''}.
          </p>
          {result.data.stale && (
            <p className="warn small">This ladder data is from Regulation {result.data.regulation}, not {result.regulation}, so these grades describe the older meta.</p>
          )}
          <label className="small dim">
            <input type="checkbox" checked={showInfo} onChange={(e) => setShowInfo(e.target.checked)} /> show informational checks
          </label>
          {SECTIONS.map(([id, label]) => {
            const rows = visible.filter((c) => c.section === id);
            if (!rows.length) return null;
            return (
              <div key={id} className="pb-section">
                <div className="pb-section-title small dim">{label}</div>
                {rows.map((c) => (
                  <div key={c.id} className={`pb-check pb-${c.status}`}>
                    <span className="pb-icon">{ICON[c.status]}</span>
                    <div>
                      <div className="pb-title">{c.title}</div>
                      {c.detail && <div className="pb-detail dim small">{c.detail}</div>}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
          <div className="pb-section">
            <div className="pb-section-title small dim">Top ladder sets by grade</div>
            {Object.keys(GRADE_LABEL).map((grade) => {
              const rows = threats.filter((r) => r.grade === grade);
              if (!rows.length) return null;
              return (
                <div key={grade} className="wk-grade small">
                  <b className={GRADE_CLASS[grade]}>{GRADE_LABEL[grade]} ({rows.length})</b>
                  {rows.map((r) => (
                    <span
                      key={r.id}
                      className="chip"
                      title={`Answers: ${r.answers.join(', ') || 'none'}\nOne-shots: ${r.victims.join(', ') || 'nobody'}`}
                    >
                      {r.name} {Math.round(r.usage)}%
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
