import {criterionKeys,type Criterion,type TaskEstimate,type WritingEstimate} from '@/lib/estimate';

type Props={estimate:WritingEstimate; selected:TaskEstimate; labels:Record<Criterion,string>};

export default function WritingAdvice({estimate,selected,labels}:Props) {
 const {task,advice}=selected,overall=estimate.advice;
 if(!advice&&!overall)return null;
 const gap=7-estimate.overall;
 return <section id="writing-advice" className="writing-advice" aria-labelledby="advice-title" tabIndex={-1}>
  <header><h3 id="advice-title">Improvement advice</h3><span>Unofficial AI feedback</span></header>
  {advice&&<>
   <h4>Task {task} · Main weaknesses</h4>
   <dl className="writing-weaknesses">{criterionKeys.map(key=>{
    const {quote,issue}=advice.weaknesses[key];
    return <div key={key} className="writing-weakness">
     <dt>{labels[key]}</dt>
     <dd><q>{quote}</q>{issue!==selected.reasons[key]&&<p>{issue}</p>}</dd>
    </div>;
   })}</dl>
   <h4>Sentence rewrites</h4>
   {advice.rewrites.map(({original,improved,why})=><div className="writing-rewrite" key={original}>
    <div><span>Your sentence</span><q>{original}</q></div>
    <div><span>Improved version</span>{improved}</div>
    <p><strong>Why</strong> {why}</p>
   </div>)}
   <div className="writing-practice">
    <div>
     <h4>Vocabulary upgrades</h4>
     <ul className="writing-vocabulary">{advice.vocabulary.map(({original,improved})=><li key={original}>
      <q>{original}</q> <span aria-hidden="true">→</span><span className="sr-only"> becomes </span> <strong>{improved}</strong>
     </li>)}</ul>
     <h4>{task===1?'Letter':'Essay'} structure</h4>
     <p className="writing-structure">{advice.structure}</p>
    </div>
    <div><h4>What to practise next</h4>
     <ol className="writing-next-steps">{advice.nextSteps.map(step=><li key={step}>{step}</li>)}</ol>
    </div>
   </div>
  </>}
  {overall&&<section className="writing-overall-advice" aria-label="Overall advice for both tasks">
   <h4>Both tasks · {estimate.overall<9?'Top 3 priorities for the next half band':'Top 3 priorities to sustain Band 9.0'}</h4>
   <ol className="writing-priorities">{overall.priorities.map(priority=><li key={priority}>{priority}</li>)}</ol>
   <div className="writing-band-gap">
    <h4>{gap>0?'Estimated gap to Band 7.0':'Maintaining Band 7.0 or above'}{gap>0&&<span> · {gap.toFixed(1)} {gap>1?'bands':'band'}</span>}</h4>
    <p>{overall.band7Gap}</p>
   </div>
  </section>}
 </section>;
}
