'use client';
import { createContext, useContext, useState } from 'react';
import type { Evidence } from '@/lib/evidence';
export interface ReviewAnswer { answer: string; explanation: string; accepted?: string[]; evidence?: Evidence }
export interface ReviewData { answers: ReviewAnswer[]; selected: string[]; wrong: number[]; evidence?: Evidence; locate?: (number:number)=>void; clear?:()=>void; locateVersion?:number }
export const ReviewContext = createContext<ReviewData | null>(null);
export function useReview() { return useContext(ReviewContext); }
export {optionReview} from '@/lib/review';
export function ReviewFeedback({ number }: { number: number }) {
 const data=useReview(); const [open,setOpen]=useState(false);
 if(!data)return null;
 const entry=data.answers[number-1];
 return <span className="review-feedback"><details onToggle={e=>setOpen(e.currentTarget.open)}><summary>解析 Explanation <span className="sr-only">for question {number}</span></summary>{open&&<><span className={data.wrong.includes(number)?'review-wrong':'review-right'}>Your answer: {data.selected[number-1]||'(blank)'} {data.wrong.includes(number)?'✗':'✓'}</span><span className="review-right">Correct answer: {entry.answer}</span><span>{entry.explanation||'No explanation available for this saved attempt.'}</span>{entry.evidence&&<>{entry.evidence.kind==='absence'&&<span>The passage does not mention this information. The nearest relevant paragraph is shown.</span>}<button onClick={()=>data.locate?.(number)}>{entry.evidence.kind==='absence'?'📍 Show relevant paragraph · 查看相关段落':'📍 Show in passage · 在原文中定位'}</button>{data.evidence&&<button onClick={data.clear}>Clear highlight · 清除高亮</button>}</>}</>}</details></span>;
}
export function selectedReview(data: ReviewData | null, number: number) { return data ? data.wrong.includes(number) ? 'review-selected-wrong' : 'review-selected-correct' : ''; }
