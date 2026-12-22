'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { allQuestions, choices, type TestContent, type Question, type QuestionGroup } from '@/lib/tests';
import { duration, read, write, type Annotation, type Progress } from '@/lib/storage';
import Modal from './Modal';
type Settings = { size: 'regular' | 'large' | 'extra'; scheme: 'light' | 'dark' | 'yellow' };
type SelectionRange = { start: number; end: number; x: number; y: number };
export default function Player({ content, progress, onChange, onSubmit, onExit }: { content: TestContent; progress: Progress; onChange: (p: Progress) => void; onSubmit: () => void; onExit: () => void }) {
  const [now, setNow] = useState(Date.now);
  const [dialog, setDialog] = useState<'settings' | 'help' | 'submit' | 'note' | 'clear' | null>(null);
  const [hidden, setHidden] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [settings, setSettings] = useState<Settings>({ size: 'regular', scheme: 'light' });
  const [settingsError, setSettingsError] = useState('');
  const [split, setSplit] = useState(50);
  const [selection, setSelection] = useState<SelectionRange | null>(null);
  const [note, setNote] = useState('');
  const passageRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const hideRef = useRef<HTMLDialogElement>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const questions = allQuestions(content);
  const sectionIndex = Math.max(0, content.sections.findIndex(s => s.questionGroups.some(g => g.questions.some(q => q.number === progress.current))));
  const section = content.sections[sectionIndex];
  const seconds = Math.max(0, Math.ceil((progress.deadline - now) / 1000));
  const answered = questions.filter(q => progress.answers[q.number]?.trim()).length;
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    setCanFullscreen(!!document.fullscreenEnabled);
    const change = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    try { const saved = read<Settings>('settings', 'display', { size: 'regular', scheme: 'light' }); if (['regular', 'large', 'extra'].includes(saved.size) && ['light', 'dark', 'yellow'].includes(saved.scheme)) setSettings(saved); } catch { setSettingsError('Display preferences could not be restored.'); }
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); document.removeEventListener('fullscreenchange', change); };
  }, []);
  useEffect(() => {
    const hiddenDialog = hideRef.current;
    if (hidden) hiddenDialog?.showModal();
    return () => hiddenDialog?.close();
  }, [hidden]);
  useEffect(() => {
    setSelection(null);
    requestAnimationFrame(() => document.getElementById(`question-${progress.current}`)?.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
  }, [progress.current]);
  useEffect(() => { if (paneRef.current) paneRef.current.scrollTop = 0; }, [sectionIndex]);
  useEffect(() => {
    const handler = () => {
      const sel = window.getSelection();
      const passage = passageRef.current;
      if (!sel || !sel.rangeCount || sel.isCollapsed || !passage) return;
      const range = sel.getRangeAt(0);
      if (!passage.contains(range.startContainer) || !passage.contains(range.endContainer)) return;
      const before = range.cloneRange(); before.selectNodeContents(passage); before.setEnd(range.startContainer, range.startOffset);
      const start = before.toString().length;
      const rect = range.getBoundingClientRect();
      setSelection({ start, end: start + range.toString().length, x: Math.max(8, Math.min(rect.left, window.innerWidth - 310)), y: Math.max(90, Math.min(rect.bottom + 8, window.innerHeight - 170)) });
    };
    document.addEventListener('selectionchange', handler);
    return () => document.removeEventListener('selectionchange', handler);
  }, []);
  function change(patch: Partial<Progress>) { onChange({ ...progressRef.current, ...patch }); }
  function jump(number: number) { if (number >= 1 && number <= 40) change({ current: number }); }
  function updateSettings(next: Settings) { setSettings(next); try { write('settings', 'display', next); setSettingsError(''); } catch { setSettingsError('Settings apply now but could not be saved.'); } }
  function annotate(noteText?: string) {
    if (!selection) return;
    const annotation: Annotation = { id: crypto.randomUUID(), section: sectionIndex, start: selection.start, end: selection.end, ...(noteText ? { note: noteText } : {}) };
    change({ annotations: [...progress.annotations.filter(a => a.section !== sectionIndex || a.end <= selection.start || a.start >= selection.end), annotation] });
    setSelection(null); window.getSelection()?.removeAllRanges(); setDialog(null);
  }
  function clearSelected() {
    if (!selection) return;
    change({ annotations: progress.annotations.filter(a => a.section !== sectionIndex || a.end <= selection.start || a.start >= selection.end) });
    setSelection(null); window.getSelection()?.removeAllRanges();
  }
  function passageNodes() {
    const annotations = progress.annotations.filter(a => a.section === sectionIndex).sort((a, b) => a.start - b.start);
    const nodes = []; let cursor = 0;
    for (const a of annotations) { nodes.push(section.passage.slice(cursor, a.start)); nodes.push(<mark key={a.id} className={a.note ? 'has-note' : ''} title={a.note || 'Highlighted'} onClick={() => { setSelection({ start: a.start, end: a.end, x: 24, y: 140 }); }}>{section.passage.slice(a.start, a.end)}</mark>); cursor = a.end; }
    nodes.push(section.passage.slice(cursor)); return nodes;
  }
  function answerControl(group: QuestionGroup, question: Question) {
    const value = progress.answers[question.number] ?? '';
    const setAnswer = (answer: string) => change({ answers: { ...progressRef.current.answers, [question.number]: answer }, current: question.number });
    const input = <input className="answer-input" aria-label={`Answer for question ${question.number}`} autoComplete="off" spellCheck={false} value={value} onChange={e => setAnswer(e.target.value)} />;
    if (group.type === 'matching') return <><p>{question.prompt}</p><select aria-label={`Answer for question ${question.number}`} value={value} onChange={e => setAnswer(e.target.value)}><option value="">Select an answer</option>{choices(group, question).map(option => <option key={option} value={option}>{option}</option>)}</select></>;
    if (['multiple-choice', 'true-false-not-given', 'yes-no-not-given'].includes(group.type)) return <><p>{question.prompt}</p><div className="radio-options">{choices(group, question).map(option => <label key={option}><input type="radio" name={`q-${question.number}`} value={option} checked={value === option} onChange={() => setAnswer(option)} /><span>{option}</span></label>)}</div><button className="clear-answer" disabled={!value} onClick={() => setAnswer('')}>Clear answer</button></>;
    const marker = group.type === 'completion' ? /_{3,}|\{\{answer\}\}/.exec(question.prompt) : null;
    if (marker) return <p className="inline-answer">{question.prompt.slice(0, marker.index)}{input}{question.prompt.slice(marker.index + marker[0].length)}</p>;
    return <><p>{question.prompt}</p>{input}</>;
  }
  return <div ref={rootRef} className={`test-screen scheme-${settings.scheme} text-${settings.size}`}><header className="test-topbar"><div className="test-identity"><strong>{content.id.toUpperCase()} <span>Reading</span></strong><small>General Training · Practice test</small></div><div className={`timer ${seconds <= 600 ? 'timer-warning' : ''} ${seconds <= 300 ? 'timer-urgent' : ''} ${(seconds <= 600 && seconds > 590) || (seconds <= 300 && seconds > 290) ? 'timer-flash' : ''}`} role="timer" aria-label={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds remaining`}><span aria-hidden="true">◷</span> {duration(seconds)}</div><span className="sr-only" role="status">{seconds <= 300 ? 'Five minutes or less remaining.' : seconds <= 600 ? 'Ten minutes or less remaining.' : ''}</span><div className="test-tools">{canFullscreen && <button onClick={async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await rootRef.current?.requestFullscreen(); } catch { setSettingsError('Full screen is not available in this browser context.'); setDialog('settings'); } }}>{fullscreen ? 'Exit full screen' : 'Full screen'}</button>}<button onClick={() => setHidden(true)}>Hide</button><button onClick={() => setDialog('settings')}>Settings</button><button onClick={() => setDialog('help')}>Help</button></div></header><div className="test-part-banner"><div><strong>Part {sectionIndex + 1}</strong><span>{section.instructions || section.title}</span></div><button onClick={() => setDialog('submit')}>Submit test</button></div><div className="reading-workspace" style={{ '--split': `${split}%` } as CSSProperties}><section ref={paneRef} className="passage-pane" aria-label={`Part ${sectionIndex + 1} passage`}><div className="pane-label">READING PASSAGE <span>Select text to highlight or add a note</span></div><h1>{section.passageTitle || section.title}</h1><div className="passage-text" ref={passageRef} onContextMenu={e => { if (selection) { e.preventDefault(); setSelection({ ...selection, x: Math.max(8, Math.min(e.clientX, window.innerWidth - 310)), y: Math.max(90, Math.min(e.clientY, window.innerHeight - 170)) }); } }}>{passageNodes()}</div>{progress.annotations.some(a => a.section === sectionIndex && a.note) && <aside className="passage-notes"><h2>Your notes</h2>{progress.annotations.filter(a => a.section === sectionIndex && a.note).map(a => <div key={a.id}><blockquote>{section.passage.slice(a.start, a.end)}</blockquote><p>{a.note}</p><button onClick={() => { setSelection({ start: a.start, end: a.end, x: 24, y: 140 }); setNote(a.note ?? ''); setDialog('note'); }}>Edit note</button><button onClick={() => change({ annotations: progress.annotations.filter(item => item.id !== a.id) })}>Remove</button></div>)}</aside>}</section><div className="split-divider" role="separator" aria-label="Resize passage and questions" aria-orientation="vertical" aria-valuenow={split} aria-valuemin={30} aria-valuemax={70} tabIndex={0} onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setSplit(v => Math.max(30, Math.min(70, v + (e.key === 'ArrowLeft' ? -2 : 2)))); } }} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) { const rect = e.currentTarget.parentElement!.getBoundingClientRect(); setSplit(Math.max(30, Math.min(70, (e.clientX - rect.left) / rect.width * 100))); } }} onPointerUp={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}><span>⋮</span></div><section className="questions-pane" aria-label={`Part ${sectionIndex + 1} questions`}><div className="pane-label">QUESTIONS <span>{answered} of 40 answered</span></div>{section.questionGroups.map((group, gi) => <div className="question-group" key={gi}><div className="instruction-banner"><h2>Questions {group.questions[0].number}{group.questions.length > 1 ? `–${group.questions.at(-1)!.number}` : ''}</h2><p>{group.instruction}</p></div>{group.type === 'matching' && <details className="shared-options"><summary>Shared options</summary><ul>{group.options?.map(o => <li key={o}>{o}</li>)}</ul></details>}{group.questions.map(question => <article key={question.number} id={`question-${question.number}`} className={`question ${progress.current === question.number ? 'active-question' : ''}`} onFocus={() => { if (progressRef.current.current !== question.number) jump(question.number); }} onClick={() => { if (progressRef.current.current !== question.number) jump(question.number); }}><strong className="question-number">{question.number}</strong><div className="question-body">{answerControl(group, question)}</div></article>)}</div>)}</section></div><footer className="test-navigation"><div className="part-tabs" role="tablist" aria-label="Reading parts">{content.sections.map((s, index) => { const qs = s.questionGroups.flatMap(g => g.questions); return <button key={s.id} role="tab" aria-selected={sectionIndex === index} onClick={() => jump(qs[0].number)} className={sectionIndex === index ? 'selected' : ''}>Part {index + 1}<span>{qs.filter(q => progress.answers[q.number]?.trim()).length} / {qs.length}</span></button>; })}<span className="autosave-label">✓ Answers saved automatically</span></div><div className="question-nav" aria-label="Question navigation">{questions.map(q => <button key={q.number} title={`Question ${q.number}${progress.flags.includes(q.number) ? ', marked for review' : ''}`} aria-label={`Question ${q.number}, ${progress.answers[q.number]?.trim() ? 'answered' : 'unanswered'}${progress.flags.includes(q.number) ? ', review' : ''}`} aria-current={progress.current === q.number ? 'step' : undefined} className={`${progress.answers[q.number]?.trim() ? 'answered' : ''} ${progress.current === q.number ? 'current' : ''} ${progress.flags.includes(q.number) ? 'flagged' : ''}`} onClick={() => jump(q.number)}><span>{q.number}</span></button>)}</div><div className="navigation-bottom"><label className="review-control"><input type="checkbox" checked={progress.flags.includes(progress.current)} onChange={e => change({ flags: e.target.checked ? [...progress.flags, progress.current] : progress.flags.filter(n => n !== progress.current) })} />Review <span>question {progress.current}</span></label><span className="nav-legend">Filled = answered <span>◯ = review</span></span><div className="navigation-arrows"><button aria-label="Previous question" disabled={progress.current === 1} onClick={() => jump(progress.current - 1)}>←</button><button aria-label="Next question" disabled={progress.current === 40} onClick={() => jump(progress.current + 1)}>→</button></div></div></footer>{selection && !dialog && <div className="selection-toolbar" role="toolbar" aria-label="Selected passage tools" style={{ left: selection.x, top: selection.y }} onPointerDown={e => e.preventDefault()}><button onClick={() => annotate()}>Highlight</button><button onClick={() => { setNote(progress.annotations.find(a => a.section === sectionIndex && a.start === selection.start && a.end === selection.end)?.note ?? ''); setDialog('note'); }}>Notes</button><button onClick={clearSelected}>Clear</button><button onClick={() => setDialog('clear')}>Clear all</button><button aria-label="Close selection tools" onClick={() => { setSelection(null); window.getSelection()?.removeAllRanges(); }}>✕</button></div>}{hidden && <dialog ref={hideRef} className="hide-overlay" aria-label="Test hidden" onCancel={() => setHidden(false)}><div><span className="eyebrow">YOUR TEST IS HIDDEN</span><h1>Take a moment.</h1><p>The timer is still running.</p><button autoFocus className="primary" onClick={() => setHidden(false)}>Resume test</button></div></dialog>}{dialog && <Modal title={dialog === 'settings' ? 'Display settings' : dialog === 'help' ? 'Test help' : dialog === 'submit' ? 'Submit your test?' : dialog === 'note' ? 'Passage note' : 'Clear all annotations?'} onClose={() => setDialog(null)}>{dialog === 'settings' && <><fieldset><legend>Text size</legend>{(['regular', 'large', 'extra'] as const).map((size, i) => <label className="setting-option" key={size}><input type="radio" name="size" checked={settings.size === size} onChange={() => updateSettings({ ...settings, size })} />{['Regular', 'Large', 'Extra large'][i]}</label>)}</fieldset><fieldset><legend>Colour scheme</legend>{(['light', 'dark', 'yellow'] as const).map((scheme, i) => <label className="setting-option" key={scheme}><input type="radio" name="scheme" checked={settings.scheme === scheme} onChange={() => updateSettings({ ...settings, scheme })} />{['Black on white', 'White on black', 'Yellow on black'][i]}</label>)}</fieldset>{settingsError && <p role="alert">{settingsError}</p>}</>}{dialog === 'help' && <><ul className="help-list"><li>Read on the left and answer on the right. Each side scrolls independently.</li><li>Drag the divider, or focus it and use the arrow keys, to resize the panels.</li><li>Use question numbers or Part tabs to navigate. Check Review to circle a question.</li><li>Select passage text for Highlight, Notes, Clear, or Clear all. You can also right-click a selection. Click a highlight to reopen its tools.</li><li>Answers and notes save in this browser. The timer keeps running while hidden, closed, or away.</li><li>After submission, your score appears first. Revealing answers requires confirmation.</li></ul><button onClick={onExit}>Return to library (timer continues)</button></>}{dialog === 'submit' && <><p>{answered < 40 ? `You have ${40 - answered} unanswered question${40 - answered === 1 ? '' : 's'}. Unanswered questions will be marked incorrect.` : 'You have answered all 40 questions.'}</p><p>Submitting ends this attempt. You can take another attempt any time.</p><div className="button-row"><button onClick={() => setDialog(null)}>Keep working</button><button className="primary" onClick={onSubmit}>Submit test</button></div></>}{dialog === 'note' && <><label htmlFor="note-text">Your note for the selected text</label><textarea id="note-text" autoFocus value={note} onChange={e => setNote(e.target.value)} rows={5} /><div className="button-row"><button onClick={() => setDialog(null)}>Cancel</button><button className="primary" disabled={!note.trim()} onClick={() => annotate(note.trim())}>Save note</button></div></>}{dialog === 'clear' && <><p>Remove every highlight and note from all three parts of this attempt?</p><div className="button-row"><button onClick={() => setDialog(null)}>Cancel</button><button className="primary" onClick={() => { change({ annotations: [] }); setSelection(null); setDialog(null); window.getSelection()?.removeAllRanges(); }}>Clear all</button></div></>}</Modal>}</div>;
}
