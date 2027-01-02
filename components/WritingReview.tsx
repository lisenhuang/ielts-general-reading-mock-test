'use client';
import {useEffect,useRef,useState} from 'react';
import {writingTests,type WritingAttempt,type WritingContent} from '@/lib/writing';
import {validateExamples,type WritingExamples} from '@/lib/examples';
import {criterionKeys,estimateTimeoutMs,normalizedEstimate,type WritingEstimate} from '@/lib/estimate';
import {saveWritingEstimate} from '@/lib/writing-estimate-storage';
import type {Annotation} from '@/lib/structured';
import WritingPrompt from './WritingPrompt';
import WritingAdvice from './WritingAdvice';

type Props={testId:string;attempt:WritingAttempt;content:WritingContent|null;updateAnnotations:(annotations:Annotation[])=>void;autoEstimate:boolean;onEstimateSaved:(attempt:WritingAttempt)=>void};
const pause=(signal:AbortSignal)=>new Promise<void>((resolve,reject)=>{
 if(signal.aborted){reject(new Error('Cancelled'));return;}
 const abort=()=>{clearTimeout(timer);reject(new Error('Cancelled'));};
 const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},3000);
 signal.addEventListener('abort',abort,{once:true});
});
export default function WritingReview({testId,attempt,content,updateAnnotations,autoEstimate,onEstimateSaved}:Props) {
 const [task,setTask]=useState<1|2>(1),[examples,setExamples]=useState<WritingExamples|null>(null),[exampleError,setExampleError]=useState(''),[exampleRetry,setExampleRetry]=useState(0);
 const [estimate,setEstimate]=useState<WritingEstimate|undefined>(attempt.estimate),[running,setRunning]=useState(false),[failure,setFailure]=useState(''),[elapsed,setElapsed]=useState(0);
 const [queued,setQueued]=useState(false);
 const run=useRef<AbortController|null>(null),automatic=useRef(false),savedCallback=useRef(onEstimateSaved);savedCallback.current=onEstimateSaved;
 const meta=writingTests[testId];
 useEffect(()=>{
  const controller=new AbortController();setExampleError('');
  fetch(`/api/${testId}/examples`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({submitted:true}),cache:'no-store',signal:controller.signal})
   .then(async response=>{if(!response.ok)throw new Error();const data:unknown=await response.json();validateExamples(data);if(data.id!==testId)throw new Error();setExamples(data);})
   .catch(()=>{if(!controller.signal.aborted)setExampleError('Band 7.0 examples could not be loaded. Please retry.');});
  return()=>controller.abort();
 },[testId,exampleRetry]);
 async function startEstimate(){
  if(run.current)return;
  const controller=new AbortController();run.current=controller;
  const started=Date.now();setRunning(true);setQueued(false);setFailure('');setElapsed(0);
  const ticker=setInterval(()=>setElapsed(Math.floor((Date.now()-started)/1000)),1000);
  let timedOut=false;
  const expire=()=>{timedOut=true;controller.abort();};
  let deadline=setTimeout(expire,estimateTimeoutMs);
  try {
   const response=await fetch(`/api/${testId}/estimate`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({submitted:true,texts:attempt.texts}),cache:'no-store',signal:controller.signal});
   const created=await response.json();
   if(!response.ok)throw new Error(created.error||'Band estimation could not start.');
   if(typeof created.jobId!=='string'||!/^[a-f0-9]{32}$/.test(created.jobId))throw new Error('Invalid estimate job.');
   for(;;){
    await pause(controller.signal);
    const status=await fetch(`/api/${testId}/estimate?job=${created.jobId}`,{cache:'no-store',signal:controller.signal});
    const data=await status.json();
    if(!status.ok||data.status==='error')throw new Error(data.error||'Band estimation failed. Please try again.');
    if(data.status==='done'){
     const result=normalizedEstimate(data.result);
     const saved=saveWritingEstimate(localStorage,testId,attempt.id,result);
     setEstimate(saved.estimate);savedCallback.current(saved);break;
    }
    if(!['queued','running'].includes(data.status))throw new Error('Invalid estimate status.');
    setQueued(data.status==='queued');
    // A confirmed queue wait must not consume the model's processing time.
    if(data.status==='queued'){
     clearTimeout(deadline);
     deadline=setTimeout(expire,estimateTimeoutMs);
    }
   }
  }catch(error){
   if(timedOut)setFailure('Band estimation timed out. Please try again.');
   else if(!controller.signal.aborted)setFailure(error instanceof Error?error.message:'Band estimation failed. Please try again.');
  }finally{clearInterval(ticker);clearTimeout(deadline);if(run.current===controller){run.current=null;setRunning(false);}}
 }
 useEffect(()=>{
  let active=true;
  // Deferring avoids duplicate creates during React's development effect replay.
  queueMicrotask(()=>{if(active&&autoEstimate&&!attempt.estimate&&!automatic.current){automatic.current=true;void startEstimate();}});
  return()=>{active=false;run.current?.abort();run.current=null;};
 },[]);
 const example=examples?.tasks[task-1],selected=estimate?.tasks[task-1];
 const labels={task:task===1?'Task Achievement':'Task Response',coherence:'Coherence & Cohesion',lexical:'Lexical Resource',grammar:'Grammatical Range & Accuracy'};
 return <section className="writing-study-guide">
  <p className="writing-guide-kicker">IELTS / General Training · Cambridge {meta.book} / Test {meta.testNumber}</p>
  <div className="writing-review-tabs" role="tablist" aria-label="Review writing tasks">{([1,2] as const).map(n=><button key={n} role="tab" id={`review-tab-${n}`} aria-controls="writing-review-task" aria-selected={task===n} tabIndex={task===n?0:-1} onKeyDown={event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?1:event.key==='End'?2:task===1?2:1;setTask(next);document.getElementById(`review-tab-${next}`)?.focus();}}} onClick={()=>setTask(n)}>Task {n}</button>)}</div>
  <div id="writing-review-task" role="tabpanel" aria-labelledby={`review-tab-${task}`}>
   <h2>Writing Task {task}</h2>
   <div className="writing-review-columns">{content&&<WritingPrompt key={task} task={content.tasks[task-1]} annotations={attempt.annotations||[]} update={updateAnnotations}/>}<section aria-label={`Task ${task} saved response`}><h3>Your writing</h3><p>{task===1?attempt.task1Words:attempt.task2Words} words</p><div className="writing-saved-text">{attempt.texts[task]||'(No response)'}</div></section></div>
   <div className="writing-feedback">
    <section className="writing-band-panel" aria-label="Estimated band">
     <h3>Estimated band · Unofficial AI assessment</h3>
     {estimate&&<div className="writing-band-summary"><div><span className="writing-overall-band">{estimate.overall.toFixed(1)}</span><span>Overall</span></div>{estimate.tasks.map(t=><div key={t.task}><strong>{t.band.toFixed(1)}</strong><span>Task {t.task}</span></div>)}</div>}
     {running&&<div role="status" className="writing-estimate-loading"><span className="writing-spinner" aria-hidden="true"/><div>Estimating your band... {elapsed}s<p>{queued?'Waiting in the scoring queue. Keep this page open.':'This can take several minutes. Keep this page open for your results.'}</p></div></div>}
     {failure&&<p role="alert">{failure}</p>}
     {estimate&&!running&&(!estimate.advice||!selected?.advice)&&<p className="writing-advice-missing">
      Re-estimate to get {selected?.advice?'overall ':estimate.advice?`Task ${task} `:''}improvement advice.
      {selected&&selected.wordCount<10&&' Very short responses may have too little text for examples.'}
     </p>}
     {!running&&<button onClick={()=>void startEstimate()}>{failure?'Try again':estimate?'Re-estimate':'Estimate my band'}</button>}
     {(selected?.advice||estimate?.advice)&&<a className="writing-advice-link" href="#writing-advice">View improvement advice ↓</a>}
     {selected&&<><h4>Task {task} assessment</h4>{selected.underlength&&<p className="writing-underlength">Underlength: {selected.wordCount} words. Task {task} requires at least {task===1?150:250} words.</p>}<dl className="writing-criteria">{criterionKeys.map(key=><div key={key}><dt>{labels[key]}<strong>{selected.criteria[key].toFixed(1)}</strong></dt><dd>{selected.reasons[key]}</dd></div>)}</dl><h4>Top fixes</h4><ol>{selected.topFixes.map((fix,i)=><li key={i}>{fix}</li>)}</ol><p className="small">Estimated {new Date(estimate!.estimatedAt).toLocaleString()}</p></>}
    </section>
    {estimate&&selected&&<WritingAdvice estimate={estimate} selected={selected} labels={labels}/>}
    <section className="writing-example" aria-label="Band 7.0 example">
     {!examples&&!exampleError&&<p role="status">Loading Band 7.0 examples...</p>}
     {exampleError&&<div role="alert"><p>{exampleError}</p><button onClick={()=>setExampleRetry(n=>n+1)}>Retry examples</button></div>}
     {example&&<><h3>Band 7.0 example · {example.wordCount} words · Recommended structure: five paragraphs</h3><div className="writing-example-grid">{example.paragraphs.map((paragraph,i)=><div className="writing-example-row" key={i}><p className="writing-example-paragraph">{paragraph}</p><aside className="writing-structure-note"><span className="writing-note-number">{String(i+1).padStart(2,'0')}</span><div><strong>{example.notes[i].title}</strong><p>{example.notes[i].text}</p></div></aside></div>)}</div><h4>Key phrases</h4><ul className="writing-key-phrases">{example.keyPhrases.map((phrase,i)=><li key={i}>{phrase}</li>)}</ul></>}
    </section>
   </div>
  </div>
 </section>;
}
