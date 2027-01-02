import {wordCount,type WritingAttempt} from '../lib/writing';
import {criterionKeys,overallBand,type WritingEstimate} from '../lib/estimate';
import type {WritingExamples} from '../lib/examples';

export function syntheticExamples(id='c19-writing-1'):WritingExamples {
 return {id,tasks:([1,2] as const).map(task=>{
  const paragraphs=['Dear practice reader,\nThis is a synthetic example for interface testing.', 'First, a clear main point helps the reader follow the message.', 'Next, a specific detail supports the main point and explains its purpose.', 'Another short paragraph provides an invented example and a useful explanation.', 'Finally, the response closes with a clear summary.\nBest wishes,\nPractice candidate'];
  return {task,band:7,wordCount:wordCount(paragraphs.join('\n')),paragraphs,notes:paragraphs.map((_,i)=>({n:i+1,title:['Opening','Main point','Supporting detail','Development','Closing'][i],text:'Explain one idea clearly and connect it to the purpose of this synthetic response.'})),keyPhrases:['First of all','For example','In addition','As a result','In my view','To conclude']};
 })};
}
export function syntheticEstimate(texts:{1:string;2:string}={1:'Synthetic letter.',2:'Synthetic essay.'}):WritingEstimate {
 return {overall:overallBand(6,6.5),tasks:([1,2] as const).map(task=>({task,band:task===1?6:6.5,wordCount:wordCount(texts[task]),underlength:wordCount(texts[task])<(task===1?150:250),criteria:{task:6,coherence:6.5,lexical:6,grammar:task===1?6:6.5},reasons:Object.fromEntries(criterionKeys.map(k=>[k,`The synthetic response demonstrates ${k} with room for clearer development.`])) as WritingEstimate['tasks'][number]['reasons'],topFixes:['Develop the main point with a specific example.','Link the supporting details more clearly.','Check verb agreement and punctuation.']})),estimatedAt:'2027-01-02T10:00:00.000Z',model:'gpt-6-astra'};
}
export function syntheticAttempt():WritingAttempt {
 const texts={1:'Dear practice reader,\nI am writing this invented letter to test the saved review. The writing here is synthetic and contains no private task material.\nBest wishes,\nPractice candidate',2:'This synthetic essay discusses an invented topic. It is used only to check that both task tabs display the saved writing correctly.'};
 return {id:'synthetic-band-review',date:'2027-01-02T09:00:00Z',durationSeconds:2400,texts,task1Words:wordCount(texts[1]),task2Words:wordCount(texts[2]),annotations:[],estimate:syntheticEstimate(texts)};
}
