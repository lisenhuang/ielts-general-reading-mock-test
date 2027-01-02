import {cleanEstimateAdvice,validEstimate,type WritingEstimate} from './estimate';
import { copyAnnotations, validAnnotations, type Annotation } from './structured';
export const writingTests = Object.fromEntries([19, 18].flatMap(book => [1, 2, 3, 4].map(testNumber => {
  const id = `c${book}-writing-${testNumber}`;
  return [id, { id, book, testNumber, directory: `c${book}-test${testNumber}`, title: `Cambridge IELTS ${book} — General Training Writing — Test ${testNumber} (C${book} Writing ${testNumber})`, available: true }];
}))) as Record<string, {id:string; book:number; testNumber:number; directory:string; title:string; available:boolean}>;
export const writingIds = Object.keys(writingTests);
export const isWritingId = (id:string) => Object.prototype.hasOwnProperty.call(writingTests, id);
export const writingKey = (id:string, kind:string) => `ielts-mock:writing-${kind}:${id}`;
export type WritingTask = {task:1|2; minutes:number; minWords:number; instructions:string[]; prompt:string[]; bullets:string[]; question:string[]; closing:string[]};
export type WritingContent = {id:string; title:string; tasks:WritingTask[]};
export type WritingDraft = {id:string; startedAt:number; deadline:number; currentTask:1|2; texts:{1:string;2:string}; annotations:Annotation[]};
export type WritingAttempt = {estimate?:WritingEstimate;annotations?:Annotation[]; id:string; date:string; durationSeconds:number; task1Words:number; task2Words:number; texts:{1:string;2:string}};
export function wordCount(text:string) { return text.split(/\s+/u).filter(word => /[\p{L}\p{N}]/u.test(word)).length; }
const obj = (v:unknown):v is Record<string,unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v:unknown):v is string => typeof v === 'string' && v.length <= 200000;
const lines = (v:unknown):v is string[] => Array.isArray(v) && v.length <= 40 && v.every(x=>str(x) && x.trim().length > 0);
export function validateWriting(value:unknown):asserts value is WritingContent {
  if (!obj(value) || !str(value.id) || !isWritingId(value.id) || !str(value.title) || !value.title.trim() || !Array.isArray(value.tasks) || value.tasks.length !== 2) throw new Error('Invalid writing content');
  value.tasks.forEach((t,i)=>{
    if (!obj(t) || t.task !== i+1 || t.minutes !== (i===0?20:40) || t.minWords !== (i===0?150:250) || !lines(t.instructions) || !t.instructions.length || !lines(t.prompt) || !t.prompt.length || !lines(t.bullets) || (i===0 && t.bullets.length !== 3) || (i===1 && t.bullets.length !== 0) || !lines(t.question) || !lines(t.closing) || !t.closing.length || (i===1 && !t.question.length)) throw new Error('Invalid writing task');
  });
}
const texts = (v:unknown):v is WritingDraft['texts'] => obj(v) && str(v[1]) && str(v[2]);
export function validWritingDraft(v:unknown):v is WritingDraft {
  return obj(v) && str(v.id) && !!v.id && typeof v.startedAt === 'number' && Number.isFinite(v.startedAt) && v.startedAt > 0 && typeof v.deadline === 'number' && Number.isFinite(v.deadline) && v.deadline > v.startedAt && v.deadline-v.startedAt <= 3600000 && (v.currentTask===1 || v.currentTask===2) && texts(v.texts) && validAnnotations(v.annotations, true);
}
// Keep unreadable entries intact for the caller's usual validation/recovery policy.
export function cleanWritingHistory(v:unknown):unknown {
  if(!Array.isArray(v))return v;
  return v.map(a=>obj(a) && a.estimate!==undefined && texts(a.texts)
    ? {...a,estimate:cleanEstimateAdvice(a.estimate,a.texts)} : a);
}
export function validWritingHistory(v:unknown):v is WritingAttempt[] {
  return Array.isArray(v) && v.every(a=>obj(a) && (a.estimate===undefined || (validEstimate(a.estimate) && a.estimate.tasks[0].wordCount===a.task1Words && a.estimate.tasks[1].wordCount===a.task2Words)) && str(a.id) && !!a.id && str(a.date) && Number.isFinite(Date.parse(a.date)) && Number.isInteger(a.durationSeconds) && Number(a.durationSeconds)>=0 && Number(a.durationSeconds)<=3600 && (a.annotations === undefined || validAnnotations(a.annotations, true)) && texts(a.texts) && a.task1Words===wordCount(a.texts[1]) && a.task2Words===wordCount(a.texts[2])) && new Set(v.map(a=>a.id)).size===v.length;
}
// Display can skip an unreadable entry, but never drop one while merging new work.
export function readWritingHistory(value:unknown,mode:'display'|'merge'):WritingAttempt[] {
  const history=cleanWritingHistory(value);
  if(mode==='display' && Array.isArray(history))return history.filter((a):a is WritingAttempt=>validWritingHistory([a]));
  if(!validWritingHistory(history))throw new Error('History could not be read');
  return history;
}
export function writingAttempt(d:WritingDraft, now=Date.now()):WritingAttempt {
  return {annotations:copyAnnotations(d.annotations),id:d.id,date:new Date(Math.min(now,d.deadline)).toISOString(),durationSeconds:Math.max(0,Math.min(3600,Math.floor((Math.min(now,d.deadline)-d.startedAt)/1000))),task1Words:wordCount(d.texts[1]),task2Words:wordCount(d.texts[2]),texts:{...d.texts}};
}
