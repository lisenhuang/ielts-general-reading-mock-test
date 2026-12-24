'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { annotationSegments, partFor, type Annotation, type Block, type StructuredContent } from '@/lib/structured';
import type { C19Draft } from '@/lib/c19';
import Modal from './Modal';
type Selection = { anchors: Omit<Annotation, 'id'>[]; x: number; y: number };
export default function C19Reading({ content, draft, update, mobile, busy }: { content: StructuredContent; draft: C19Draft; update: (d: C19Draft) => void; mobile: string; busy: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [editing, setEditing] = useState<Annotation | 'new' | null>(null);
  const [note, setNote] = useState('');
  const part = partFor(draft.current);
  const annotations = draft.annotations || [];
  const latest = useRef(draft); latest.current = draft;
  useEffect(() => {
    const el = root.current?.querySelector<HTMLElement>(`[data-question="${draft.current}"]`);
    if ([1,15,28].includes(draft.current)) root.current?.querySelector('.c19-answer-pane')?.scrollTo(0, 0);
    else el?.scrollIntoView({ block: 'nearest' });
    setSelection(null);
  }, [draft.current]);
  useEffect(() => { root.current?.querySelector('.c19-passage')?.scrollTo(0, 0); }, [part]);
  function capture() {
    const sel = window.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed || !root.current?.contains(sel.anchorNode) || !root.current.contains(sel.focusNode)) return;
    const range = sel.getRangeAt(0);
    const anchors: Omit<Annotation, 'id'>[] = [];
    root.current.querySelectorAll<HTMLElement>('[data-anchor]').forEach(el => {
      if (!range.intersectsNode(el)) return;
      const within = range.cloneRange();
      if (!el.contains(range.startContainer)) within.setStart(el, 0);
      if (!el.contains(range.endContainer)) within.setEnd(el, el.childNodes.length);
      const prefix = document.createRange(); prefix.selectNodeContents(el); prefix.setEnd(within.startContainer, within.startOffset);
      const start = prefix.toString().length, end = start + within.toString().length;
      if (end > start) anchors.push({ anchor: el.dataset.anchor!, start, end });
    });
    if (anchors.length) { const box = range.getBoundingClientRect(); setSelection({ anchors, x: Math.max(8, Math.min(innerWidth - 300, box.left)), y: Math.max(80, Math.min(innerHeight - 190, box.bottom + 8)) }); }
  }
  const persist = (next: Annotation[]) => update({ ...latest.current, annotations: next });
  function add(note?: string) {
    if (!selection) return;
    persist([...(latest.current.annotations || []), ...selection.anchors.map(a => ({ ...a, id: crypto.randomUUID(), ...(note ? { note } : {}) }))]);
    setSelection(null); window.getSelection()?.removeAllRanges();
  }
  function text(value: string, anchor: string): ReactNode {
    return <span data-anchor={anchor}>{annotationSegments(value, annotations.filter(a => a.anchor === anchor)).map(seg => seg.marked ? <mark key={seg.start} title={annotations.find(a => a.anchor === anchor && a.start <= seg.start && a.end >= seg.end && a.note)?.note}>{seg.text}</mark> : <span key={seg.start}>{seg.text}</span>)}</span>;
  }
  function answer(n: number, value: string) { const current = latest.current; const answers = [...current.answers]; answers[n - 1] = value; update({ ...current, current: n, answers }); }
  function focus(n: number) { if (latest.current.current !== n) update({ ...latest.current, current: n }); }
  function review(n: number) { return <label className="c19-review"><input type="checkbox" aria-label={`Review question ${n}`} checked={draft.review.includes(n)} onChange={e => { const d = latest.current; update({ ...d, review: e.target.checked ? [...d.review, n] : d.review.filter(x => x !== n) }); }} />Review</label>; }
  function blank(n: number) { return <span className={`structured-gap ${draft.current === n ? 'active-gap' : ''}`} data-question={n}><strong>{n}</strong><input className="answer-input" aria-label={`Answer for question ${n}`} value={draft.answers[n - 1]} onFocus={() => focus(n)} onChange={e => answer(n, e.target.value)} maxLength={500} autoComplete="off" spellCheck={false} disabled={busy} />{review(n)}</span>; }
  function inline(value: string, anchor: string): ReactNode { return value.split(/(\{\{\d+\}\})/g).map((piece, i) => /^\{\{\d+\}\}$/.test(piece) ? <span key={i}>{blank(Number(piece.slice(2, -2)))}</span> : <span key={i}>{text(piece, `${anchor}-${i}`)}</span>); }
  function blocks(items: Block[], prefix: string, gaps = false) {
    const render = (value: string, key: string) => gaps ? inline(value, key) : text(value, key);
    return items.map((b, i) => { const key = `${prefix}-${i}`; const body = render(b.text || '', key);
      if (b.kind === 'heading') return <h2 key={key}>{body}</h2>;
      if (b.kind === 'subheading') return <h3 key={key}>{body}</h3>;
      if (b.kind === 'list') return <ul key={key}>{b.items!.map((item, j) => <li key={j}>{render(item, `${key}-${j}`)}</li>)}</ul>;
      if (b.kind === 'table') return <div className="structured-table" key={key}><table><tbody>{b.rows!.map((row, j) => <tr key={j}>{row.map((cell, k) => <td key={k}>{render(cell, `${key}-${j}-${k}`)}</td>)}</tr>)}</tbody></table></div>;
      return <p key={key}>{b.label && <strong className="paragraph-label">{b.label}</strong>}{body}</p>;
    });
  }
  const section = content.sections[part];
  return <><div ref={root} className={`c19-panes structured-panes mobile-${mobile}`} onMouseUp={capture} onTouchEnd={() => setTimeout(capture, 180)} onContextMenu={e => { if (window.getSelection()?.toString()) { e.preventDefault(); capture(); } }}>
    <section className="c19-page-pane c19-passage" aria-label="Reading passage"><div className="pane-label">PART {part + 1} · READING TEXT<span>Select words to highlight or add notes</span></div>{blocks(section.blocks, `p${part}`)}</section>
    <section className="c19-answer-pane" aria-label="Questions">{section.groups.map((g, gi) => <article className="question-group" key={`${part}-${gi}`}><div className="instruction-banner"><h2>Questions {g.questions[0].number}–{g.questions.at(-1)!.number}</h2><p>{text(g.instruction, `i${part}-${gi}`)}</p></div>{g.options && <div className="structured-options"><strong>{g.title || 'Options'}</strong>{g.options.map(opt => <p key={opt.value}><strong>{opt.value}</strong> {text(opt.text, `o${part}-${gi}-${opt.value}`)}</p>)}</div>}
    {g.blocks ? <div className="completion-block">{blocks(g.blocks, `g${part}-${gi}`, true)}</div> : g.questions.map(q => <div data-question={q.number} key={q.number} className={`structured-question ${draft.current === q.number ? 'active-question' : ''}`} onFocus={() => focus(q.number)}>
      {g.type === 'completion' ? <p>{inline(q.prompt, `q${q.number}`)}</p> : <><div className="structured-stem"><strong>{q.number}</strong><p>{text(q.prompt, `q${q.number}`)}</p>{review(q.number)}</div>
      {['mcq', 'tfng', 'ynng'].includes(g.type) ? <div role="radiogroup" aria-label={`Answer for question ${q.number}`} className="radio-options">{(q.options || (g.type === 'tfng' ? ['TRUE', 'FALSE', 'NOT GIVEN'] : ['YES', 'NO', 'NOT GIVEN']).map(v => ({ value: v, text: v }))).map(opt => <label key={opt.value}><input type="radio" name={`q${q.number}`} value={opt.value} checked={draft.answers[q.number - 1] === opt.value} disabled={busy} onChange={() => answer(q.number, opt.value)} /><span>{g.type === 'mcq' && <strong>{opt.value} </strong>}{text(opt.text, `q${q.number}-${opt.value}`)}</span></label>)}<button className="clear-answer" onClick={() => answer(q.number, '')}>Clear answer</button></div> : g.type === 'matching' ? <select aria-label={`Answer for question ${q.number}`} value={draft.answers[q.number - 1]} onChange={e => answer(q.number, e.target.value)} disabled={busy}><option value="">Select an answer</option>{(q.options || g.options)!.map(opt => <option key={opt.value} value={opt.value}>{opt.value} — {opt.text}</option>)}</select> : <input className="answer-input" aria-label={`Answer for question ${q.number}`} value={draft.answers[q.number - 1]} maxLength={500} onChange={e => answer(q.number, e.target.value)} disabled={busy} />}</>}
    </div>)}</article>)}
    {annotations.some(a => a.note) && <aside className="passage-notes"><h2>My notes</h2>{annotations.filter(a => a.note).map(a => <div key={a.id}><p>{a.note}</p><small>{a.anchor.startsWith('p') ? 'Passage' : 'Questions'} · selected text</small><div><button onClick={() => { setEditing(a); setNote(a.note || ''); }}>Edit note</button><button onClick={() => persist(annotations.filter(x => x.id !== a.id))}>Delete note</button></div></div>)}</aside>}
    </section></div>
    {selection && <div role="toolbar" aria-label="Selection tools" className="selection-toolbar" style={{ left: selection.x, top: selection.y }} onMouseDown={e => e.preventDefault()}><button onClick={() => add()}>Highlight</button><button onClick={() => { setEditing('new'); setNote(''); }}>Notes</button><button onClick={() => { persist(annotations.filter(a => !selection.anchors.some(s => s.anchor === a.anchor && s.start < a.end && s.end > a.start))); setSelection(null); }}>Clear</button><button onClick={() => { persist([]); setSelection(null); }}>Clear all</button><button aria-label="Dismiss selection tools" onClick={() => setSelection(null)}>×</button></div>}
    {editing && <Modal title={editing === 'new' ? 'Add note' : 'Edit note'} onClose={() => setEditing(null)}><label>Note<textarea aria-label="Note" value={note} onChange={e => setNote(e.target.value)} maxLength={5000} autoFocus /></label><button disabled={!note.trim()} onClick={() => { if (editing === 'new') add(note.trim()); else persist(annotations.map(a => a.id === editing.id ? { ...a, note: note.trim() } : a)); setEditing(null); }}>Save note</button></Modal>}
  </>;
}
