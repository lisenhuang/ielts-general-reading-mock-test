'use client';
import { useEffect, useState } from 'react';
import Modal from './Modal';
import { buildRecords, filterRecords, formatDuration, formatTime, groupRecords, localDate, recordChip, recordSources, type RecordFilter, type RecordItem } from '@/lib/records';

export default function Records() {
  const [items,setItems] = useState<RecordItem[]>([]), [ready,setReady] = useState(false);
  const [filter,setFilter] = useState<RecordFilter>('All'), [deleting,setDeleting] = useState<RecordItem|null>(null), [error,setError] = useState('');
  function refresh() {
    const histories: Record<string,unknown> = {};
    for (const source of recordSources) {
      try { histories[source.historyKey] = JSON.parse(localStorage.getItem(source.historyKey) || '[]'); } catch { /* Keep unreadable entries untouched. */ }
    }
    setItems(buildRecords(histories)); setReady(true);
  }
  useEffect(() => { refresh(); window.addEventListener('storage',refresh); return () => window.removeEventListener('storage',refresh); },[]);
  function remove(item: RecordItem) {
    try {
      const raw = localStorage.getItem(item.historyKey);
      const history: unknown = JSON.parse(raw || '[]');
      if (!Array.isArray(history)) throw new Error();
      const next = history.filter(a => !a || a.id !== item.attempt.id);
      const result = item.resultKey ? localStorage.getItem(item.resultKey) : null;
      let clearResult = false;
      try { clearResult = !!result && JSON.parse(result)?.id === item.attempt.id; } catch { /* Preserve unreadable results. */ }
      // If clearing the matching result fails, restore history before reporting failure.
      localStorage.setItem(item.historyKey,JSON.stringify(next));
      try { if (clearResult) localStorage.removeItem(item.resultKey!); }
      catch (cause) { if (raw === null) localStorage.removeItem(item.historyKey); else localStorage.setItem(item.historyKey,raw); throw cause; }
      setDeleting(null); setError(''); refresh();
    } catch { setError('This record could not be deleted. Browser storage may be unavailable or full. Please try again.'); }
  }
  return <div className="site-shell records-shell"><header className="site-header"><a className="brand" href="/">IELTS Mock Tests</a><nav className="library-header-actions"><a className="secondary" href="/">Test library</a><form action="/api/logout" method="post"><button>Log out</button></form></nav></header><main className="main-content records-main"><h1>Records</h1><p className="muted">All your Reading and Writing attempts saved in this browser.</p>
    {error && <p role="alert">{error}</p>}
    {!ready ? <p role="status">Loading records…</p> : <><nav className="records-filters" aria-label="Filter records">{(['All','Reading','Writing'] as const).map(value => <button key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value} ({filterRecords(items,value).length})</button>)}</nav>
    {groupRecords(items,filter).map(group => <section className="records-date" key={group.date} aria-label={group.heading}><h2>{group.heading}</h2><div className="records-grid">{group.records.map(item => <article className="record-card" key={`${item.testId}:${item.attempt.id}`}><header className="record-header"><div><h3>{item.title}</h3><span className="record-completed">Completed</span></div><div className="record-time"><time dateTime={item.attempt.date}>{formatTime(item.attempt.date)}</time><button className="record-delete" aria-label={`Delete ${item.title} attempt from ${localDate(item.attempt.date)} ${formatTime(item.attempt.date)}`} onClick={()=>{setError('');setDeleting(item);}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg></button></div></header><p className="record-chip">{recordChip(item)}</p><footer className="record-bottom"><span>Total time: {formatDuration(item.attempt.durationSeconds)}</span><div><a className="secondary" href={`/${item.testId}/info`}>Retake</a><a className="secondary" href={`/${item.testId}?${item.skill==='Reading'?'view=results&':''}attempt=${encodeURIComponent(item.attempt.id)}`}>View details</a></div></footer></article>)}</div></section>)}
    {!filterRecords(items,filter).length && <section className="records-empty"><h2>{items.length ? `No ${filter} records yet.` : 'No records yet.'}</h2>{!items.length && <><p>Complete a Reading or Writing test and your attempts will appear here.</p><a className="secondary" href="/">Test library</a></>}</section>}<p className="small">Reading band scores are approximate.</p></>}
  </main>{deleting && <Modal title="Delete saved attempt?" onClose={()=>setDeleting(null)}><p>{deleting.title} · {localDate(deleting.attempt.date)} {formatTime(deleting.attempt.date)}</p><p>{recordChip(deleting)}</p><p>This cannot be undone.</p>{error && <p role="alert">{error}</p>}<button onClick={()=>setDeleting(null)}>Cancel</button><button onClick={()=>remove(deleting)}>Confirm delete</button></Modal>}</div>;
}
