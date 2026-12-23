'use client';
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { C19_TITLE, c19Key, sections, parseAnswerKey, compareAnswer, historyStats, addAttempt, validDraft, type C19Draft, type C19Attempt } from '@/lib/c19';
type View = 'info' | 'test' | 'results' | 'history';
const imageUrl = (name: string) => `/api/private-pages/c19-test1/${name}`;
export default function C19() {
  const [view, setView] = useState<View>('info');
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<C19Draft | null>(null);
  const draftRef = useRef(draft);
  const [key, setKey] = useState<string[]>([]);
  const [history, setHistory] = useState<C19Attempt[]>([]);
  const [result, setResult] = useState<C19Attempt | null>(null);
  const [reveal, setReveal] = useState(false);
  const [modal, setModal] = useState('');
  const [keyText, setKeyText] = useState('');
  const [keyError, setKeyError] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [size, setSize] = useState('regular');
  const [contrast, setContrast] = useState('light');
  const [zoom, setZoom] = useState(100);
  const [hidden, setHidden] = useState(false);
  const [mobile, setMobile] = useState('pages');
  const [warning, setWarning] = useState('');
  const warningRef = useRef(0);
  const [full, setFull] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const pages = useRef<HTMLDivElement>(null);
  function store(kind: string, value: unknown) { try { if (value === null) localStorage.removeItem(c19Key(kind)); else localStorage.setItem(c19Key(kind), JSON.stringify(value)); return true; } catch { setError('Browser storage is unavailable or full. Your changes may not survive a refresh.'); return false; } }
  useEffect(() => {
    try {
      const savedKey = JSON.parse(localStorage.getItem(c19Key('answer-key')) || '[]');
      if (Array.isArray(savedKey) && savedKey.length === 40 && savedKey.every(a => typeof a === 'string' && a.trim())) setKey(savedKey);
      const savedHistory = JSON.parse(localStorage.getItem(c19Key('history')) || '[]');
      if (Array.isArray(savedHistory) && savedHistory.every(a => a && Array.isArray(a.answers) && a.answers.length === 40 && Array.isArray(a.wrong) && typeof a.score === 'number')) setHistory(savedHistory);
      const pending = JSON.parse(localStorage.getItem(c19Key('result')) || 'null');
      if (pending && Array.isArray(pending.answers) && pending.answers.length === 40 && Array.isArray(pending.wrong)) setResult(pending);
      const savedDraft = JSON.parse(localStorage.getItem(c19Key('draft')) || 'null');
      if (validDraft(savedDraft)) { setDraft(savedDraft); draftRef.current = savedDraft; setView('test'); }
      if (new URLSearchParams(location.search).get('view') === 'history') setView('history');
      else if (!savedDraft && pending) setView('results');
    } catch { setError('Saved browser data could not be read. Check storage permissions.'); }
    setReady(true);
    const change = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  function update(next: C19Draft) { draftRef.current = next; setDraft(next); store('draft', next); }
  function saveAttempt(attempt: C19Attempt) { const next = addAttempt(history, attempt); if (store('history', next)) { setHistory(next); return true; } return false; }
  function finish() {
    const d = draftRef.current;
    if (!d) return;
    const wrong = d.answers.flatMap((a, i) => (key.length ? !compareAnswer(a, key[i]) : !a.trim()) ? [i + 1] : []);
    const attempt: C19Attempt = { id: d.id, date: new Date().toISOString(), answers: d.answers, wrong, score: 40 - wrong.length, mode: key.length ? 'auto' : 'self' };
    store('result', attempt);
    if (key.length) saveAttempt(attempt);
    store('draft', null); draftRef.current = null; setDraft(null); setResult(attempt); setReveal(false); setHidden(false); setModal(''); setView('results');
  }
  useEffect(() => {
    if (!ready || !draft) return;
    const tick = () => {
      const current = Date.now(); setNow(current);
      const remaining = draft.deadline - current;
      if (remaining <= 0) { finish(); return; }
      const level = remaining <= 300000 ? 5 : remaining <= 600000 ? 10 : 0;
      if (level && (warningRef.current === 0 || level < warningRef.current)) { warningRef.current = level; setWarning(`${level} minutes remaining. Check your answers before time runs out.`); }
    };
    tick(); const timer = window.setInterval(tick, 1000); return () => clearInterval(timer);
  });
  useEffect(() => { if (view === 'test' && draft) inputs.current[draft.current - 1]?.scrollIntoView({ block: 'nearest' }); }, [view]);
  function start() { if (!draftRef.current) { const d = { id: crypto.randomUUID(), deadline: Date.now() + 3600000, answers: Array<string>(40).fill(''), review: [], current: 1, page: 1 }; update(d); warningRef.current = 0; setWarning(''); setNow(Date.now()); } setView('test'); }
  function jump(n: number, page?: number) { const d = draftRef.current; if (!d) return; update({ ...d, current: n, page: page ?? d.page }); setMobile('answers'); requestAnimationFrame(() => { inputs.current[n - 1]?.scrollIntoView({ block: 'center' }); inputs.current[n - 1]?.focus({ preventScroll: true }); }); }
  function openKey() { setKeyText(key.join('\n')); setKeyError(''); setModal('key'); }
  function retake() { store('result', null); setResult(null); setReveal(false); setView('info'); }
  const stats = historyStats(history);
  const seconds = draft ? Math.max(0, Math.ceil((draft.deadline - now) / 1000)) : 3600;
  const timer = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const section = draft ? sections.findIndex(s => draft.current <= s.end) : 0;
  const answered = draft?.answers.filter(a => a.trim()).length ?? 0;
  if (!ready) return <main className="panel">Opening private practice…</main>;
  return <div className={`test-screen c19-screen scheme-${contrast} text-${size}`}>
    <header className="test-topbar"><div className="test-identity"><strong>General Training Reading · Test 1</strong><small>Private practice · C19-1</small></div><div className="timer" role="timer" aria-label="Time remaining">{view === 'test' ? timer : view === 'info' ? '60:00' : 'Finished'}</div><div className="test-tools"><button onClick={async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { setError('Full screen is unavailable in this browser.'); } }}>{full ? 'Exit full screen' : 'Full screen'}</button><button onClick={() => setHidden(true)}>Hide</button><button onClick={() => setModal('settings')}>Settings</button><button onClick={() => setModal('help')}>Help</button></div></header>
    {error && <div className="c19-notice" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
    {view === 'test' && warning && <div className="c19-notice" role="status">{warning}<button onClick={() => setWarning('')}>Dismiss</button></div>}
    {view === 'info' && <main className="exam-information c19-info"><a href="/">← Test library</a><span className="eyebrow">INFORMATION FOR YOUR PRACTICE</span><h1>{C19_TITLE}</h1><div className="c19-facts"><strong>40 questions</strong><strong>60 minutes</strong><strong>3 sections</strong></div><h2>Before you begin</h2><ul><li>Read your pages in the left pane and type each answer in the right pane. Follow the word limits and instructions printed on your pages.</li><li>Move between sections and questions using the bottom bar. Mark any answer you want to review.</li><li>The timer starts when you press Start test. It keeps running if you hide the screen, refresh, or leave. At zero, your answers are submitted.</li><li>Your answers, review marks and current page are saved in this browser as you work.</li></ul><div className="c19-key-note"><h2>Choose how to check your answers</h2><p>{key.length ? 'Your browser answer key is ready for automatic scoring.' : 'No answer key is set. After submitting, reveal your private answer-key page and mark your mistakes to calculate a score.'} You can type or paste your own 40-answer key for automatic scoring. It stays in this browser and is never sent to the server.</p><button onClick={openKey}>{key.length ? 'Edit answer key' : 'Set answer key'}</button></div><button className="primary" onClick={start}>{draft ? 'Resume test' : 'Start test'} →</button></main>}
    {view === 'test' && draft && <><div className="c19-mobile-tabs"><button onClick={() => setMobile('pages')}>Reading pages</button><button onClick={() => setMobile('answers')}>Answer inputs</button></div><div className={`c19-panes mobile-${mobile}`}><section className="c19-page-pane" aria-label="Reading pages"><div className="c19-page-tools"><button aria-label="Previous page" disabled={draft.page === 1} onClick={() => { update({ ...draft, page: draft.page - 1 }); pages.current?.scrollTo(0, 0); }}>‹</button><span>Page {draft.page}/13</span><button aria-label="Next page" disabled={draft.page === 13} onClick={() => { update({ ...draft, page: draft.page + 1 }); pages.current?.scrollTo(0, 0); }}>›</button><button onClick={() => setZoom(100)}>Fit</button><button aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(Math.max(50, zoom - 25))}>−</button><button aria-label="Zoom in" disabled={zoom >= 250} onClick={() => setZoom(Math.min(250, zoom + 25))}>+</button><span>{zoom}%</span></div><div className="c19-image-scroll" ref={pages}><img key={draft.page} src={imageUrl(`reading-${String(draft.page).padStart(2, '0')}.jpg`)} alt={`Private reading page ${draft.page}`} style={{ width: `${zoom}%` }} onError={() => setError('The private page could not be loaded. Check your login and the private content mount.')} /></div></section><section className="c19-answer-pane" aria-label="Answer inputs">{sections.map((s, si) => <div key={s.start}><div className="instruction-banner"><h2>Questions {s.start}–{s.end} · Section {si + 1}</h2><p>Read the pages on the left and type your answers.</p></div>{Array.from({ length: s.end - s.start + 1 }, (_, i) => s.start + i).map(n => <div key={n} className={`c19-answer-row ${draft.current === n ? 'active-question' : ''}`}><label htmlFor={`c19-answer-${n}`}><strong>{n}</strong></label><input id={`c19-answer-${n}`} aria-label={`Answer for question ${n}`} ref={el => { inputs.current[n - 1] = el; }} value={draft.answers[n - 1]} autoComplete="off" spellCheck={false} onFocus={() => { if (draft.current !== n) update({ ...draft, current: n }); }} onChange={e => { const answers = [...draft.answers]; answers[n - 1] = e.target.value; update({ ...draft, answers }); }} /><label className="c19-review"><input type="checkbox" aria-label={`Review question ${n}`} checked={draft.review.includes(n)} onChange={e => update({ ...draft, review: e.target.checked ? [...draft.review, n] : draft.review.filter(v => v !== n) })} />Review</label></div>)}</div>)}</section></div><footer className="test-navigation"><div className="part-tabs" role="tablist" aria-label="Reading sections">{sections.map((s, i) => <button key={s.start} role="tab" aria-selected={section === i} className={section === i ? 'selected' : ''} onClick={() => { jump(s.start, s.page); pages.current?.scrollTo(0, 0); }}>Section {i + 1}<span>{s.start}–{s.end}</span></button>)}<span className="autosave-label">Saved in this browser</span></div><nav className="question-nav" aria-label="Question navigator">{draft.answers.map((a, i) => <button key={i} aria-label={`Question ${i + 1}${a.trim() ? ', answered' : ''}${draft.review.includes(i + 1) ? ', review' : ''}`} aria-current={draft.current === i + 1 ? 'step' : undefined} className={`${a.trim() ? 'answered' : ''} ${draft.current === i + 1 ? 'current' : ''} ${draft.review.includes(i + 1) ? 'flagged' : ''}`} onClick={() => jump(i + 1)}>{i + 1}</button>)}</nav><div className="navigation-bottom"><span className="small">{answered}/40 answered · ○ Review</span><button onClick={() => setModal('submit')}>Submit test</button><div className="navigation-arrows"><button aria-label="Previous question" disabled={draft.current === 1} onClick={() => jump(draft.current - 1)}>←</button><button aria-label="Next question" disabled={draft.current === 40} onClick={() => jump(draft.current + 1)}>→</button></div></div></footer></>}
    {view === 'results' && result && <main className="c19-results"><a href="/">← Test library</a><h1>{result.mode === 'auto' ? `${result.score}/40` : reveal ? `${result.score}/40 · self-check score` : 'Your answers are ready to check'}</h1><p>{result.mode === 'auto' ? 'Scored against your browser answer key. Incorrect answers are shown in red.' : 'Reveal your private answer-key page, compare each answer, and mark wrong answers below. Blank answers are already marked wrong. The score assumes every unmarked answer is correct; save when you finish checking.'}</p><div className="c19-actions"><button onClick={() => setModal('reveal')}>Reveal answers</button><button onClick={openKey}>{key.length ? 'Edit answer key' : 'Set answer key'}</button><button onClick={retake}>Retake</button><button onClick={() => setView('history')}>History</button></div>{result.mode === 'auto' && !history.some(a => a.id === result.id) && <button onClick={() => saveAttempt(result)}>Retry saving attempt</button>}{reveal && result.mode === 'self' && <img className="c19-key-image" src={imageUrl('answer-key.jpg')} alt="Private answer-key page" onError={() => setError('The answer-key page could not be loaded. Check your login and content mount.')} />}{reveal && result.mode === 'auto' && !key.length && <p>The browser key has been cleared. Set it again to reveal correct answers.</p>}<ol className="c19-result-list">{result.answers.map((a, i) => <li key={i} className={result.wrong.includes(i + 1) ? 'c19-wrong' : ''}><strong>{i + 1}.</strong> <span>{a || '(blank)'}{result.wrong.includes(i + 1) && <small> — Incorrect</small>}</span>{result.mode === 'self' && reveal && <label><input type="checkbox" checked={result.wrong.includes(i + 1)} onChange={e => { const wrong = e.target.checked ? [...result.wrong, i + 1] : result.wrong.filter(n => n !== i + 1); const next = { ...result, wrong, score: 40 - wrong.length }; setResult(next); store('result', next); }} /> Mark wrong</label>}{reveal && result.mode === 'auto' && key.length > 0 && <span>Correct: {key[i]}</span>}</li>)}</ol>{result.mode === 'self' && reveal && <button className="primary" onClick={() => { if (saveAttempt(result)) { store('result', null); setView('history'); } }}>Save attempt</button>}</main>}
    {view === 'history' && <main className="c19-results"><a href="/">← Test library</a><h1>C19-1 · History</h1><p>{stats.attempts} attempts · Best: {stats.best ?? '—'}/40 · Latest: {stats.latest ?? '—'}/40 · Improvement vs previous: {stats.improvement === null ? '—' : `${stats.improvement > 0 ? '+' : ''}${stats.improvement}`}</p><button onClick={retake}>Retake</button>{draft && <button onClick={() => setView('test')}>Resume test</button>}<div className="c19-table"><table><thead><tr><th>Attempt</th><th>Date</th><th>Score</th><th>Change</th><th>Answers</th></tr></thead><tbody>{history.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{new Date(a.date).toLocaleString()}</td><td>{a.score}/40 ({a.mode === 'auto' ? 'automatic' : 'self-checked'})</td><td>{i ? `${a.score - history[i - 1].score > 0 ? '+' : ''}${a.score - history[i - 1].score}` : '—'}</td><td><button onClick={() => { setResult(a); setReveal(false); setView('results'); }}>View answers</button></td></tr>)}</tbody></table></div>{!history.length && <p>No saved attempts yet. Retake as often as you like.</p>}</main>}
    {modal && <Modal title={{ key: 'Set answer key', settings: 'Settings', help: 'Help', submit: 'Submit test?', reveal: 'Reveal answers?' }[modal] || ''} onClose={() => setModal('')}>
      {modal === 'key' && <><p>Type or paste your own 40 answers, one per line or separated by commas. Use / for alternatives within an answer, for example word/words. Case and extra spaces are ignored. Nothing is sent to the server; the key is stored only in this browser.</p><p>Changes apply to future submissions. Existing scores stay unchanged; reveal uses the current browser key.</p><textarea aria-label="Your 40-answer key" rows={12} value={keyText} onChange={e => setKeyText(e.target.value)} />{keyError && <p role="alert">{keyError}</p>}<div className="c19-actions"><button onClick={() => { try { const parsed = parseAnswerKey(keyText); if (store('answer-key', parsed)) { setKey(parsed); setModal(''); } } catch (e) { setKeyError((e as Error).message); } }}>Save answer key</button><button onClick={() => { if (store('answer-key', null)) { setKey([]); setKeyText(''); setModal(''); } }}>Clear answer key</button></div></>}
      {modal === 'settings' && <><fieldset><legend>Answer text size</legend>{[['regular', 'Regular'], ['large', 'Large'], ['extra', 'Extra Large']].map(([v, label]) => <label className="setting-option" key={v}><input type="radio" name="size" checked={size === v} onChange={() => setSize(v)} />{label}</label>)}</fieldset><fieldset><legend>Contrast</legend>{[['light', 'Black on White'], ['dark', 'White on Black'], ['yellow', 'Yellow on Black']].map(([v, label]) => <label className="setting-option" key={v}><input type="radio" name="contrast" checked={contrast === v} onChange={() => setContrast(v)} />{label}</label>)}</fieldset><p>Contrast changes the controls and answer pane. Your page images keep their original colours.</p></>}
      {modal === 'help' && <><p>Read the pages on the left and enter answers on the right. Follow the instructions on your pages, including word limits.</p><p>Section tabs jump to that section’s first question and approximate first page. Number buttons focus an answer; arrows move one question. A filled number has an answer; a circle marks it for review.</p><p>Use Fit or + / − to size the page. Each pane scrolls separately. On a phone, switch between Reading pages and Answer inputs.</p><p>Hide covers the screen, but the timer continues. Your work is saved in this browser. Submit when ready; the test also submits at zero.</p><p>This is independent private practice, not an official test application.</p></>}
      {modal === 'submit' && <><p>You have answered {answered} of 40 questions. Submit and finish this attempt?</p><button className="primary" onClick={finish}>Confirm submission</button></>}
      {modal === 'reveal' && <><p>{result?.mode === 'auto' ? 'Show correct answers from your current browser key?' : 'Show the private answer-key page for self-checking?'} Only reveal when you are ready to check your work.</p><button onClick={() => { setReveal(true); setModal(''); }}>Confirm reveal</button></>}
    </Modal>}
    {hidden && <Modal title="Screen hidden" onClose={() => setHidden(false)}><p>Your timer continues while the screen is hidden.</p><button onClick={() => setHidden(false)}>Resume</button><style>{'.c19-screen .modal { width:100vw;max-width:none;height:100dvh;max-height:none;margin:0; }'}</style></Modal>}
  </div>;
}
