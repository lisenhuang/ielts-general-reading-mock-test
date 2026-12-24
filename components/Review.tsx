'use client';
import { useState } from 'react';
import { readingBand } from '@/lib/band';
import { partFor, type StructuredContent } from '@/lib/structured';
import type { C19Draft } from '@/lib/c19';
import C19Reading from './C19Reading';
import { ReviewContext, type ReviewData } from './ReviewFeedback';
export default function Review({ content, data, score }: { content: StructuredContent; data: ReviewData; score: number }) {
  const [current, setCurrent] = useState(1);
  const [mobile, setMobile] = useState('answers');
  const part = partFor(current);
  const draft: C19Draft = { id:'review', deadline:0, answers:data.selected, review:[], current, page:1 };
  return <ReviewContext.Provider value={data}><section className="review-workspace" aria-label="Read-only answer review"><div className="review-heading"><strong>Answer review</strong><span>Read-only · General Training Reading</span></div><div className="c19-mobile-tabs"><button onClick={()=>setMobile('pages')}>Passage</button><button onClick={()=>setMobile('answers')}>Questions</button></div><C19Reading content={content} draft={draft} update={d=>setCurrent(d.current)} busy mobile={mobile} /><footer className="review-footer"><div className="part-tabs" role="tablist" aria-label="Review parts">{content.sections.map((s,i)=><button key={i} role="tab" aria-selected={part===i} onClick={()=>setCurrent(s.groups[0].questions[0].number)}>Part {i+1}</button>)}</div><nav className="question-nav" aria-label="Review question navigator">{content.sections[part].groups.flatMap(g=>g.questions).map(q=><button key={q.number} aria-label={`Question ${q.number}: ${data.wrong.includes(q.number)?'incorrect':'correct'}`} aria-current={current===q.number?'step':undefined} className={`${data.wrong.includes(q.number)?'review-nav-wrong':'review-nav-right'} ${current===q.number?'current':''}`} onClick={()=>setCurrent(q.number)}>{q.number}</button>)}</nav><div className="review-summary" aria-label="Review score summary"><strong>Band score {readingBand(score).toFixed(1)} <small>(approx.)</small></strong><span>Total <b>40</b></span><span className="review-wrong">Wrong <b>{40-score}</b></span><span className="review-right">Correct <b>{score}</b></span><small>General Training · varies by version</small></div></footer></section></ReviewContext.Provider>;
}
