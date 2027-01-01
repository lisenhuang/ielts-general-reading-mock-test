'use client';
import { restoreAttemptAnnotations, deleteAttemptData, saveAttemptAnnotations } from '@/lib/annotation-storage';
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { readingScore, validReadingAttempt } from '@/lib/records';
import Review from './Review';
import { privateTests, privateKey, type PrivateTestId } from '@/lib/private-tests';
import { sections, readingTiming, historyStats, addAttempt, validDraft, type C19Draft, type C19Attempt } from '@/lib/c19';
type View = 'test' | 'results' | 'history';
import C19Reading from './C19Reading';
import { copyAnnotations, validateContent, questionUnits, type StructuredContent } from '@/lib/structured';
export default function C19({ testId = 'c19-1' }: { testId?: PrivateTestId }) {
  const key = (kind: string) => privateKey(testId, kind);
  const [view, setView] = useState<View>('test');
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<C19Draft | null>(null);
  const draftRef = useRef(draft);
  const [history, setHistory] = useState<C19Attempt[]>([]);
  const [result, setResult] = useState<C19Attempt | null>(null);
  const [reveal, setReveal] = useState<{ answer: string; explanation: string }[] | null>(null);
  const autoLoaded = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const autoSubmitted = useRef<string | null>(null);
  const [deleting,setDeleting] = useState<string|null>(null);
  const [modal, setModal] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [size, setSize] = useState('regular');
  const [contrast, setContrast] = useState('light');
  const [content, setContent] = useState<StructuredContent | null>(null);
  const [loading, setLoading] = useState(false);
  async function loadContent() { setLoading(true); try { const response = await fetch(`/api/${testId}/content`, { cache: 'no-store' }); if (!response.ok) throw new Error(); const data = await response.json(); validateContent(data); setContent(data); } catch { setError('Private content could not be loaded. Retry loading or log in again.'); } finally { setLoading(false); } }
  useEffect(() => { void loadContent(); }, []);
  const [hidden, setHidden] = useState(false);
  const [mobile, setMobile] = useState('pages');
  const [warning, setWarning] = useState('');
  const warningRef = useRef(0);
  const [saved, setSaved] = useState('Saved');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(()=>()=>{if(saveTimer.current)clearTimeout(saveTimer.current);},[]);
  const [full, setFull] = useState(false);

  function store(kind: string, value: unknown) { try { if (value === null) localStorage.removeItem(key(kind)); else localStorage.setItem(key(kind), JSON.stringify(value)); return true; } catch { setError('Browser storage is unavailable or full. Your changes may not survive a refresh.'); return false; } }
  useEffect(() => {
    try {
      const savedHistory = restoreAttemptAnnotations(localStorage, key);
      const attempts = Array.isArray(savedHistory) ? savedHistory.filter(validReadingAttempt) : [];
      setHistory(attempts);
      const params = new URLSearchParams(location.search);
      if (params.has('attempt')) {
        const attempt = attempts.find(a => a.id === params.get('attempt'));
        if (attempt) { setResult(attempt); setView('results'); }
        else { setView('history'); setError('That attempt could not be found in this browser.'); }
      } else {
        const pending = JSON.parse(localStorage.getItem(key('result')) || 'null');
        if (validReadingAttempt(pending)) setResult(pending);
        const savedDraft = JSON.parse(localStorage.getItem(key('draft')) || 'null');
        if (validDraft(savedDraft)) { setDraft(savedDraft); draftRef.current = savedDraft; setView('test'); }
        if (params.get('view') === 'history') setView('history');
        else if (params.has('fresh')) { if (savedDraft && !store('draft-backup',savedDraft)) return; draftRef.current=null; start(); window.history.replaceState(null,'',location.pathname); }
        else if (!validDraft(savedDraft)) { location.replace(`/${testId}/info`); return; }
      }
    } catch { setError('Saved browser data could not be read. Check storage permissions.'); }
    try { const settings = JSON.parse(localStorage.getItem(key('settings')) || '{}'); if (['regular','large','extra'].includes(settings.size)) setSize(settings.size); if (['light','dark','yellow'].includes(settings.contrast)) setContrast(settings.contrast); } catch {}
    setReady(true);
    const change = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  useEffect(() => { if (ready) store('settings', { size, contrast }); }, [ready, size, contrast]);
  function update(next: C19Draft) { draftRef.current = next; setDraft(next); setSaved('Saving…'); const ok=store('draft', next); if(saveTimer.current)clearTimeout(saveTimer.current); saveTimer.current=setTimeout(()=>setSaved(ok?'Saved':'Not saved'),350); }
  function saveAttempt(attempt: C19Attempt) { const next = addAttempt(history, attempt); if (store('history', next)) { setHistory(next); return true; } return false; }
  function updateReviewAnnotations(annotations: import('@/lib/structured').Annotation[]) {
    if (!result) return;
    try {
      const next = saveAttemptAnnotations<C19Attempt>(localStorage, key, result.id, annotations);
      setHistory(next.filter(validReadingAttempt)); setResult(next.find(a=>a?.id===result.id)!);
      setSaved('Saved'); setError('');
    } catch { setSaved('Not saved'); setError('Review annotations could not be saved. Please retry the change after checking browser storage.'); }
  }
  async function finish() {
    const d = draftRef.current;
    if (!d || submitting.current) return;
    const timing = readingTiming(d);
    submitting.current = true; autoSubmitted.current = d.id; setBusy(true); setError('');
    try {
      const response = await fetch(`/api/${testId}/score`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: d.answers }), cache: 'no-store', signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Number.isInteger(data.score) || !Array.isArray(data.correct) || data.correct.length !== 40 || !data.correct.every((v: unknown) => typeof v === 'boolean') || data.score !== data.correct.filter(Boolean).length) throw new Error();
      const wrong = data.correct.flatMap((correct: boolean, i: number) => correct ? [] : [i + 1]);
      const attempt: C19Attempt = { id: d.id, ...timing, annotations: copyAnnotations(d.annotations), answers: [...d.answers], wrong, score: data.score, mode: 'auto' };
      autoLoaded.current = attempt.id;
      try { const answers = await fetchReview(); attempt.revealed = true; setReveal(answers); } catch { setReveal(null); setError('Review could not be loaded. Retry loading review; if your session expired, log in again.'); }
      if (!saveAttempt(attempt)) return;
      store('result', attempt);
      store('draft', null); draftRef.current = null; setDraft(null); setResult(attempt); setHidden(false); setModal(''); setView('results');
    } catch {
      setHidden(false); setModal('');
      setError('Scoring is temporarily unavailable. Your answers are saved. Please retry using Submit test; if your session expired, log in again.');
    } finally { submitting.current = false; setBusy(false); }
  }
  async function fetchReview() {
    const response = await fetch(`/api/${testId}/reveal`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (!Array.isArray(data.answers) || data.answers.length !== 40 || !data.answers.every((a: { answer?: unknown; explanation?: unknown } | null) => a && typeof a.answer === 'string' && typeof a.explanation === 'string')) throw new Error();
    return data.answers as {answer:string;explanation:string}[];
  }
  async function loadReview(attempt: C19Attempt) {
    if (submitting.current) return;
    autoLoaded.current = attempt.id; submitting.current = true; setBusy(true); setError('');
    try {
      const answers = await fetchReview(); setReveal(answers);
      setResult(attempt);
    } catch { setError('Review could not be loaded. Retry loading review; if your session expired, log in again.'); }
    finally { submitting.current = false; setBusy(false); }
  }
  useEffect(()=>{ if (view === 'results' && result && !reveal && autoLoaded.current !== result.id) void loadReview(result); },[view,result,reveal]);
  useEffect(() => {
    if (!ready || !draft || view !== 'test') return;
    const tick = () => {
      const current = Date.now(); setNow(current);
      const remaining = draft.deadline - current;
      if (remaining <= 0) { if (autoSubmitted.current !== draft.id) void finish(); return; }
      const level = remaining <= 300000 ? 5 : remaining <= 600000 ? 10 : 0;
      if (level && (warningRef.current === 0 || level < warningRef.current)) { warningRef.current = level; setWarning(`${level} minutes remaining. Check your answers before time runs out.`); }
    };
    tick(); const timer = window.setInterval(tick, 1000); return () => clearInterval(timer);
  });

  function start() { if (!draftRef.current) { const startedAt = Date.now(); const d = { id: crypto.randomUUID(), startedAt, deadline: startedAt + 3600000, answers: Array<string>(40).fill(''), review: [], current: 1, page: 1 }; update(d); warningRef.current = 0; setWarning(''); setNow(Date.now()); } setView('test'); }
  function jump(n: number) { const d = draftRef.current; if (!d) return; update({ ...d, current: n }); setMobile('answers'); }
  function retake() { location.href = `/${testId}/info`; }
  const stats = historyStats(history);
  const seconds = draft ? Math.max(0, Math.ceil((draft.deadline - now) / 1000)) : 3600;
  const timer = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const section = draft ? sections.findIndex(s => draft.current <= s.end) : 0;
  const units = content ? content.sections.flatMap(s=>questionUnits(s.groups)) : [];
  const unitIndex = units.findIndex(u=>u.numbers.includes(draft?.current || 1));
  const answered = draft?.answers.filter(a => a.trim()).length ?? 0;
  if (!ready) return <main className="panel">Opening private practice…</main>;
  return <div className={`test-screen c19-screen scheme-${contrast} text-${size}`}>
    <header className="test-topbar"><div className="test-identity"><strong>General Training Reading · Test {privateTests[testId].testNumber}</strong><small>Candidate: Practice candidate · {testId.toUpperCase()}</small></div><div className={`timer ${seconds <= 600 ? 'timer-warning timer-flash' : ''} ${seconds <= 300 ? 'timer-urgent' : ''}`} role="timer" aria-label="Time remaining">{view === 'test' ? timer : 'Finished'}</div><div className="test-tools"><span className="save-status" aria-live="polite">{saved === 'Saved' ? '✓ Saved' : saved}</span><button onClick={async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { setError('Full screen is unavailable in this browser.'); } }}>{full ? 'Exit full screen' : 'Full screen'}</button><button onClick={() => setHidden(true)}>Hide</button><button onClick={() => setModal('settings')}>Settings</button><button onClick={() => setModal('help')}>Help</button></div></header>
    {error && <div className="c19-notice" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
    {view === 'test' && warning && <div className="c19-notice" role="status">{warning}<button onClick={() => setWarning('')}>Dismiss</button></div>}
    {!content && <div className="c19-notice"><span>{loading ? 'Loading private test…' : 'Test content unavailable.'}</span><button disabled={loading} onClick={loadContent}>Retry loading</button></div>}
    {view === 'test' && draft && <><div className="c19-mobile-tabs"><button onClick={() => setMobile('pages')}>Passage</button><button onClick={() => setMobile('answers')}>Questions</button></div>{content && <C19Reading content={content} draft={draft} update={update} mobile={mobile} busy={busy || seconds === 0} />}<footer className="test-navigation"><div className="part-tabs" role="tablist" aria-label="Reading sections">{sections.map((s, i) => <button key={s.start} role="tab" aria-selected={section === i} className={section === i ? 'selected' : ''} onClick={() => jump(s.start)}>Part {i + 1}<span>{draft.answers.slice(s.start-1,s.end).filter(a=>a.trim()).length} of {s.end-s.start+1}</span></button>)}<span className="autosave-label">Saved in this browser</span></div><nav className="question-nav" aria-label="Question navigator">{(content ? questionUnits(content.sections[section].groups) : []).map(u => <button key={u.label} aria-label={`Question ${u.label}`} aria-current={u.numbers.includes(draft.current) ? 'step' : undefined} className={`${u.numbers.every(n=>draft.answers[n-1].trim()) ? 'answered' : ''} ${u.numbers.includes(draft.current) ? 'current' : ''} ${u.numbers.some(n=>draft.review.includes(n)) ? 'flagged' : ''}`} onClick={()=>jump(u.numbers[0])}>{u.label}</button>)}</nav><div className="progress-segments" aria-label="Answer progress">{draft.answers.map((a,i)=><span key={i} className={a.trim()?'done':''} />)}</div><div className="navigation-bottom"><span className="small">{answered}/40 answered · ○ Review · ◷ {timer}</span><button disabled={busy} onClick={() => setModal('submit')}>Finish section</button><button onClick={()=>setHidden(true)}>Pause</button><button onClick={()=>{if(store('draft',draft))location.href='/';}}>Exit</button><div className="navigation-arrows"><button aria-label="Previous question" disabled={draft.current === 1} onClick={() => jump(units[Math.max(0,unitIndex-1)]?.numbers[0] || 1)}>←</button><button aria-label="Next question" disabled={unitIndex === units.length-1} onClick={() => jump(units[Math.min(units.length-1,unitIndex+1)]?.numbers[0] || 40)}>→</button></div></div></footer></>}
    {view === 'results' && result && (reveal && content ? <Review key={result.id} embedded annotations={result.annotations} onAnnotationsChange={updateReviewAnnotations} content={content} data={{answers:reveal, selected:result.answers, wrong:result.wrong}} score={result.score} onRetake={retake} onHistory={()=>setView('history')} onExit={()=>{location.href='/';}} extra={!history.some(a=>a.id===result.id) && <button onClick={()=>saveAttempt(result)}>Retry saving attempt</button>} /> : <section className="review-workspace"><div className="review-loading" role="status">{busy ? 'Loading review…' : 'Review unavailable.'}</div><div className="review-summary"><button disabled={busy} onClick={()=>loadReview(result)}>Retry loading review</button><button disabled={busy} onClick={retake}>Try again</button><button disabled={busy} onClick={()=>setView('history')}>History</button><a href="/">Exit</a>{!history.some(a=>a.id===result.id) && <button onClick={()=>saveAttempt(result)}>Retry saving attempt</button>}</div></section>)}
    {view === 'history' && <main className="c19-results"><a href="/">← Test library</a> · <a href="/records">All records</a><h1>{testId.toUpperCase()} · History</h1><p>{stats.attempts} attempts · Best: {readingScore(stats.best)} · Latest: {readingScore(stats.latest)} · Improvement vs previous: {stats.improvement === null ? '—' : `${stats.improvement > 0 ? '+' : ''}${stats.improvement}`}</p><p className="small">Band scores are approximate.</p><button onClick={retake}>Try again</button>{history.length>0&&<button onClick={()=>setDeleting('all')}>Clear all history</button>}{draft && <button onClick={() => setView('test')}>Resume test</button>}<div className="c19-table"><table><thead><tr><th>Attempt</th><th>Date</th><th>Score</th><th>Change</th><th>Answers</th></tr></thead><tbody>{history.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{new Date(a.date).toLocaleString()}</td><td>{readingScore(a.score)}</td><td>{i ? `${a.score - history[i - 1].score > 0 ? '+' : ''}${a.score - history[i - 1].score}` : '—'}</td><td>{a.revealed && <span className="badge">Revealed</span>}<button onClick={() => { autoLoaded.current = null; setError(''); setResult(a); setReveal(null); setView('results'); }}>View review</button><button onClick={()=>setDeleting(a.id)}>Delete attempt</button></td></tr>)}</tbody></table></div>{!history.length && <p>No saved attempts yet. Retake as often as you like.</p>}</main>}
    {deleting&&<Modal title="Delete history?" onClose={()=>setDeleting(null)}><p>{deleting==='all'?`${history.length} attempts`:history.filter(a=>a.id===deleting).map(a=>`${new Date(a.date).toLocaleString()} · ${a.score}/40`).join('')}</p><p>This cannot be undone.</p><button onClick={()=>setDeleting(null)}>Cancel</button><button onClick={()=>{try {const ids=deleting==='all'?history.map(a=>a.id):[deleting];const next=deleteAttemptData(localStorage,key,ids) as C19Attempt[];{setHistory(next);if(deleting==='all'||result?.id===deleting){setResult(null);setReveal(null);setView('history');}setDeleting(null);}} catch {setError('This attempt could not be deleted. Please try again.');}}}>Confirm delete</button></Modal>}
    {modal && <Modal title={{ settings: 'Settings', help: 'Help', submit: 'Submit test?' }[modal] || ''} onClose={() => setModal('')}>
      {modal === 'settings' && <><fieldset><legend>Text size</legend>{[['regular', 'Regular'], ['large', 'Large'], ['extra', 'Extra Large']].map(([v, label]) => <label className="setting-option" key={v}><input type="radio" name="size" checked={size === v} onChange={() => setSize(v)} />{label}</label>)}</fieldset><fieldset><legend>Contrast</legend>{[['light', 'Black on White'], ['dark', 'White on Black'], ['yellow', 'Yellow on Black']].map(([v, label]) => <label className="setting-option" key={v}><input type="radio" name="contrast" checked={contrast === v} onChange={() => setContrast(v)} />{label}</label>)}</fieldset></>}
      {modal === 'help' && <><p>In review, answers are read-only. Passage and question highlights and notes remain editable and save to that attempt immediately.</p><p>Current task: {content?.sections[section].groups.find(g => g.questions.some(q => q.number === draft?.current))?.type || 'Reading'}. Choose a radio option for multiple choice or TRUE/FALSE/NOT GIVEN; use the table, dropdown or phrase bank for matching. Drag phrases to blanks or select a phrase then a blank; use a blank’s list or type a letter for keyboard access. Choose-TWO/THREE groups enforce their selection limit. Type directly into inline blanks for completion, observing word limits. Short answers use a text box. Copy and paste from the passage works.</p><p>Part tabs show one part at a time. Number buttons jump to a question; arrows move across parts. Filled numbers have answers; circles mark questions for review.</p><p>Select words in either pane, then choose Highlight or Notes from the popup or right-click menu. Clear removes marks from the selection; Clear all removes all marks and notes. Click/tap a dashed-underlined phrase to see, edit or delete its note.</p><p>Drag the divider or use its arrow keys to resize panes. Double-click it to reset. Each pane scrolls separately. On a phone, switch between Passage and Questions. Hide covers the screen while the timer continues. Work saves in this browser; the test submits at zero.</p></>}
      {modal === 'submit' && <><p>You have answered {answered} of 40 questions. {40 - answered} unanswered; {draft?.review.length || 0} marked for review. Submit and finish this attempt?</p><button className="primary" disabled={busy} onClick={finish}>{busy ? 'Scoring…' : 'Confirm submission'}</button></>}

    </Modal>}
    {hidden && <Modal title="Screen hidden" onClose={() => setHidden(false)}><p>Your timer continues while the screen is hidden.</p><button onClick={() => setHidden(false)}>Resume</button><style>{'.c19-screen .modal { width:100vw;max-width:none;height:100dvh;max-height:none;margin:0; }'}</style></Modal>}
  </div>;
}
