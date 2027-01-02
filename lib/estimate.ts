export const criterionKeys = ['task', 'coherence', 'lexical', 'grammar'] as const;
export type Criterion = typeof criterionKeys[number];
type Upgrade = {original:string; improved:string};
export type TaskAdvice = {
 weaknesses:Record<Criterion,{issue:string; quote:string}>;
 rewrites:(Upgrade & {why:string})[];
 vocabulary:Upgrade[];
 structure:string;
 nextSteps:string[];
};
export type OverallAdvice = {priorities:string[]; band7Gap:string};
export type TaskEstimate = {task:1|2; band:number; wordCount:number; underlength:boolean; criteria:Record<Criterion,number>; reasons:Record<Criterion,string>; topFixes:string[]; advice?:TaskAdvice};
export const writingEstimateModel = 'gpt-6.3-astra';
// Leave headroom for the scorer's 15-minute subprocess and the final status poll.
export const estimateTimeoutMs = 20 * 60 * 1000;
const estimateModels = [writingEstimateModel,'gpt-6-astra'] as const;
export type WritingEstimate = {overall:number; tasks:TaskEstimate[]; estimatedAt:string; model:typeof estimateModels[number]; advice?:OverallAdvice};
type Texts = {1:string; 2:string};
export const roundBand = (n:number) => Math.round(Math.max(0,Math.min(9,n))*2)/2;
export const overallBand = (a:number,b:number) => roundBand((a+2*b)/3);
const object = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v);
const keys = (v:Record<string,unknown>, names:readonly string[]) => Object.keys(v).length===names.length && names.every(k=>Object.hasOwn(v,k));
const band = (v:unknown):v is number => typeof v==='number' && Number.isFinite(v) && v>=0 && v<=9 && Number.isInteger(v*2);
const bounded = (v:unknown,max:number):v is string => typeof v==='string' && v.length<=max && !!v.trim();
const fragment = (v:unknown,max:number,source?:string) => bounded(v,max) && (source===undefined || source.includes(v));
const steps = (v:unknown,min:number) => Array.isArray(v) && v.length>=min && v.length<=3 && v.every(s=>bounded(s,260)) && new Set(v).size===v.length;
function upgrades(v:unknown,sentence:boolean,source?:string) {
 return Array.isArray(v) && v.length>=2 && v.length<=(sentence?3:4) && v.every(item=>
  object(item) && keys(item,sentence?['original','improved','why']:['original','improved']) &&
  fragment(item.original,sentence?300:80,source) && bounded(item.improved,sentence?400:100) &&
  item.original!==item.improved && (!sentence || bounded(item.why,240))
 ) && new Set(v.map(item=>item.original)).size===v.length;
}
function validTaskAdvice(v:unknown,source?:string):v is TaskAdvice {
 if(!object(v) || !keys(v,['weaknesses','rewrites','vocabulary','structure','nextSteps']))return false;
 const w=v.weaknesses;
 return object(w) && keys(w,criterionKeys) && criterionKeys.every(key=>{
  const entry=w[key];
  return object(entry) && keys(entry,['issue','quote']) && bounded(entry.issue,300) && fragment(entry.quote,120,source);
 }) && upgrades(v.rewrites,true,source) && upgrades(v.vocabulary,false,source) && bounded(v.structure,500) && steps(v.nextSteps,2);
}
function validOverallAdvice(v:unknown):v is OverallAdvice {
 return object(v) && keys(v,['priorities','band7Gap']) && steps(v.priorities,3) && bounded(v.band7Gap,500);
}

// Discard only the invalid optional section. Never repair an invalid stored score
// or overwrite the source object when opening history or preparing an import.
export function cleanEstimateAdvice(v:unknown,texts?:Texts):unknown {
 if(!object(v)||!Array.isArray(v.tasks)||v.tasks.length!==2)return v;
 const {advice,tasks,...estimate}=v;
 const cleaned=tasks.map((task,i)=>{
  if(!object(task)||!Object.hasOwn(task,'advice'))return task;
  const {advice,...assessment}=task;
  return validTaskAdvice(advice,texts?.[i===0?1:2])?task:assessment;
 });
 return {...estimate,tasks:cleaned,...(validOverallAdvice(advice)?{advice}:{})};
}

const estimateKeys = (v:Record<string,unknown>,fields:string[]) =>
 keys(v,Object.hasOwn(v,'advice')?[...fields,'advice']:fields);

export function validateEstimate(v:unknown):asserts v is WritingEstimate {
 if(!object(v) || !estimateKeys(v,['overall','tasks','estimatedAt','model']) ||
    !band(v.overall) || !estimateModels.some(model=>model===v.model) || typeof v.estimatedAt!=='string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(v.estimatedAt) || !Number.isFinite(Date.parse(v.estimatedAt)) ||
    !Array.isArray(v.tasks) || v.tasks.length!==2)throw new Error('Invalid band estimate');
 if(v.advice!==undefined&&!validOverallAdvice(v.advice))throw new Error('Invalid overall advice');
 v.tasks.forEach((t,i)=>{
  if(!object(t) || !estimateKeys(t,['task','band','wordCount','underlength','criteria','reasons','topFixes']) ||
     t.task!==i+1 || !band(t.band) || !Number.isInteger(t.wordCount) || Number(t.wordCount)<0 || Number(t.wordCount)>30000 ||
     t.underlength!==(Number(t.wordCount)<(i===0?150:250)))throw new Error('Invalid task estimate');
  const {criteria,reasons,topFixes}=t;
  if(!object(criteria) || !keys(criteria,criterionKeys) || !criterionKeys.every(k=>band(criteria[k])) ||
     !object(reasons) || !keys(reasons,criterionKeys) || !criterionKeys.every(k=>bounded(reasons[k],4000)) ||
     !Array.isArray(topFixes) || topFixes.length!==3 || !topFixes.every(fix=>bounded(fix,4000)))throw new Error('Invalid task feedback');
  if(t.band!==roundBand(criterionKeys.reduce((sum,k)=>sum+Number(criteria[k]),0)/4))throw new Error('Invalid task band');
  if(t.advice!==undefined&&!validTaskAdvice(t.advice))throw new Error('Invalid task advice');
 });
}
export function validEstimate(v:unknown):v is WritingEstimate {try{validateEstimate(v);return v.overall===overallBand(v.tasks[0].band,v.tasks[1].band);}catch{return false;}}
export function normalizedEstimate(v:unknown,texts?:Texts):WritingEstimate {
 const result=cleanEstimateAdvice(v,texts);
 validateEstimate(result);
 return {...result,overall:overallBand(result.tasks[0].band,result.tasks[1].band)};
}
export function validEstimateTexts(v:unknown):v is Texts {return object(v)&&keys(v,['1','2'])&&[v[1],v[2]].every(t=>typeof t==='string'&&t.length<=30000);}
