import {isWritingId,wordCount} from './writing';
export type ExampleTask = {task:1|2;band:7;wordCount:number;paragraphs:string[];notes:{n:number;title:string;text:string}[];keyPhrases:string[]};
export type WritingExamples = {id:string;tasks:ExampleTask[]};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=30000;
export function validateExamples(v:unknown):asserts v is WritingExamples {
 if(!obj(v)||typeof v.id!=='string'||!isWritingId(v.id)||!Array.isArray(v.tasks)||v.tasks.length!==2)throw new Error('Invalid examples');
 v.tasks.forEach((t,i)=>{
  if(!obj(t)||t.task!==i+1||t.band!==7||!Array.isArray(t.paragraphs)||t.paragraphs.length!==5||!t.paragraphs.every(text)||t.wordCount!==wordCount(t.paragraphs.join('\n'))||!Array.isArray(t.notes)||t.notes.length!==5||!t.notes.every((n,j)=>obj(n)&&n.n===j+1&&text(n.title)&&text(n.text))||!Array.isArray(t.keyPhrases)||t.keyPhrases.length!==6||!t.keyPhrases.every(text))throw new Error('Invalid example task');
 });
}
export function projectExamples(v:WritingExamples):WritingExamples {return {id:v.id,tasks:v.tasks.map(t=>({task:t.task,band:t.band,wordCount:t.wordCount,paragraphs:[...t.paragraphs],notes:t.notes.map(n=>({n:n.n,title:n.title,text:n.text})),keyPhrases:[...t.keyPhrases]}))};}
