'use client';
import { useState, useRef, type PointerEvent, type MouseEvent, type ReactNode } from 'react';
import { useReview, optionReview, selectedReview } from './ReviewFeedback';
import type { Group, Option } from '@/lib/structured';
type Props = { group: Group; answers: string[]; disabled?: boolean; answer: (n: number, value: string) => void; render: (s: string, key: string) => ReactNode; review: (n: number) => ReactNode };
export function MatchingTable({ group, answers, disabled, answer, render, review }: Props) {
  const reviewData = useReview();
  const opts = group.options || group.questions[0].options || [];
  return <div className="matching-table"><table><thead><tr><th scope="col">Statement</th>{opts.map(o => <th scope="col" key={o.value} className={group.questions.some(q=>answers[q.number-1]===o.value)?'used-column':''}>{o.value}</th>)}<th scope="col">Review</th></tr></thead><tbody>{group.questions.map(q => <tr id={`question-${q.number}`} key={q.number} data-question={q.number}><th scope="row"><strong>{q.number} </strong>{render(q.prompt, `q${q.number}`)}</th>{opts.map(o => <td key={o.value} className={`${optionReview(reviewData,[q.number],o.value)} ${answers[q.number-1] === o.value ? 'selected-cell' : ''}`} ><input type="radio" name={`q${q.number}`} aria-label={`Question ${q.number}, ${o.value}`} checked={answers[q.number-1] === o.value} disabled={disabled} onChange={() => answer(q.number, o.value)} /></td>)}<td>{review(q.number)}<button aria-label={`Clear question ${q.number}`} onClick={() => answer(q.number, '')} disabled={disabled}>Clear</button></td></tr>)}</tbody></table></div>;
}
export function ChooseMultiple({ group, answers, disabled, setAnswers, render, review }: Omit<Props,'answer'> & { setAnswers: (values: string[]) => void }) {
  const reviewData = useReview();
  const limit = group.choose!;
  const selected = group.questions.map(q => answers[q.number-1]).filter(Boolean);
  const opts = group.options || group.questions[0].options || [];
  return <fieldset className="choose-multiple" data-question={group.questions[0].number}><legend>Choose {limit === 2 ? 'TWO' : 'THREE'} letters</legend><p>{render(group.questions[0].prompt, `q${group.questions[0].number}`)}</p>{opts.map(o => <label className={`choice-row ${optionReview(reviewData,group.questions.map(q=>q.number),o.value)} ${selected.includes(o.value) ? 'selected-option' : ''}`} key={o.value}><input type="checkbox" checked={selected.includes(o.value)} disabled={disabled || (!selected.includes(o.value) && selected.length >= limit)} onChange={() => setAnswers(selected.includes(o.value) ? selected.filter(v => v !== o.value) : [...selected,o.value])} /><span><strong>{o.value} </strong>{render(o.text, `multi-${group.questions[0].number}-${o.value}`)}</span></label>)}<p aria-live="polite">{selected.length} of {limit} selected.{selected.length >= limit && ' Limit reached. Clear a selection to choose another.'}</p>{group.questions.map(q => <span key={q.number} data-question={q.number}>{review(q.number)}</span>)}</fieldset>;
}
export function RadioQuestion({ number, options, value, disabled, onChange, render, lettered }: { lettered?:boolean; number:number; options:Option[]; value:string; disabled?:boolean; onChange:(v:string)=>void; render:(s:string,key:string)=>ReactNode }) {
 const reviewData = useReview();
 return <div role="radiogroup" aria-label={`Answer for question ${number}`} className="radio-options">{options.map(o => <label className={`${optionReview(reviewData,[number],o.value)} ${value === o.value ? 'selected-option' : ''}`} key={o.value}><input type="radio" name={`q${number}`} checked={value === o.value} disabled={disabled} onChange={() => onChange(o.value)} /><span>{lettered && <strong>{o.value} </strong>}{render(o.text,`q${number}-${o.value}`)}</span></label>)}<button className="clear-answer" disabled={disabled} onClick={() => onChange('')}>Clear answer</button></div>;
}
export function CompletionInput({ number, value, disabled, focus, answer }: { number:number; value:string; disabled?:boolean; focus:()=>void; answer:(v:string)=>void }) {
 const data = useReview();
 return <input className={`answer-input ${selectedReview(data, number)}`} aria-label={`Answer for question ${number}`} placeholder={String(number)} value={value} onFocus={focus} onChange={e=>answer(e.target.value)} maxLength={500} autoComplete="off" spellCheck={false} disabled={disabled} />;
}
export function OptionBank({ group, answers, disabled, answer, render, review, children }: Props & { children?: (blank:(n:number)=>ReactNode)=>ReactNode }) {
 const data = useReview();
 const [picked,setPicked] = useState('');
 const lastTouch = useRef(0);
 const activate = (action:()=>void) => ({onPointerUp:(e:PointerEvent<HTMLButtonElement>)=>{if(e.pointerType==='touch'){e.preventDefault();lastTouch.current=Date.now();action();}},onClick:(e:MouseEvent<HTMLButtonElement>)=>{if(e.detail===0 || Date.now()-lastTouch.current>700)action();}});
 const opts=group.options || group.questions[0].options || [];
 const used=(value:string)=>group.questions.some(q=>answers[q.number-1]===value);
 function put(n:number,value:string) { if(disabled || !opts.some(o=>o.value===value) || (!group.reuseOptions && used(value) && answers[n-1]!==value)) return; answer(n,value);setPicked(''); }
 function blank(n:number) { const value=answers[n-1], opt=opts.find(o=>o.value===value); return <span className="bank-slot" data-question={n}><button className={`bank-blank ${opt?'filled':''} ${selectedReview(data,n)}`} aria-label={`Blank ${n}${opt?', '+opt.value:''}`} disabled={disabled} draggable={!!opt && !disabled} onDragStart={e=>{e.dataTransfer.setData('text/plain',value);e.dataTransfer.setData('application/x-question',String(n));}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();put(n,e.dataTransfer.getData('text/plain'));}} {...activate(()=>opt?answer(n,''):put(n,picked))} onKeyDown={e=>{const o=opts.find(o=>o.value.toLowerCase()===e.key.toLowerCase());if(o){e.preventDefault();put(n,o.value);}}}>{opt?`${opt.value} — ${opt.text}`:String(n)}</button><select aria-label={`Answer for question ${n}`} value={value} disabled={disabled} onChange={e=>e.target.value?put(n,e.target.value):answer(n,'')}><option value="">Select {n}</option>{opts.map(o=><option key={o.value} value={o.value} disabled={!group.reuseOptions && used(o.value) && value!==o.value}>{o.value} — {o.text}</option>)}</select>{review(n)}</span>; }
 return <div className="option-bank-group">{children?children(blank):group.questions.map(q=><p key={q.number}>{render(q.prompt,`q${q.number}`)} {blank(q.number)}</p>)}<div className="phrase-bank" aria-label="Phrase bank" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const n=Number(e.dataTransfer.getData('application/x-question'));if(!disabled && group.questions.some(q=>q.number===n))answer(n,'');}}><p>Drag a phrase to a blank, or select a phrase then a blank. Click a filled blank to return it. You can also use the lists or type a letter on a blank.</p>{opts.map(o=><button key={o.value} draggable={!disabled && (group.reuseOptions || !used(o.value))} disabled={disabled || (!group.reuseOptions && used(o.value))} aria-pressed={picked===o.value} className={`phrase-chip ${optionReview(data,group.questions.map(q=>q.number),o.value)}`} {...activate(()=>setPicked(picked===o.value?'':o.value))} onDragStart={e=>e.dataTransfer.setData('text/plain',o.value)}>{o.value} — {o.text}</button>)}</div></div>;
}
export function MatchingDropdown({ number, options, value, disabled, onChange }: { number:number; options:Option[]; value:string; disabled?:boolean; onChange:(v:string)=>void }) {
 const data = useReview();
 return <select className={selectedReview(data, number)} aria-label={`Answer for question ${number}`} value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}><option value="">Select an answer</option>{options.map(o=><option key={o.value} value={o.value}>{o.value === o.text ? o.text : `${o.value} — ${o.text}`}</option>)}</select>;
}
export function ShortAnswer(props: Parameters<typeof CompletionInput>[0]) { return <CompletionInput {...props} />; }
