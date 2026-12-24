'use client';
import WritingCard from './WritingCard';
import {writingIds,writingTests} from '@/lib/writing';
import { useEffect, useRef, useState } from 'react';
import { TESTS, BUILT_IN_TESTS, type TestId } from '@/lib/tests';
import { grade, newProgress, read, remove, write, type Attempt, type Library, type Progress } from '@/lib/storage';
import Results, { History } from './Results';
import Player from './Player';
import { privateTestIds, privateTests } from '@/lib/private-tests';
import C19Card from './C19Card';
const emptyLibrary = (): Library => ({ 'practice-1': { content: BUILT_IN_TESTS['practice-1'], history: [], progress: null }, 'practice-2': { content: BUILT_IN_TESTS['practice-2'], history: [], progress: null } });
type View = 'home' | 'information' | 'test' | 'history' | 'result';
export default function Workspace() {
  const [library, setLibrary] = useState<Library>(emptyLibrary);
  const libraryRef = useRef(library);
  const [ready, setReady] = useState(false);
  const [id, setId] = useState<TestId>('practice-1');
  const [view, setView] = useState<View>('home');
  const [resultId, setResultId] = useState('');
  const [saved,setSaved] = useState('Saved');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(()=>()=>{if(saveTimer.current)clearTimeout(saveTimer.current);},[]);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Progress | null>(null);
  function update(next: Library) { libraryRef.current = next; setLibrary(next); }
  function store(action: () => void): boolean { try { action(); return true; } catch { setError('Browser storage could not be updated. Your latest changes may not survive a refresh. Free some browser storage or allow local storage, then retry.'); return false; } }
  useEffect(() => {
    const next = emptyLibrary();
    const errors: string[] = [];
    for (const slot of TESTS) {
      try {
        const content = localStorage.getItem(`ielts-mock:content:${slot.id}`);
        if (content !== null) { remove('progress', slot.id); remove('content', slot.id); }
        // Retired imported material must never replace an embedded test or resume against its key.
        const history = read<Attempt[]>('history', slot.id, []);
        if (!Array.isArray(history) || history.some(a => !a || !Array.isArray(a.questions) || a.questions.length !== 40 || typeof a.score !== 'number')) throw new Error('Invalid saved history');
        next[slot.id].history = history;
        const progress = read<Progress | null>('progress', slot.id, null);
        if (progress && (typeof progress.deadline !== 'number' || !progress.answers || !Array.isArray(progress.annotations) || !Array.isArray(progress.flags) || !Number.isInteger(progress.current))) throw new Error('Invalid saved progress');
        if (progress && !content && next[slot.id].content && !history.some(a => a.id === progress.id)) next[slot.id].progress = progress;
      } catch { errors.push(`${slot.label}: saved data could not be read. Check browser storage permissions or try again.`); }
    }
    libraryRef.current = next; setLibrary(next); setError(errors.join(' ')); setReady(true);
  }, []);
  function finish(testId: TestId) {
    const current = libraryRef.current;
    const slot = current[testId];
    if (!slot.progress || !slot.content) return;
    const attempt = slot.history.find(a => a.id === slot.progress!.id) ?? grade(slot.content, slot.progress, slot.history.length + 1);
    attempt.revealed = true;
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
    setSaved('Saving…'); const ok=store(() => write('progress', id, progress)); if(saveTimer.current)clearTimeout(saveTimer.current); saveTimer.current=setTimeout(()=>setSaved(ok?'Saved':'Not saved'),350);
    update({ ...current, [id]: { ...current[id], progress } });
  }
  function start(testId: TestId = id) {
    const current = libraryRef.current;
    const progress = current[testId].progress ?? newProgress();
    store(() => write('progress', testId, progress));
    update({ ...current, [testId]: { ...current[testId], progress } });
    navigate('test', testId);
  }
  function prepare(testId: TestId = id) {
    if (libraryRef.current[testId].progress) { start(testId); return; }
    setPreview(newProgress()); navigate('information', testId);
  }
  const slot = library[id];
  const result = slot.history.find(a => a.id === resultId);
  const currentTest = TESTS.find(t => t.id === id)!;
  return <>{(view === 'test' || view === 'information') && slot.content && (slot.progress || preview) ? <Player saved={saved} key={id} content={slot.content} progress={(slot.progress || preview)!} onStart={view === 'information' ? () => start() : undefined} onChange={saveProgress} onSubmit={() => finish(id)} onExit={() => navigate('home')} /> : view === 'result' && result ? <Results content={slot.content!} key={result.id} attempt={result} onRetake={() => prepare()} onHistory={() => navigate('history')} onExit={() => navigate('home')} /> : <div className="site-shell"><header className="site-header"><button className="brand" onClick={() => navigate('home')}><span className="brand-icon" aria-hidden="true">▤</span><span>reading<span className="brand-light">room</span><small>GENERAL TRAINING</small></span></button><div className="header-right"><form action="/api/logout" method="post"><button className="secondary small" type="submit">Log out</button></form><span className="local-indicator" /> Saved on this browser<span className="header-divider" /><span className="small">IELTS Reading + Writing practice</span></div></header><main className="main-content">{!ready ? <div className="empty" role="status">Opening your reading room…</div> : view === 'home' ? <><div className="home-intro"><div><span className="eyebrow">IELTS GENERAL TRAINING · READING + WRITING</span><h1>Reading + Writing test library</h1><p>Choose a Reading or Writing test. Your progress and results<br className="desktop-only" /> are saved in this browser.</p></div><div className="session-summary"><span className="summary-line" /><div><strong>60</strong><span>minutes</span></div><div><strong>40</strong><span>Reading questions</span></div><div><strong>3</strong><span>Reading sections</span></div></div></div>{[19, 18].map(book => <section className="private-book" key={book} aria-labelledby={`book-${book}`}><div className="section-heading library-heading"><h2 id={`book-${book}`}>Cambridge IELTS {book}</h2></div><h3 className="library-skill">Reading</h3><div className="private-test-cards">{privateTestIds.filter(id => privateTests[id].book === book).map(id => <C19Card key={id} testId={id} />)}</div><h3 className="library-skill">Writing</h3><div className="private-test-cards">{writingIds.filter(id => writingTests[id].book === book).map(id => <WritingCard key={id} testId={id} />)}</div></section>)}<div className="section-heading library-heading original-heading"><div><h2>Original practice tests</h2><p className="muted small">Two independent practice tests. Retake as often as you like.</p></div></div><div className="test-cards">{TESTS.map((test, index) => { const item = library[test.id]; return <article className="test-card" key={test.id}><div className="card-top"><span className="test-index">0{index + 1} / READING</span><span className="badge loaded">General Training</span></div><h2 className="practice-title">{test.title}</h2><p className="test-subtitle">{test.topics}</p><p className="test-facts">40 questions <span aria-hidden="true">·</span> 60 minutes <span aria-hidden="true">·</span> 3 sections</p><div className="card-stats"><div><span>Attempts</span><strong>{item.history.length}</strong></div><div><span>Best score</span><strong>{item.history.length ? `${Math.max(...item.history.map(a => a.score))}/40` : '—'}</strong></div><div><span>Last score</span><strong>{item.history.length ? `${item.history.at(-1)!.score}/40` : '—'}</strong></div></div><div className="card-actions"><button className="primary" onClick={() => prepare(test.id)}>{item.progress ? 'Resume test' : 'Start'} <span aria-hidden="true">→</span></button><button className="secondary" onClick={() => navigate('history', test.id)}>History</button></div>{item.progress && <p className="small muted">Your timer is still running. Resume where you left off.</p>}</article>; })}</div><aside className="content-note"><span className="note-icon" aria-hidden="true">i</span><div><strong>Test instructions</strong><p>Two original practice tests in IELTS General Training format. These are not official tests.<br />Read the instructions, then begin your 60-minute test. The timer continues if you leave.</p></div></aside></> : <><nav className="breadcrumb"><button onClick={() => navigate('home')}>Test library</button><span>/</span><strong>{currentTest.label}</strong><span>/</span><span>{view === 'history' ? 'History' : 'Results'}</span></nav>{view === 'history' && <History attempts={slot.history} onView={value => { setResultId(value); navigate('result'); }} />}</>}</main><footer className="site-footer"><span>readingroom <span className="muted">/ Independent practice workspace</span></span><span>Independent practice. Not affiliated with IELTS.</span></footer></div>}{error && <div className="storage-error" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss storage warning">✕</button></div>}</>;
}
