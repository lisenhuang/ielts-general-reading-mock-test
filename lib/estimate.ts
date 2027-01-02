export const criterionKeys = ['task', 'coherence', 'lexical', 'grammar'] as const;
export type Criterion = typeof criterionKeys[number];
export type TaskEstimate = {task:1|2; band:number; wordCount:number; underlength:boolean; criteria:Record<Criterion,number>; reasons:Record<Criterion,string>; topFixes:string[]};
export type WritingEstimate = {overall:number; tasks:TaskEstimate[]; estimatedAt:string; model:'gpt-6-astra'};
export const roundBand = (n:number) => Math.round(Math.max(0,Math.min(9,n))*2)/2;
export const overallBand = (a:number,b:number) => roundBand((a+2*b)/3);
const object = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v);
const keys = (v:Record<string,unknown>, names:readonly string[]) => Object.keys(v).length===names.length && names.every(k=>Object.hasOwn(v,k));
const band = (v:unknown):v is number => typeof v==='number' && Number.isFinite(v) && v>=0 && v<=9 && Number.isInteger(v*2);
const text = (v:unknown):v is string => typeof v==='string' && v.trim().length>0 && v.length<=4000;
export function validateEstimate(v:unknown):asserts v is WritingEstimate {
 if(!object(v)||!keys(v,['overall','tasks','estimatedAt','model'])||!band(v.overall)||v.model!=='gpt-6-astra'||typeof v.estimatedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(v.estimatedAt)||!Number.isFinite(Date.parse(v.estimatedAt))||!Array.isArray(v.tasks)||v.tasks.length!==2)throw new Error('Invalid band estimate');
 v.tasks.forEach((t,i)=>{
  if(!object(t)||!keys(t,['task','band','wordCount','underlength','criteria','reasons','topFixes'])||t.task!==i+1||!band(t.band)||!Number.isInteger(t.wordCount)||Number(t.wordCount)<0||Number(t.wordCount)>30000||t.underlength!==(Number(t.wordCount)<(i===0?150:250))||!object(t.criteria)||!keys(t.criteria,criterionKeys)||!criterionKeys.every(k=>band((t.criteria as Record<string,unknown>)[k]))||!object(t.reasons)||!keys(t.reasons,criterionKeys)||!criterionKeys.every(k=>text((t.reasons as Record<string,unknown>)[k]))||!Array.isArray(t.topFixes)||t.topFixes.length!==3||!t.topFixes.every(text))throw new Error('Invalid task estimate');
  if(t.band!==roundBand(criterionKeys.reduce((sum,k)=>sum+Number((t.criteria as Record<string,unknown>)[k]),0)/4))throw new Error('Invalid task band');
 });
}
export function validEstimate(v:unknown):v is WritingEstimate {try{validateEstimate(v);return v.overall===overallBand(v.tasks[0].band,v.tasks[1].band);}catch{return false;}}
export function normalizedEstimate(v:unknown):WritingEstimate {validateEstimate(v);return {...v,overall:overallBand(v.tasks[0].band,v.tasks[1].band)};}
export function validEstimateTexts(v:unknown):v is {'1':string;'2':string} {return object(v)&&keys(v,['1','2'])&&[v[1],v[2]].every(t=>typeof t==='string'&&t.length<=30000);}
