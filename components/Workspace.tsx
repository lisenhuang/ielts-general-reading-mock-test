'use client';
import { useEffect, useRef, useState } from 'react';
import { TESTS, validateContent, type TestContent, type TestId } from '@/lib/tests';
import { grade, newProgress, read, remove, write, type Attempt, type Library, type Progress } from '@/lib/storage';
import Loader from './Loader';
import Results, { History } from './Results';
import Player from './Player';
import Modal from './Modal';
const emptyLibrary = (): Library => ({ 'c19-1': { content: null, history: [], progress: null }, 'c19-2': { content: null, history: [], progress: null } });
type View = 'home' | 'loader' | 'info' | 'test' | 'history' | 'result';
export default function Workspace() {
  const [library, setLibrary] = useState<Library>(emptyLibrary);
  const libraryRef = useRef(library);
  const [ready, setReady] = useState(false);
  const [id, setId] = useState<TestId>('c19-1');
  const [view, setView] = useState<View>('home');
  const [resultId, setResultId] = useState('');
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; action: () => void } | null>(null);
  function update(next: Library) { libraryRef.current = next; setLibrary(next); }
  function store(action: () => void): boolean { try { action(); return true; } catch { setError('Browser storage could not be updated. Your latest changes may not survive a refresh. Free some browser storage or allow local storage, then retry.'); return false; } }
  useEffect(() => {
    const next = emptyLibrary();
    const errors: string[] = [];
    for (const slot of TESTS) {
      try {
        const content = read<unknown>('content', slot.id, null);
        if (content) { const validated = validateContent(content, slot.id); if (!validated.content) throw new Error('Invalid saved content'); next[slot.id].content = validated.content; }
        const history = read<Attempt[]>('history', slot.id, []);
        if (!Array.isArray(history) || history.some(a => !a || !Array.isArray(a.questions) || a.questions.length !== 40 || typeof a.score !== 'number')) throw new Error('Invalid saved history');
        next[slot.id].history = history;
        const progress = read<Progress | null>('progress', slot.id, null);
        if (progress && (typeof progress.deadline !== 'number' || !progress.answers || !Array.isArray(progress.annotations) || !Array.isArray(progress.flags) || !Number.isInteger(progress.current))) throw new Error('Invalid saved progress');
        if (progress && next[slot.id].content && !history.some(a => a.id === progress.id)) next[slot.id].progress = progress;
      } catch { errors.push(`${slot.label}: saved data could not be read. Check browser storage permissions or reload valid content. Existing storage has not been deleted.`); }
    }
    libraryRef.current = next; setLibrary(next); setError(errors.join(' ')); setReady(true);
  }, []);
  function finish(testId: TestId) {
    const current = libraryRef.current;
    const slot = current[testId];
    if (!slot.progress || !slot.content) return;
    const attempt = slot.history.find(a => a.id === slot.progress!.id) ?? grade(slot.content, slot.progress, slot.history.length + 1);
    const history = slot.history.some(a => a.id === attempt.id) ? slot.history : [...slot.history, attempt];
    store(() => { write('history', testId, history); remove('progress', testId); });
    update({ ...current, [testId]: { ...slot, history, progress: null } });
    if (testId === id) { setResultId(attempt.id); setView('result'); }
  }
  useEffect(() => {
    if (!ready) return;
    const pending = TESTS.filter(t => library[t.id].progress);
    if (!pending.length) return;
    const next = pending.reduce((a, b) => library[a.id].progress!.deadline < library[b.id].progress!.deadline ? a : b);
    const handle = window.setTimeout(() => finish(next.id), Math.max(0, library[next.id].progress!.deadline - Date.now()));
    return () => clearTimeout(handle);
  });
  function navigate(next: View, testId = id) { setId(testId); setView(next); window.scrollTo(0, 0); }
  function saveProgress(progress: Progress) {
    const current = libraryRef.current;
    if (!current[id].progress || current[id].progress!.id !== progress.id) return;
    store(() => write('progress', id, progress));
    update({ ...current, [id]: { ...current[id], progress } });
  }
  function start() {
    const current = libraryRef.current;
    const progress = current[id].progress ?? newProgress();
    if (!store(() => write('progress', id, progress))) return;
    update({ ...current, [id]: { ...current[id], progress } });
    navigate('test');
  }
  function load(content: TestContent) {
    const apply = () => {
      const current = libraryRef.current;
      if (!store(() => { write('content', id, content); remove('progress', id); })) return;
      update({ ...current, [id]: { ...current[id], content, progress: null } });
      setConfirmation(null);
    };
    if (library[id].content) setConfirmation({ title: 'Replace loaded content?', message: 'This replaces the content in this browser and discards any in-progress attempt for this test. Completed history is kept.', action: apply });
    else apply();
  }
  function clear() { setConfirmation({ title: 'Clear loaded content?', message: 'This removes this test’s loaded content and any in-progress attempt from this browser. Completed history, including its stored answer keys, is kept.', action: () => {
    if (!store(() => { remove('content', id); remove('progress', id); })) return;
    const current = libraryRef.current; update({ ...current, [id]: { ...current[id], content: null, progress: null } }); setConfirmation(null);
  } }); }
  const slot = library[id];
  const result = slot.history.find(a => a.id === resultId);
  const currentTest = TESTS.find(t => t.id === id)!;
  return <>{view === 'test' && slot.content && slot.progress ? <Player content={slot.content} progress={slot.progress} onChange={saveProgress} onSubmit={() => finish(id)} onExit={() => navigate('home')} /> : <div className="site-shell"><header className="site-header"><button className="brand" onClick={() => navigate('home')}><span className="brand-icon" aria-hidden="true">▤</span><span>reading<span className="brand-light">room</span><small>GENERAL TRAINING</small></span></button><div className="header-right"><span className="local-indicator" /> Saved on this browser<span className="header-divider" /><span className="small">IELTS Reading practice</span></div></header><main className="main-content">{!ready ? <div className="empty" role="status">Opening your reading room…</div> : view === 'home' ? <><div className="home-intro"><div><span className="eyebrow">YOUR PERSONAL PRACTICE SPACE</span><h1>A little more practice.<br /><em>A little more confidence.</em></h1><p>Make time for focused reading. Load your own content,<br className="desktop-only" /> take a timed test, and see how far you’ve come.</p></div><div className="session-summary"><span className="summary-line" /><div><strong>60</strong><span>minutes to focus</span></div><div><strong>40</strong><span>questions per test</span></div><div><strong>3</strong><span>reading sections</span></div></div></div><div className="section-heading library-heading"><div><h2>Your test library</h2><p className="muted small">Two tests. Unlimited fresh starts.</p></div><span className="count-label">02 TESTS</span></div><div className="test-cards">{TESTS.map((test, index) => { const item = library[test.id]; return <article className="test-card" key={test.id}><div className="card-top"><span className="test-index">0{index + 1} / READING</span><span className={`badge ${item.content ? 'loaded' : ''}`}><span aria-hidden="true">{item.content ? '●' : '○'}</span> {item.content ? 'Content loaded' : 'Not loaded'}</span></div><h2>{test.label}<span aria-hidden="true">↗</span></h2><p className="test-subtitle">{test.title}<br /><span className="badge">General Training</span></p><div className="card-stats"><div><span>Attempts</span><strong>{item.history.length.toString().padStart(2, '0')}</strong></div><div><span>Best score</span><strong>{item.history.length ? `${Math.max(...item.history.map(a => a.score))}/40` : '—'}</strong></div><div><span>Last score</span><strong>{item.history.length ? `${item.history.at(-1)!.score}/40` : '—'}</strong></div></div><div className="card-actions"><button className={item.content ? 'secondary' : 'primary'} onClick={() => navigate('loader', test.id)}>{item.content ? 'Manage content' : 'Load content'} <span>＋</span></button><button className="secondary" disabled={!item.content} onClick={() => navigate('info', test.id)}>{item.progress ? 'Resume test' : 'Start test'} <span>→</span></button></div><button className="history-link" onClick={() => navigate('history', test.id)}>↺ <span>View history</span><span>→</span></button></article>; })}</div><aside className="content-note"><span className="note-icon" aria-hidden="true">i</span><div><strong>Your own materials. Your own progress.</strong><p>Content is not loaded yet in empty test slots. No passages/questions/answers are included.<br />Load a JSON prepared from the owner’s own copy. Everything stays in your browser.</p></div><span className="note-tag">100% LOCAL</span></aside></> : <><nav className="breadcrumb"><button onClick={() => navigate('home')}>Test library</button><span>/</span><strong>{currentTest.label}</strong><span>/</span><span>{view === 'loader' ? 'Content' : view === 'info' ? 'Before you start' : view === 'history' ? 'History' : 'Results'}</span></nav>{view === 'loader' && <Loader key={id} id={id} content={slot.content} onLoad={load} onClear={clear} />}{view === 'info' && <section className="info-card panel"><span className="badge">General Training</span><p className="test-subtitle">{currentTest.title}</p><h1>{slot.progress ? 'Ready to pick up where you left off?' : 'Your hour of focused practice.'}</h1><div className="info-facts"><strong>60 minutes</strong><strong>3 sections</strong><strong>40 questions</strong></div><ul><li>Read the passages and enter answers directly beside each question.</li><li>Move freely between parts. Mark questions for review and return to them later.</li><li>Select passage text to highlight it or add a note.</li><li>Your answers save automatically in this browser. The timer continues if you hide, leave, or refresh the test.</li><li>At zero, the test is submitted automatically. Answers stay hidden until you explicitly reveal them.</li></ul>{slot.progress && <p className="success-box">An in-progress attempt is saved. Resume to continue with the remaining time.</p>}<button className="primary large-button" disabled={!slot.content} onClick={start}>{slot.progress ? 'Resume test' : 'Start Test'} →</button></section>}{view === 'history' && <History attempts={slot.history} onView={value => { setResultId(value); navigate('result'); }} />}{view === 'result' && result && <Results key={result.id} attempt={result} canRetake={!!slot.content} onRetake={() => navigate('info')} onHistory={() => navigate('history')} onReveal={() => {
    const current = libraryRef.current; const history = current[id].history.map(a => a.id === result.id ? { ...a, revealed: true } : a);
    if (store(() => write('history', id, history))) update({ ...current, [id]: { ...current[id], history } });
  }} />}</>}</main><footer className="site-footer"><span>readingroom <span className="muted">/ Independent practice workspace</span></span><span>No affiliation with IELTS or Cambridge. No official content included.</span></footer></div>}{error && <div className="storage-error" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss storage warning">✕</button></div>}{confirmation && <Modal title={confirmation.title} onClose={() => setConfirmation(null)}><p>{confirmation.message}</p><div className="button-row"><button onClick={() => setConfirmation(null)}>Cancel</button><button className="primary" onClick={confirmation.action}>Confirm</button></div></Modal>}</>;
}
