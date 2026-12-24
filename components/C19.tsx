'use client';
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { C19_TITLE, c19Key, sections, historyStats, addAttempt, validDraft, type C19Draft, type C19Attempt } from '@/lib/c19';
type View = 'info' | 'test' | 'results' | 'history';
import C19Reading from './C19Reading';
import { validateContent, type StructuredContent } from '@/lib/structured';
export default function C19() {
  const [view, setView] = useState<View>('info');
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<C19Draft | null>(null);
  const draftRef = useRef(draft);
  const [history, setHistory] = useState<C19Attempt[]>([]);
  const [result, setResult] = useState<C19Attempt | null>(null);
  const [reveal, setReveal] = useState<{ answer: string; explanation: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const autoSubmitted = useRef<string | null>(null);
  const [modal, setModal] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [size, setSize] = useState('regular');
  const [contrast, setContrast] = useState('light');
  const [content, setContent] = useState<StructuredContent | null>(null);
  const [loading, setLoading] = useState(false);
  async function loadContent() { setLoading(true); try { const response = await fetch('/api/c19-1/content', { cache: 'no-store' }); if (!response.ok) throw new Error(); const data = await response.json(); validateContent(data); setContent(data); } catch { setError('Private content could not be loaded. Retry loading or log in again.'); } finally { setLoading(false); } }
  useEffect(() => { void loadContent(); }, []);
  const [hidden, setHidden] = useState(false);
  const [mobile, setMobile] = useState('pages');
  const [warning, setWarning] = useState('');
  const warningRef = useRef(0);
  const [full, setFull] = useState(false);

  function store(kind: string, value: unknown) { try { if (value === null) localStorage.removeItem(c19Key(kind)); else localStorage.setItem(c19Key(kind), JSON.stringify(value)); return true; } catch { setError('Browser storage is unavailable or full. Your changes may not survive a refresh.'); return false; } }
  useEffect(() => {
    try {
      const savedHistory = JSON.parse(localStorage.getItem(c19Key('history')) || '[]');
      if (Array.isArray(savedHistory) && savedHistory.every(a => a && Array.isArray(a.answers) && a.answers.length === 40 && Array.isArray(a.wrong) && typeof a.score === 'number')) setHistory(savedHistory);
      const pending = JSON.parse(localStorage.getItem(c19Key('result')) || 'null');
      if (pending && Array.isArray(pending.answers) && pending.answers.length === 40 && Array.isArray(pending.wrong)) setResult(pending);
      const savedDraft = JSON.parse(localStorage.getItem(c19Key('draft')) || 'null');
      if (validDraft(savedDraft)) { setDraft(savedDraft); draftRef.current = savedDraft; setView('test'); }
      if (new URLSearchParams(location.search).get('view') === 'history') setView('history');
      else if (!savedDraft && pending) setView('results');
    } catch { setError('Saved browser data could not be read. Check storage permissions.'); }
    try { const settings = JSON.parse(localStorage.getItem(c19Key('settings')) || '{}'); if (['regular','large','extra'].includes(settings.size)) setSize(settings.size); if (['light','dark','yellow'].includes(settings.contrast)) setContrast(settings.contrast); } catch {}
    setReady(true);
    const change = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  useEffect(() => { if (ready) store('settings', { size, contrast }); }, [ready, size, contrast]);
  function update(next: C19Draft) { draftRef.current = next; setDraft(next); store('draft', next); }
  function saveAttempt(attempt: C19Attempt) { const next = addAttempt(history, attempt); if (store('history', next)) { setHistory(next); return true; } return false; }
  async function finish() {
    const d = draftRef.current;
    if (!d || submitting.current) return;
    submitting.current = true; autoSubmitted.current = d.id; setBusy(true); setError('');
    try {
      const response = await fetch('/api/c19-1/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: d.answers }), cache: 'no-store', signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Number.isInteger(data.score) || !Array.isArray(data.correct) || data.correct.length !== 40 || !data.correct.every((v: unknown) => typeof v === 'boolean') || data.score !== data.correct.filter(Boolean).length) throw new Error();
      const wrong = data.correct.flatMap((correct: boolean, i: number) => correct ? [] : [i + 1]);
      const attempt: C19Attempt = { id: d.id, date: new Date().toISOString(), answers: [...d.answers], wrong, score: data.score, mode: 'auto' };
      store('result', attempt); saveAttempt(attempt);
      store('draft', null); draftRef.current = null; setDraft(null); setResult(attempt); setReveal(null); setHidden(false); setModal(''); setView('results');
    } catch {
      setHidden(false); setModal('');
      setError('Scoring is temporarily unavailable. Your answers are saved. Please retry using Submit test; if your session expired, log in again.');
    } finally { submitting.current = false; setBusy(false); }
  }
  async function revealAnswers() {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try {
      const response = await fetch('/api/c19-1/reveal', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data.answers) || data.answers.length !== 40 || !data.answers.every((a: { answer?: unknown; explanation?: unknown } | null) => a && typeof a.answer === 'string' && typeof a.explanation === 'string')) throw new Error();
      setReveal(data.answers); setModal('');
    } catch { setError('Answers could not be revealed. Please retry Reveal answers; if your session expired, log in again.'); setModal(''); }
    finally { submitting.current = false; setBusy(false); }
  }
  useEffect(() => {
    if (!ready || !draft) return;
    const tick = () => {
      const current = Date.now(); setNow(current);
      const remaining = draft.deadline - current;
      if (remaining <= 0) { if (autoSubmitted.current !== draft.id) void finish(); return; }
      const level = remaining <= 300000 ? 5 : remaining <= 600000 ? 10 : 0;
      if (level && (warningRef.current === 0 || level < warningRef.current)) { warningRef.current = level; setWarning(`${level} minutes remaining. Check your answers before time runs out.`); }
    };
    tick(); const timer = window.setInterval(tick, 1000); return () => clearInterval(timer);
  });

  function start() { if (!draftRef.current) { const d = { id: crypto.randomUUID(), deadline: Date.now() + 3600000, answers: Array<string>(40).fill(''), review: [], current: 1, page: 1 }; update(d); warningRef.current = 0; setWarning(''); setNow(Date.now()); } setView('test'); }
  function jump(n: number) { const d = draftRef.current; if (!d) return; update({ ...d, current: n }); setMobile('answers'); }
  function retake() { store('result', null); setResult(null); setReveal(null); setView('info'); }
  const stats = historyStats(history);
  const seconds = draft ? Math.max(0, Math.ceil((draft.deadline - now) / 1000)) : 3600;
  const timer = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const section = draft ? sections.findIndex(s => draft.current <= s.end) : 0;
  const answered = draft?.answers.filter(a => a.trim()).length ?? 0;
  if (!ready) return <main className="panel">Opening private practice…</main>;
  return <div className={`test-screen c19-screen scheme-${contrast} text-${size}`}>
    <header className="test-topbar"><div className="test-identity"><strong>General Training Reading · Test 1</strong><small>Private practice · C19-1</small></div><div className={`timer ${seconds <= 600 ? 'timer-warning timer-flash' : ''} ${seconds <= 300 ? 'timer-urgent' : ''}`} role="timer" aria-label="Time remaining">{view === 'test' ? timer : view === 'info' ? '60:00' : 'Finished'}</div><div className="test-tools"><button onClick={async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { setError('Full screen is unavailable in this browser.'); } }}>{full ? 'Exit full screen' : 'Full screen'}</button><button onClick={() => setHidden(true)}>Hide</button><button onClick={() => setModal('settings')}>Settings</button><button onClick={() => setModal('help')}>Help</button></div></header>
    {error && <div className="c19-notice" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
    {view === 'test' && warning && <div className="c19-notice" role="status">{warning}<button onClick={() => setWarning('')}>Dismiss</button></div>}
    {view === 'info' && <main className="exam-information c19-info"><a href="/">← Test library</a><span className="eyebrow">INFORMATION FOR YOUR PRACTICE</span><h1>{C19_TITLE}</h1><div className="c19-facts"><strong>40 questions</strong><strong>60 minutes</strong><strong>3 sections</strong></div><h2>Before you begin</h2><ul><li>Read selectable text on the left and answer the questions on the right. Follow each group’s instructions and word limits. Printed page and answer-sheet references refer to the source; enter your answers here.</li><li>Move between sections and questions using the bottom bar. Mark any answer you want to review.</li><li>The timer starts when you press Start test. It keeps running if you hide the screen, refresh, or leave. At zero, your answers are submitted.</li><li>Your answers, review marks, selected part, highlights and notes are saved in this browser as you work. Select words in either pane to highlight or add notes; right-click also opens the tools.</li></ul><p>Submit to see your score and right/wrong marks immediately. You can then reveal the answers and explanations.</p><button className="primary" disabled={!content || loading} onClick={start}>{draft ? 'Resume test' : 'Start test'} →</button></main>}
    {!content && <div className="c19-notice"><span>{loading ? 'Loading private test…' : 'Test content unavailable.'}</span><button disabled={loading} onClick={loadContent}>Retry loading</button></div>}
    {view === 'test' && draft && <><div className="c19-mobile-tabs"><button onClick={() => setMobile('pages')}>Passage</button><button onClick={() => setMobile('answers')}>Questions</button></div>{content && <C19Reading content={content} draft={draft} update={update} mobile={mobile} busy={busy || seconds === 0} />}<footer className="test-navigation"><div className="part-tabs" role="tablist" aria-label="Reading sections">{sections.map((s, i) => <button key={s.start} role="tab" aria-selected={section === i} className={section === i ? 'selected' : ''} onClick={() => jump(s.start)}>Part {i + 1}<span>{s.start}–{s.end}</span></button>)}<span className="autosave-label">Saved in this browser</span></div><nav className="question-nav" aria-label="Question navigator">{draft.answers.map((a, i) => i + 1 >= sections[section].start && i + 1 <= sections[section].end ? <button key={i} aria-label={`Question ${i + 1}${a.trim() ? ', answered' : ''}${draft.review.includes(i + 1) ? ', review' : ''}`} aria-current={draft.current === i + 1 ? 'step' : undefined} className={`${a.trim() ? 'answered' : ''} ${draft.current === i + 1 ? 'current' : ''} ${draft.review.includes(i + 1) ? 'flagged' : ''}`} onClick={() => jump(i + 1)}>{i + 1}</button> : null)}</nav><div className="navigation-bottom"><span className="small">{answered}/40 answered · ○ Review</span><button disabled={busy} onClick={() => setModal('submit')}>Submit test</button><div className="navigation-arrows"><button aria-label="Previous question" disabled={draft.current === 1} onClick={() => jump(draft.current - 1)}>←</button><button aria-label="Next question" disabled={draft.current === 40} onClick={() => jump(draft.current + 1)}>→</button></div></div></footer></>}
    {view === 'results' && result && <main className="c19-results"><a href="/">← Test library</a><h1>{result.score}/40</h1><p>Incorrect answers are shown in red. Reveal answers when you are ready to review the explanations.</p><div className="c19-actions"><button disabled={busy || Boolean(reveal)} onClick={() => setModal('reveal')}>Reveal answers</button><button disabled={busy} onClick={retake}>Retake</button><button disabled={busy} onClick={() => setView('history')}>History</button></div>{!history.some(a => a.id === result.id) && <button onClick={() => saveAttempt(result)}>Retry saving attempt</button>}<ol className="c19-result-list">{result.answers.map((a, i) => <li key={i} className={result.wrong.includes(i + 1) ? 'c19-wrong' : 'c19-correct'}><strong>{i + 1}.</strong><span>{a || '(blank)'}<small>{result.wrong.includes(i + 1) ? ' ✗ Incorrect' : ' ✓ Right'}</small></span>{reveal && <div className="c19-explanation"><p>Correct: {reveal[i].answer}</p><p>Why: {reveal[i].explanation}</p></div>}</li>)}</ol></main>}
    {view === 'history' && <main className="c19-results"><a href="/">← Test library</a><h1>C19-1 · History</h1><p>{stats.attempts} attempts · Best: {stats.best ?? '—'}/40 · Latest: {stats.latest ?? '—'}/40 · Improvement vs previous: {stats.improvement === null ? '—' : `${stats.improvement > 0 ? '+' : ''}${stats.improvement}`}</p><button onClick={retake}>Retake</button>{draft && <button onClick={() => setView('test')}>Resume test</button>}<div className="c19-table"><table><thead><tr><th>Attempt</th><th>Date</th><th>Score</th><th>Change</th><th>Answers</th></tr></thead><tbody>{history.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{new Date(a.date).toLocaleString()}</td><td>{a.score}/40</td><td>{i ? `${a.score - history[i - 1].score > 0 ? '+' : ''}${a.score - history[i - 1].score}` : '—'}</td><td><button onClick={() => { setResult(a); setReveal(null); setView('results'); }}>View answers</button></td></tr>)}</tbody></table></div>{!history.length && <p>No saved attempts yet. Retake as often as you like.</p>}</main>}
    {modal && <Modal title={{ settings: 'Settings', help: 'Help', submit: 'Submit test?', reveal: 'Reveal answers?' }[modal] || ''} onClose={() => setModal('')}>
      {modal === 'settings' && <><fieldset><legend>Text size</legend>{[['regular', 'Regular'], ['large', 'Large'], ['extra', 'Extra Large']].map(([v, label]) => <label className="setting-option" key={v}><input type="radio" name="size" checked={size === v} onChange={() => setSize(v)} />{label}</label>)}</fieldset><fieldset><legend>Contrast</legend>{[['light', 'Black on White'], ['dark', 'White on Black'], ['yellow', 'Yellow on Black']].map(([v, label]) => <label className="setting-option" key={v}><input type="radio" name="contrast" checked={contrast === v} onChange={() => setContrast(v)} />{label}</label>)}</fieldset></>}
      {modal === 'help' && <><p>Current task: {content?.sections[section].groups.find(g => g.questions.some(q => q.number === draft?.current))?.type || 'Reading'}. Choose a radio option for multiple choice or TRUE/FALSE/NOT GIVEN; use dropdowns for matching. Type directly into inline blanks for completion, observing word limits. Short answers use a text box. Copy and paste from the passage works.</p><p>Part tabs show one part at a time. Number buttons jump to a question; arrows move across parts. Filled numbers have answers; circles mark questions for review.</p><p>Select words in either pane, then choose Highlight or Notes from the popup or right-click menu. Clear removes marks from the selection; Clear all removes all marks and notes. Edit or delete notes below the questions.</p><p>Each pane scrolls separately. On a phone, switch between Passage and Questions. Hide covers the screen while the timer continues. Work saves in this browser; the test submits at zero.</p></>}
      {modal === 'submit' && <><p>You have answered {answered} of 40 questions. {40 - answered} unanswered; {draft?.review.length || 0} marked for review. Submit and finish this attempt?</p><button className="primary" disabled={busy} onClick={finish}>{busy ? 'Scoring…' : 'Confirm submission'}</button></>}
      {modal === 'reveal' && <><p>Show correct answers and explanations? Only reveal when you are ready to check your work.</p><button disabled={busy} onClick={revealAnswers}>{busy ? 'Loading…' : 'Confirm reveal'}</button></>}
    </Modal>}
    {hidden && <Modal title="Screen hidden" onClose={() => setHidden(false)}><p>Your timer continues while the screen is hidden.</p><button onClick={() => setHidden(false)}>Resume</button><style>{'.c19-screen .modal { width:100vw;max-width:none;height:100dvh;max-height:none;margin:0; }'}</style></Modal>}
  </div>;
}
