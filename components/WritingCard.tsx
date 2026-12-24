'use client';
import {useEffect,useState} from 'react';
import {writingTests,writingKey,validWritingHistory,validWritingDraft,type WritingAttempt} from '@/lib/writing';
export default function WritingCard({testId}:{testId:string}) {
 const meta=writingTests[testId];const [history,setHistory]=useState<WritingAttempt[]>([]);const [resume,setResume]=useState(false);
 useEffect(()=>{try{const h=JSON.parse(localStorage.getItem(writingKey(testId,'history'))||'[]');if(validWritingHistory(h))setHistory(h);setResume(validWritingDraft(JSON.parse(localStorage.getItem(writingKey(testId,'progress'))||'null')));}catch{}},[testId]);
 const latest=history.at(-1);
 return <article className="writing-card"><span className="eyebrow">PRIVATE WRITING TEST · C{meta.book}</span><h3>Test {meta.testNumber}</h3><p>2 tasks · 60 minutes · 150 / 250 words</p><div className="card-stats"><div><span>Attempts</span><strong>{history.length}</strong></div><div><span>Task 1 words</span><strong>{latest?.task1Words??'—'}</strong></div><div><span>Task 2 words</span><strong>{latest?.task2Words??'—'}</strong></div></div><p className="small">Last attempt: {latest?new Date(latest.date).toLocaleString():'—'}</p>{meta.available?<><div className="c19-actions"><a className="primary" href={`/${testId}`}>{resume?'Resume':'Start'} →</a><a className="secondary" href={`/${testId}?history=1`}>History</a></div>{resume&&<p className="small">Your timer keeps running. Resume to continue or save an expired attempt.</p>}</>:<p className="muted">Unavailable: the supplied pages do not include the required Task 1.</p>}</article>;
}
