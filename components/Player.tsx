'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { allQuestions, choices, type TestContent, type Question, type QuestionGroup } from '@/lib/tests';
import { duration, read, write, type Annotation, type Progress } from '@/lib/storage';
import Modal from './Modal';
import Divider, { usePaneRatio } from './Divider';
import { CompletionInput, MatchingDropdown, RadioQuestion, MatchingTable, OptionBank } from './QuestionTypes';
type Settings = { size: 'regular' | 'large' | 'extra'; scheme: 'light' | 'dark' | 'yellow' };
type SelectionRange = { start: number; end: number; x: number; y: number; target: string; quote: string };
export default function Player({ content, progress, onChange, onSubmit, onExit, onStart, saved }: { content: TestContent; progress: Progress; onChange: (p: Progress) => void; onSubmit: () => void; onExit: () => void; onStart?: () => void; saved?: string }) {
  const [now, setNow] = useState(Date.now);
  const [dialog, setDialog] = useState<'settings' | 'help' | 'submit' | 'note' | 'clear' | null>(null);
  const [hidden, setHidden] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [settings, setSettings] = useState<Settings>({ size: 'regular', scheme: 'light' });
  const [settingsError, setSettingsError] = useState('');
  const [split, setSplit] = usePaneRatio();
  const [selection, setSelection] = useState<SelectionRange | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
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
  const seconds = onStart ? 3600 : Math.max(0, Math.min(3600, Math.ceil((progress.deadline - now) / 1000)));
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
    const firstInGroup = section.questionGroups.some(group => group.questions[0].number === progress.current);
    requestAnimationFrame(() => document.getElementById(`${firstInGroup ? 'group' : 'question'}-${progress.current}`)?.scrollIntoView({ block: 'start', behavior: 'instant' }));
  }, [progress.current]);
  useEffect(() => { if (paneRef.current) paneRef.current.scrollTop = 0; }, [sectionIndex]);
  useEffect(() => {
    const handler = () => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return;
      const range = sel.getRangeAt(0);
      const element = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer as Element : range.startContainer.parentElement;
      const passage = element?.closest<HTMLElement>('[data-annotation-target]');
      if (!passage || !rootRef.current?.contains(passage) || !passage.contains(range.endContainer)) return;
      const before = range.cloneRange(); before.selectNodeContents(passage); before.setEnd(range.startContainer, range.startOffset);
      const start = before.toString().length;
      const rect = range.getBoundingClientRect();
      setSelection({ start, end: start + range.toString().length, target: passage.dataset.annotationTarget!, quote: range.toString(), x: Math.max(8, Math.min(rect.left, window.innerWidth - 310)), y: Math.max(90, Math.min(rect.bottom + 8, window.innerHeight - 170)) });
    };
    document.addEventListener('selectionchange', handler);
    return () => document.removeEventListener('selectionchange', handler);
  }, []);
  useEffect(() => {
    const close = (event: MouseEvent) => { if (!(event.target as Element).closest('.selection-toolbar, mark')) setMenuOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('click', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', escape); };
  }, []);
  function change(patch: Partial<Progress>) { onChange({ ...progressRef.current, ...patch }); }
  function jump(number: number) { if (number >= 1 && number <= 40) change({ current: number }); }
  function updateSettings(next: Settings) { setSettings(next); try { write('settings', 'display', next); setSettingsError(''); } catch { setSettingsError('Settings apply now but could not be saved.'); } }
  function annotate(noteText?: string) {
    if (!selection) return;
    const annotation: Annotation = { id: crypto.randomUUID(), section: sectionIndex, start: selection.start, end: selection.end, target: selection.target, quote: selection.quote, ...(noteText ? { note: noteText } : {}) };
    change({ annotations: [...progress.annotations.filter(a => a.section !== sectionIndex || (a.target ?? 'passage') !== selection.target || a.end <= selection.start || a.start >= selection.end), annotation] });
    setSelection(null); window.getSelection()?.removeAllRanges(); setDialog(null);
  }
  function clearSelected() {
    if (!selection) return;
    change({ annotations: progress.annotations.filter(a => a.section !== sectionIndex || (a.target ?? 'passage') !== selection.target || a.end <= selection.start || a.start >= selection.end) });
    setSelection(null); window.getSelection()?.removeAllRanges();
  }
  function annotatedText(text: string, target: string) {
    const annotations = progress.annotations.filter(a => a.section === sectionIndex && (a.target ?? 'passage') === target).sort((a, b) => a.start - b.start);
    const plain = (value: string) => target === 'passage' ? value.split(/(^[A-G](?=\n| — ))/gm).map((part,i)=>/^[A-G]$/.test(part)?<strong className="original-paragraph-label" key={i}>{part}</strong>:part) : value;
    const nodes = []; let cursor = 0;
    for (const a of annotations) {
      nodes.push(plain(text.slice(cursor, a.start)));
      nodes.push(<mark key={a.id} className={a.note ? 'has-note' : ''} title={a.note || 'Highlighted'} onClick={e => { e.preventDefault(); e.stopPropagation(); setSelection({ start: a.start, end: a.end, target, quote: text.slice(a.start, a.end), x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 220) }); setMenuOpen(true); }}>{text.slice(a.start, a.end)}</mark>);
      cursor = a.end;
    }
    nodes.push(plain(text.slice(cursor)));
    return <span data-annotation-target={target}>{nodes}</span>;
  }
  const isTable = (g: QuestionGroup) => g.type === 'matching' && (g.matchingStyle === 'table' || (!g.matchingStyle && g.options?.every(v=>/^[A-Z]$/.test(v))));
  function answerControl(group: QuestionGroup, question: Question) {
    const value = progress.answers[question.number] ?? '';
    const setAnswer = (answer: string) => change({ answers: { ...progressRef.current.answers, [question.number]: answer }, current: question.number });
    const input = <CompletionInput number={question.number} value={value} focus={()=>jump(question.number)} answer={setAnswer} />;
    if (group.type === 'matching') return <><p>{annotatedText(question.prompt, `question-${question.number}`)}</p><MatchingDropdown number={question.number} options={choices(group,question).map(value=>({value,text:value}))} value={value} onChange={setAnswer} /></>;
    if (['multiple-choice', 'true-false-not-given', 'yes-no-not-given'].includes(group.type)) return <><p>{annotatedText(question.prompt, `question-${question.number}`)}</p><RadioQuestion number={question.number} options={choices(group,question).map(value=>({value,text:value}))} value={value} onChange={setAnswer} render={(text)=>annotatedText(text, `option-${question.number}-${text}`)} /></>;
    const marker = group.type === 'completion' ? /_{3,}|\{\{answer\}\}/.exec(question.prompt) : null;
    if (marker) return <p className="inline-answer">{annotatedText(question.prompt.slice(0, marker.index), `before-${question.number}`)}{input}{annotatedText(question.prompt.slice(marker.index + marker[0].length), `after-${question.number}`)}</p>;
    return <><p>{annotatedText(question.prompt, `question-${question.number}`)}</p>{input}</>;
  }
  return <div ref={rootRef} onContextMenu={e => { if (selection && window.getSelection()?.toString() === selection.quote) { e.preventDefault(); setSelection({ ...selection, x: Math.max(8, Math.min(e.clientX, window.innerWidth - 230)), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 220)) }); setMenuOpen(true); } }} className={`test-screen scheme-${settings.scheme} text-${settings.size}`}><header className="test-topbar"><div className="test-identity"><strong>IELTS General Training <span>Reading</span></strong><small>Candidate: Practice candidate</small></div><div className={`timer ${seconds <= 600 ? 'timer-warning' : ''} ${seconds <= 300 ? 'timer-urgent' : ''} ${(seconds <= 600 && seconds > 590) || (seconds <= 300 && seconds > 290) ? 'timer-flash' : ''}`} role="timer" aria-label={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds remaining`}><span aria-hidden="true">◷</span> {duration(seconds)}</div><span className="sr-only" role="status">{seconds <= 300 ? 'Five minutes or less remaining.' : seconds <= 600 ? 'Ten minutes or less remaining.' : ''}</span><div className="test-tools"><span className="save-status" aria-live="polite">{saved === 'Saved' ? '✓ Saved' : saved}</span><button disabled={!canFullscreen} title={!canFullscreen ? "Full screen is unavailable in this browser" : undefined} onClick={async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await rootRef.current?.requestFullscreen(); } catch { setSettingsError('Full screen is not available in this browser context.'); setDialog('settings'); } }}>{fullscreen ? 'Exit full screen' : 'Full screen'}</button>{!onStart && <button onClick={() => setHidden(true)}>Hide</button>}<button onClick={() => setDialog('settings')}>Settings</button><button onClick={() => setDialog('help')}>Help</button></div></header>{onStart ? <main className="exam-information"><h1>Reading</h1><h2>Time allowed: 60 minutes</h2><h2>Instructions to candidates</h2><ul><li>Answer all 40 questions. There are three parts.</li><li>Read each question carefully and follow the word limit where given.</li><li>You may answer questions in any order, change your answers or leave a question blank.</li><li>Use Review to mark questions you want to check again.</li><li>Your answers are saved automatically. The test ends when the time runs out.</li></ul><h2>Information for candidates</h2><p>Each correct answer receives one mark.</p><p>Your timer starts when you select Start test.</p><div className="button-row"><button onClick={onExit}>Back</button><button className="primary" onClick={onStart}>Start test</button></div></main> : <><div className="test-part-banner"><div><strong>Part {sectionIndex + 1}</strong><span>{section.instructions || section.title}</span></div><button onClick={() => setDialog('submit')}>Submit test</button></div><div className="reading-workspace" style={{ '--split': `${split}%` } as CSSProperties}><section ref={paneRef} className="passage-pane" aria-label={`Part ${sectionIndex + 1} passage`}><div className="pane-label">READING PASSAGE <span>Select text and right-click for tools</span></div><h1>{section.passageTitle || section.title}</h1><div className="passage-text" ref={passageRef}>{annotatedText(section.passage, 'passage')}</div>{progress.annotations.some(a => a.section === sectionIndex && a.note) && <aside className="passage-notes"><h2>Your notes</h2>{progress.annotations.filter(a => a.section === sectionIndex && a.note).map(a => <div key={a.id}><blockquote>{a.quote ?? section.passage.slice(a.start, a.end)}</blockquote><p>{a.note}</p><button onClick={() => { setSelection({ start: a.start, end: a.end, target: a.target ?? 'passage', quote: a.quote ?? section.passage.slice(a.start, a.end), x: 24, y: 140 }); setNote(a.note ?? ''); setDialog('note'); }}>Edit note</button><button onClick={() => change({ annotations: progress.annotations.filter(item => item.id !== a.id) })}>Remove</button></div>)}</aside>}</section><Divider ratio={split} change={setSplit} /><section className="questions-pane" aria-label={`Part ${sectionIndex + 1} questions`}><div className="pane-label">QUESTIONS <span>{answered} of 40 answered</span></div>{section.questionGroups.map((group, gi) => <div className="question-group" id={`group-${group.questions[0].number}`} key={gi}><div className="instruction-banner"><h2>Questions {group.questions[0].number}{group.questions.length > 1 ? `–${group.questions.at(-1)!.number}` : ''}</h2><p>{annotatedText(group.instruction, `instruction-${gi}`)}</p></div>{group.type === 'matching' && !isTable(group) && group.matchingStyle !== 'bank' && <div className="shared-options"><ul>{group.options?.map(o => <li key={o}>{o}</li>)}</ul></div>}{isTable(group) || group.matchingStyle === 'bank' ? (()=>{ const Component=isTable(group)?MatchingTable:OptionBank; return <Component group={{type:'matching',instruction:group.instruction,questions:group.questions.map(q=>({number:q.number,prompt:q.prompt})),options:group.options!.map(value=>({value,text:value}))}} answers={Array.from({length:40},(_,i)=>progress.answers[i+1] || '')} answer={(n,v)=>change({answers:{...progressRef.current.answers,[n]:v},current:n})} render={(text,key)=>annotatedText(text,key)} review={n=><label className="c19-review"><input type="checkbox" aria-label={`Review question ${n}`} checked={progress.flags.includes(n)} onChange={e=>change({flags:e.target.checked?[...progressRef.current.flags,n]:progressRef.current.flags.filter(v=>v!==n)})} />Review</label>} />; })() : group.questions.map(question => <article key={question.number} id={`question-${question.number}`} className={`question ${progress.current === question.number ? 'active-question' : ''}`} onFocus={() => { if (progressRef.current.current !== question.number) jump(question.number); }} onClick={() => { if (!window.getSelection()?.isCollapsed) return; if (progressRef.current.current !== question.number) jump(question.number); }}><strong className="question-number">{question.number}</strong><div className="question-body">{answerControl(group, question)}</div></article>)}</div>)}</section></div><footer className="test-navigation"><div className="part-tabs" role="tablist" aria-label="Reading parts">{content.sections.map((s, index) => { const qs = s.questionGroups.flatMap(g => g.questions); return <button key={s.id} role="tab" aria-selected={sectionIndex === index} onClick={() => jump(qs[0].number)} className={sectionIndex === index ? 'selected' : ''}>Part {index + 1}<span>{qs.filter(q => progress.answers[q.number]?.trim()).length} of {qs.length}</span></button>; })}<span className="autosave-label">{saved}</span></div><div className="question-nav" aria-label="Question navigation">{section.questionGroups.flatMap(g=>g.questions).map(q => <button key={q.number} title={`Question ${q.number}${progress.flags.includes(q.number) ? ', marked for review' : ''}`} aria-label={`Question ${q.number}, ${progress.answers[q.number]?.trim() ? 'answered' : 'unanswered'}${progress.flags.includes(q.number) ? ', review' : ''}`} aria-current={progress.current === q.number ? 'step' : undefined} className={`${progress.answers[q.number]?.trim() ? 'answered' : ''} ${progress.current === q.number ? 'current' : ''} ${progress.flags.includes(q.number) ? 'flagged' : ''}`} onClick={() => jump(q.number)}><span>{q.number}</span></button>)}</div><div className="navigation-bottom"><label className="review-control"><input type="checkbox" checked={progress.flags.includes(progress.current)} onChange={e => change({ flags: e.target.checked ? [...progress.flags, progress.current] : progress.flags.filter(n => n !== progress.current) })} />Review <span>question {progress.current}</span></label><span className="small">◷ {duration(seconds)}</span><button onClick={()=>setDialog('submit')}>Finish section</button><button onClick={()=>setHidden(true)}>Pause</button><button onClick={onExit}>Exit</button><div className="navigation-arrows"><button aria-label="Previous question" disabled={progress.current === 1} onClick={() => jump(progress.current - 1)}>←</button><button aria-label="Next question" disabled={progress.current === 40} onClick={() => jump(progress.current + 1)}>→</button></div></div></footer></>}{selection && menuOpen && !dialog && <div className="selection-toolbar" role="toolbar" aria-label="Selected text tools" style={{ left: selection.x, top: selection.y }} onPointerDown={e => e.preventDefault()}><button onClick={() => annotate()}>Highlight</button><button onClick={() => { setNote(progress.annotations.find(a => a.section === sectionIndex && (a.target ?? 'passage') === selection.target && a.start === selection.start && a.end === selection.end)?.note ?? ''); setDialog('note'); }}>Notes</button><button onClick={clearSelected}>Clear</button><button onClick={() => setDialog('clear')}>Clear all</button><button aria-label="Close selection tools" onClick={() => { setSelection(null); window.getSelection()?.removeAllRanges(); }}>✕</button></div>}{hidden && <dialog ref={hideRef} className="hide-overlay" aria-label="Test hidden" onCancel={() => setHidden(false)}><div><h1>Test hidden</h1><p>The timer is still running.</p><button autoFocus className="primary" onClick={() => setHidden(false)}>Resume test</button></div></dialog>}{dialog && <Modal title={dialog === 'settings' ? 'Display settings' : dialog === 'help' ? 'Test help' : dialog === 'submit' ? 'Submit your test?' : dialog === 'note' ? 'Text note' : 'Clear all annotations?'} onClose={() => setDialog(null)}>{dialog === 'settings' && <><fieldset><legend>Text size</legend>{(['regular', 'large', 'extra'] as const).map((size, i) => <label className="setting-option" key={size}><input type="radio" name="size" checked={settings.size === size} onChange={() => updateSettings({ ...settings, size })} />{['Regular', 'Large', 'Extra Large'][i]}</label>)}</fieldset><fieldset><legend>Colour scheme</legend>{(['light', 'dark', 'yellow'] as const).map((scheme, i) => <label className="setting-option" key={scheme}><input type="radio" name="scheme" checked={settings.scheme === scheme} onChange={() => updateSettings({ ...settings, scheme })} />{['Black on White', 'White on Black', 'Yellow on Black'][i]}</label>)}</fieldset>{settingsError && <p role="alert">{settingsError}</p>}</>}{dialog === 'help' && <><ul className="help-list"><li>Read on the left and answer on the right. Each side scrolls independently.</li><li>Drag the divider, or focus it and use the arrow keys, to resize the panels.</li><li>Use question numbers or Part tabs to navigate. Check Review to circle a question.</li><li>Select text in a passage or question and right-click for Highlight, Notes, Clear or Clear all. Click a highlight to reopen its tools. You can copy passage text and paste it into an answer box using your usual keyboard shortcuts.</li><li>Multiple choice: select one option. TRUE/FALSE/NOT GIVEN: decide whether a statement agrees with the text, contradicts it, or has no information. YES/NO/NOT GIVEN: do the same for the writer’s views or claims.</li><li>Matching: select an option from the list. Completion and short answers: type your answer and follow the word or number limit in the instructions. You can clear an answer and leave it blank.</li><li>Answers and notes save in this browser. The timer keeps running while hidden, closed, or away.</li><li>Submission opens the red/green review immediately, with correct answers and 解析 explanations.</li></ul><button onClick={onExit}>{onStart ? 'Return to library' : 'Return to library (timer continues)'}</button></>}{dialog === 'submit' && <><p>{answered < 40 ? `You have ${40 - answered} unanswered question${40 - answered === 1 ? '' : 's'}. Unanswered questions will be marked incorrect.` : 'You have answered all 40 questions.'}</p><p>Submitting ends this attempt. You can take another attempt any time.</p><div className="button-row"><button onClick={() => setDialog(null)}>Keep working</button><button className="primary" onClick={onSubmit}>Submit test</button></div></>}{dialog === 'note' && <><label htmlFor="note-text">Your note for the selected text</label><textarea id="note-text" autoFocus value={note} onChange={e => setNote(e.target.value)} rows={5} /><div className="button-row"><button onClick={() => setDialog(null)}>Cancel</button><button className="primary" disabled={!note.trim()} onClick={() => annotate(note.trim())}>Save note</button></div></>}{dialog === 'clear' && <><p>Remove every highlight and note from all three parts of this attempt?</p><div className="button-row"><button onClick={() => setDialog(null)}>Cancel</button><button className="primary" onClick={() => { change({ annotations: [] }); setSelection(null); setDialog(null); window.getSelection()?.removeAllRanges(); }}>Clear all</button></div></>}</Modal>}</div>;
}
