'use client';
import { useEffect, useState } from 'react';
import { privateTests, privateKey, type PrivateTestId } from '@/lib/private-tests';
import { historyStats, type C19Attempt } from '@/lib/c19';
export default function C19Card({ testId = 'c19-1' }: { testId?: PrivateTestId }) {
  const [resume,setResume] = useState(false);
  const [history, setHistory] = useState<C19Attempt[]>([]);
  useEffect(() => { try { setResume(!!localStorage.getItem(privateKey(testId, 'draft'))); const data = JSON.parse(localStorage.getItem(privateKey(testId, 'history')) || '[]'); if (Array.isArray(data)) setHistory(data); } catch {} }, [testId]);
  const stats = historyStats(history);
  return <article className="c19-card"><div><span className="eyebrow">PRIVATE READING TEST · {testId.toUpperCase()}</span><h3>Test {privateTests[testId].testNumber}</h3><p>40 questions · 60 minutes · 3 sections</p><p className="muted">Selectable passages, structured questions, highlights and notes. Progress saved in this browser.</p></div><div className="card-stats"><div><span>Attempts</span><strong>{stats.attempts}</strong></div><div><span>Best score</span><strong>{stats.best === null ? '—' : `${stats.best}/40`}</strong></div><div><span>Last score</span><strong>{stats.latest === null ? '—' : `${stats.latest}/40`}</strong></div></div><div className="c19-actions"><a className="primary" href={`/${testId}?fresh=1`}>Start →</a>{resume && <><a className="secondary" href={`/${testId}`}>Resume</a><span className="small">Your timer keeps running.</span></>}<a className="secondary" href={`/${testId}?view=history`}>History</a></div></article>;
}
