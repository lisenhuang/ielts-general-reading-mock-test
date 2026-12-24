'use client';
import { useEffect, useState } from 'react';
import { C19_TITLE, c19Key, historyStats, type C19Attempt } from '@/lib/c19';
export default function C19Card() {
  const [history, setHistory] = useState<C19Attempt[]>([]);
  useEffect(() => { try { const data = JSON.parse(localStorage.getItem(c19Key('history')) || '[]'); if (Array.isArray(data)) setHistory(data); } catch {} }, []);
  const stats = historyStats(history);
  return <article className="c19-card"><div><span className="eyebrow">PRIVATE READING TEST · C19-1</span><h2>{C19_TITLE}</h2><p>40 questions · 60 minutes · 3 sections</p><p className="muted">Selectable passages, structured questions, highlights and notes. Progress saved in this browser.</p></div><div className="card-stats"><div><span>Attempts</span><strong>{stats.attempts}</strong></div><div><span>Best score</span><strong>{stats.best === null ? '—' : `${stats.best}/40`}</strong></div><div><span>Last score</span><strong>{stats.latest === null ? '—' : `${stats.latest}/40`}</strong></div></div><div className="c19-actions"><a className="primary" href="/c19-1">Start →</a><a className="secondary" href="/c19-1?view=history">History</a></div></article>;
}
