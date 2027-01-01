'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { partFor, matchingStyle, type Annotation, type Block, type StructuredContent } from '@/lib/structured';
import type { C19Draft } from '@/lib/c19';
import Modal from './Modal';
import NoteMark from './NoteMark';
import { listItemEvidence, locatedSegments, type Evidence } from '@/lib/evidence';
import { useReview, ReviewFeedback } from './ReviewFeedback';
import Divider, { usePaneRatio } from './Divider';
import { MatchingTable, ChooseMultiple, OptionBank, RadioQuestion, CompletionInput, MatchingDropdown, ShortAnswer } from './QuestionTypes';
type Selection = { anchors: Omit<Annotation, 'id'>[]; x: number; y: number };
export default function C19Reading({ content, draft, update, mobile, busy }: { content: StructuredContent; draft: C19Draft; update: (d: C19Draft) => void; mobile: string; busy: boolean }) {
  const reviewData = useReview();
  const [ratio, changeRatio] = usePaneRatio();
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
  useEffect(()=>{if(!reviewData?.evidence)return;const frame=requestAnimationFrame(()=>{const pane=root.current?.querySelector<HTMLElement>('.c19-passage');const mark=pane?.querySelector<HTMLElement>('mark.located-evidence');if(pane&&mark){const a=pane.getBoundingClientRect(),b=mark.getBoundingClientRect();pane.scrollTo({top:pane.scrollTop+b.top-a.top-pane.clientHeight/2+Math.min(b.height,pane.clientHeight)/2,behavior:'instant'});}});return()=>cancelAnimationFrame(frame);},[part,mobile,reviewData?.locateVersion]);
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
    if (!selection || (latest.current.annotations || []).length + selection.anchors.length > 2000) return;
    persist([...(latest.current.annotations || []), ...selection.anchors.map(a => ({ ...a, id: crypto.randomUUID(), ...(note ? { note } : {}) }))]);
    setSelection(null); window.getSelection()?.removeAllRanges();
  }
  function text(value: string, anchor: string, itemEvidence?: Pick<Evidence,'start'|'end'>): ReactNode {
    const e=reviewData?.evidence;
    const located=itemEvidence ?? (e&&anchor===`p${e.section}-${e.blockIndex}`?e:undefined);
    return <span data-anchor={anchor}>{locatedSegments(value,annotations.filter(a=>a.anchor===anchor),located).map(seg=><span key={seg.start}>{seg.located || seg.annotation?<NoteMark key={reviewData?.locateVersion} annotation={seg.annotation} className={seg.located ? `located-evidence ${seg.annotation ? 'user-highlight' : ''}` : ''} edit={a=>{setSelection(null);setEditing(a);setNote(a.note || '');}} remove={a=>persist(annotations.map(x=>x.id===a.id?{...x,note:undefined}:x))}>{seg.text}</NoteMark>:seg.text}</span>)}</span>;
  }
  function answer(n: number, value: string) { setSelection(null); const current = latest.current; const answers = [...current.answers]; answers[n - 1] = value; update({ ...current, current: n, answers }); }
  function focus(n: number) { if (latest.current.current !== n) update({ ...latest.current, current: n }); }
  function review(n: number) { if (reviewData) return <ReviewFeedback number={n} />; return <label className="c19-review"><input type="checkbox" aria-label={`Review question ${n}`} checked={draft.review.includes(n)} onChange={e => { const d = latest.current; update({ ...d, review: e.target.checked ? [...d.review, n] : d.review.filter(x => x !== n) }); }} />Review</label>; }
  function blank(n: number) { return <span className={`structured-gap ${draft.current === n ? 'active-gap' : ''}`} data-question={n}><CompletionInput number={n} value={draft.answers[n-1]} disabled={busy} focus={()=>focus(n)} answer={v=>answer(n,v)} />{review(n)}</span>; }
  function inline(value: string, anchor: string, gap: (n: number) => ReactNode = blank): ReactNode { return value.split(/(\{\{\d+\}\})/g).map((piece, i) => /^\{\{\d+\}\}$/.test(piece) ? <span key={i}>{gap(Number(piece.slice(2, -2)))}</span> : <span key={i}>{text(piece, `${anchor}-${i}`)}</span>); }
  function blocks(items: Block[], prefix: string, gaps = false, gap: (n: number) => ReactNode = blank) {
    const render = (value: string, key: string, located?: Pick<Evidence,'start'|'end'>) => gaps ? inline(value, key, gap) : text(value, key, located);
    return items.map((b, i) => { const key = `${prefix}-${i}`; const body = render(b.text || '', key);
      if (b.kind === 'heading') return <h2 key={key}>{body}</h2>;
      if (b.kind === 'subheading') return <h3 key={key}>{body}</h3>;
      if (b.kind === 'list') {
        const e = reviewData?.evidence;
        const located = listItemEvidence(b.items!, e && key === `p${e.section}-${e.blockIndex}` ? e : undefined);
        return <ul key={key}>{b.items!.map((item, j) => <li key={j}>{render(item, `${key}-${j}`, located[j])}</li>)}</ul>;
      }
      if (b.kind === 'table') return <div className="structured-table" key={key}><table><tbody>{b.rows!.map((row, j) => <tr key={j}>{row.map((cell, k) => <td key={k}>{render(cell, `${key}-${j}-${k}`)}</td>)}</tr>)}</tbody></table></div>;
      return <p key={key}>{b.label && <strong className="paragraph-label">{text(b.label, `${key}-label`)}</strong>}{body}</p>;
    });
  }
  const section = content.sections[part];
  return <><div ref={root} className={`c19-panes structured-panes mobile-${mobile}`} style={{ '--split': `${ratio}%` } as CSSProperties} onMouseUp={e=>{if((e.target as Element).closest('[data-anchor]') || !(e.target as Element).closest('button,input,select,.split-divider'))capture();}} onTouchEnd={e=>{if((e.target as Element).closest('[data-anchor]') || !(e.target as Element).closest('button,input,select,.split-divider'))setTimeout(capture,180);}} onKeyUp={capture} onContextMenu={e => { if (window.getSelection()?.toString()) { e.preventDefault(); capture(); } }}>
    <section className="c19-page-pane c19-passage" aria-label="Reading passage"><div className="pane-label">PART {part + 1} · READING TEXT<span>{reviewData ? 'Answers are read-only · Highlights and notes are editable' : 'Select words to highlight or add notes'}</span></div>{blocks(section.blocks, `p${part}`)}</section>
    <Divider ratio={ratio} change={changeRatio} /><section className="c19-answer-pane" aria-label="Questions"><div className="instruction-banner part-instruction"><strong>Part {part + 1}</strong><p>{text(`Read the text and answer questions ${section.groups[0].questions[0].number}–${section.groups.at(-1)!.questions.at(-1)!.number}. Follow the instructions for each group.`, `section-instruction-${part}`)}</p></div>{section.groups.map((g, gi) => <article className="question-group" key={`${part}-${gi}`}><div className="instruction-banner"><h2>{text(`Questions ${g.questions[0].number}–${g.questions.at(-1)!.number}`, `group-heading-${part}-${gi}`)}</h2><p>{text(g.instruction, `i${part}-${gi}`)}</p></div>{g.options && !g.choose && g.matchingStyle !== 'bank' && g.completionStyle !== 'bank' && <div className="structured-options"><strong>{text(g.title || 'Options', `title${part}-${gi}`)}</strong>{g.options.map(opt => <p key={opt.value}><strong>{opt.value}</strong> {text(opt.text, `o${part}-${gi}-${opt.value}`)}</p>)}</div>}
    {g.choose ? <ChooseMultiple group={g} answers={draft.answers} disabled={busy} render={text} review={review} setAnswers={values => { const d=latest.current; const answers=[...d.answers]; g.questions.forEach((q,i)=>{answers[q.number-1]=values[i] || '';}); update({...d,answers,current:g.questions[0].number}); }} /> : (g.matchingStyle === 'bank' || g.completionStyle === 'bank') ? <OptionBank group={g} answers={draft.answers} disabled={busy} answer={answer} render={text} review={review}>{g.blocks ? gap=><div className="completion-block">{blocks(g.blocks!,`g${part}-${gi}`,true,gap)}</div> : g.type === 'completion' ? gap=><ul>{g.questions.map(q=><li key={q.number}>{inline(q.prompt,`q${q.number}`,gap)}</li>)}</ul> : undefined}</OptionBank> : g.type === 'matching' && matchingStyle(g) === 'table' ? <MatchingTable group={g} answers={draft.answers} disabled={busy} answer={answer} render={text} review={review} /> : g.blocks ? <div className="completion-block">{blocks(g.blocks, `g${part}-${gi}`, true)}</div> : g.questions.map(q => <div data-question={q.number} key={q.number} className={`structured-question ${draft.current === q.number ? 'active-question' : ''}`} onFocus={() => focus(q.number)}>
      {g.type === 'completion' ? <ul className="sentence-completion"><li>{inline(q.prompt, `q${q.number}`)}</li></ul> : <><div className="structured-stem"><strong>{q.number}</strong><p>{text(q.prompt, `q${q.number}`)}</p>{review(q.number)}</div>
      {['mcq', 'tfng', 'ynng'].includes(g.type) ? <RadioQuestion lettered={g.type === 'mcq' && (q.options || g.options)?.every(o=>/^[A-Z]$/.test(o.value))} number={q.number} options={q.options || g.options || (g.type === 'tfng' ? ['TRUE','FALSE','NOT GIVEN'] : ['YES','NO','NOT GIVEN']).map(value=>({value,text:value}))} value={draft.answers[q.number-1]} disabled={busy} onChange={v=>answer(q.number,v)} render={text} /> : g.type === 'matching' ? <MatchingDropdown render={text} showOptions={!!q.options || !g.options} number={q.number} options={(q.options || g.options)!} value={draft.answers[q.number-1]} disabled={busy} onChange={v=>answer(q.number,v)} /> : <ShortAnswer number={q.number} value={draft.answers[q.number-1]} disabled={busy} focus={()=>focus(q.number)} answer={v=>answer(q.number,v)} />}</>}
    </div>)}</article>)}
    {annotations.some(a => a.note) && <aside className="passage-notes"><h2>My notes</h2>{annotations.filter(a => a.note).map(a => <div key={a.id}><p>{a.note}</p><small>{a.anchor.startsWith('p') ? 'Passage' : 'Questions'} · selected text</small><div><button onClick={() => { setEditing(a); setNote(a.note || ''); }}>Edit note</button><button onClick={() => persist(annotations.map(x => x.id === a.id ? {...x, note: undefined} : x))}>Delete note</button></div></div>)}</aside>}
    </section></div>
    {selection && <div role="toolbar" aria-label="Selection tools" className="selection-toolbar" style={{ left: selection.x, top: selection.y }} onMouseDown={e => e.preventDefault()}><button onClick={() => add()}>Highlight</button><button onClick={() => { setEditing('new'); setNote(''); }}>Notes</button><button onClick={() => { persist(annotations.filter(a => !selection.anchors.some(s => s.anchor === a.anchor && s.start < a.end && s.end > a.start))); setSelection(null); }}>Clear</button><button onClick={() => { persist([]); setSelection(null); }}>Clear all</button><button aria-label="Dismiss selection tools" onClick={() => setSelection(null)}>×</button></div>}
    {editing && <Modal title={editing === 'new' ? 'Add note' : 'Edit note'} onClose={() => setEditing(null)}><label>Note<textarea autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" aria-label="Note" value={note} onChange={e => setNote(e.target.value)} maxLength={5000} autoFocus /></label><button disabled={editing === 'new' && !note.trim()} onClick={() => { if (editing === 'new') add(note.trim()); else persist(annotations.map(a => a.id === editing.id ? { ...a, note: note.trim() || undefined } : a)); setEditing(null); }}>Save note</button></Modal>}
  </>;
}
