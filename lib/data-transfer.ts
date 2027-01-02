import { privateTestIds, privateKey } from './private-tests';
import { writingIds, writingKey, cleanWritingHistory, validWritingDraft, validWritingHistory } from './writing';
import { validDraft } from './c19';
import { validReadingAttempt, localDate } from './records';
import { validAnnotations } from './structured';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Kind = 'history' | 'draft' | 'draft-backup' | 'progress' | 'progress-backup' | 'result' | 'settings' | 'display' | 'ratio';
type Spec = { key: string; kind: Kind; writing?: boolean };
export const dataKeys: readonly Spec[] = [
  ...privateTestIds.flatMap(id => (['history','draft','draft-backup','result','settings'] as const).map(kind => ({key:privateKey(id,kind),kind}))),
  ...writingIds.flatMap(id => (['history','progress','progress-backup','settings'] as const).map(kind => ({key:writingKey(id,kind),kind,writing:true}))),
  {key:'ielts-mock:settings:display',kind:'display'}, {key:'ielts:pane-ratio',kind:'ratio'},
];
const specs = new Map(dataKeys.map(s => [s.key,s]));
export type DataFile = { version: 1; exportedAt: string; data: Record<string,unknown> };
const object = (v:unknown): v is Record<string,unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const fields = (v:unknown, names:string[]) => object(v) && Object.keys(v).every(k => names.includes(k));
function annotations(v:Record<string,unknown>, writing:boolean) {
  return v.annotations === undefined || (validAnnotations(v.annotations,writing) && v.annotations.every(a => fields(a,['id','anchor','start','end','note'])));
}
function attempt(v:unknown, writing:boolean):boolean {
  return object(v) && fields(v,writing ? ['id','date','durationSeconds','texts','task1Words','task2Words','annotations','estimate'] : ['id','date','durationSeconds','score','answers','wrong','mode','revealed','annotations']) &&
    annotations(v,writing) && (writing ? validWritingHistory([v]) && fields(v.texts,['1','2']) : validReadingAttempt(v) && (v.revealed === undefined || typeof v.revealed === 'boolean'));
}
function cleanValue(spec:Spec,value:unknown) {
  return spec.writing && spec.kind==='history' ? cleanWritingHistory(value) : value;
}
function validValue(s:Spec,v:unknown):boolean {
  if(s.kind==='ratio')return typeof v==='number' && Number.isFinite(v) && v>=30 && v<=70;
  if(s.kind==='settings'||s.kind==='display') {
    const color=s.kind==='display'?'scheme':'contrast';
    return fields(v,['size',color]) && object(v) && ['regular','large','extra'].includes(v.size as string) && ['light','dark','yellow'].includes(v[color] as string);
  }
  if(s.kind==='history')return Array.isArray(v) && v.every(a=>attempt(a,!!s.writing)) && new Set(v.map(a=>a.id)).size===v.length;
  if(s.kind==='result')return attempt(v,false);
  return object(v) && annotations(v,!!s.writing) && (s.writing ? fields(v,['id','startedAt','deadline','currentTask','texts','annotations']) && fields(v.texts,['1','2']) && validWritingDraft(v) : fields(v,['id','startedAt','deadline','answers','review','current','page','annotations']) && validDraft(v));
}
export function validateDataFile(v:unknown):DataFile {
  if(!fields(v,['version','exportedAt','data']) || !object(v) || v.version!==1 || typeof v.exportedAt!=='string' || !Number.isFinite(Date.parse(v.exportedAt)) || !object(v.data))throw new Error('Invalid data file or unsupported version. No data was changed.');
  const data:Record<string,unknown>={};
  for(const [key,value] of Object.entries(v.data)) {
    const spec=specs.get(key);
    const cleaned=spec && cleanValue(spec,value);
    if(!spec || !validValue(spec,cleaned))throw new Error('The file contains an unknown key or invalid saved data. No data was changed.');
    data[key]=cleaned;
  }
  return {version:1,exportedAt:v.exportedAt,data};
}
export function parseDataFile(text:string) {
  let value:unknown;
  try {value=JSON.parse(text);} catch {throw new Error('Invalid JSON file. No data was changed.');}
  return validateDataFile(value);
}
export function collectData(storage:Store, now=new Date()):DataFile {
  const data:Record<string,unknown>={};
  for(const {key} of dataKeys) {
    const raw=storage.getItem(key);
    if(raw!==null)try {data[key]=JSON.parse(raw);} catch {throw new Error('Saved data could not be exported because an entry is unreadable. Your data was kept.');}
  }
  try {return validateDataFile({version:1,exportedAt:now.toISOString(),data});} catch {throw new Error('Saved data could not be exported because an entry is invalid. Your data was kept.');}
}
export const exportFilename = (now=new Date()) => `ielts-mock-data-${localDate(now.toISOString())}.json`;
export type Counts = Record<'Reading attempts'|'Writing attempts'|'Drafts and backups'|'Settings'|'Result copies',{added:number;skipped:number}>;
export function planImport(storage:Store,file:DataFile,mode:'merge'|'replace') {
  file=validateDataFile(file);
  const counts:Counts={'Reading attempts':{added:0,skipped:0},'Writing attempts':{added:0,skipped:0},'Drafts and backups':{added:0,skipped:0},Settings:{added:0,skipped:0},'Result copies':{added:0,skipped:0}};
  const writes=new Map<string,string|null>();
  if(mode==='replace')for(const {key} of dataKeys)if(storage.getItem(key)!==null)writes.set(key,null);
  for(const [key,value] of Object.entries(file.data)) {
    const s=specs.get(key)!,raw=storage.getItem(key);
    const count=counts[s.kind==='history' ? s.writing?'Writing attempts':'Reading attempts' : ['settings','display','ratio'].includes(s.kind)?'Settings':s.kind==='result'?'Result copies':'Drafts and backups'];
    if(s.kind==='history') {
      let existing: {id:string}[]=[];
      if(mode==='merge' && raw!==null) {
        try {const parsed=cleanValue(s,JSON.parse(raw));if(!validValue(s,parsed))throw new Error();existing=parsed as {id:string}[];} catch {throw new Error('Existing history is unreadable. No data was changed.');}
      }
      const ids=new Set(existing.map(a=>a.id));
      const incoming=value as {id:string}[],added=incoming.filter(a=>!ids.has(a.id));
      count.added+=added.length;count.skipped+=incoming.length-added.length;
      if(mode==='replace'||raw===null||added.length)writes.set(key,JSON.stringify([...existing,...added]));
    } else if(mode==='merge' && raw!==null)count.skipped++;
    else {count.added++;writes.set(key,JSON.stringify(value));}
  }
  return {writes,counts};
}
export function importData(storage:Store,file:DataFile,mode:'merge'|'replace') {
  const plan=planImport(storage,file,mode);
  const snapshots=[...plan.writes.keys()].map(key=>[key,storage.getItem(key)] as const);
  try {
    // Free replaced space first; retain exact raw snapshots for rollback.
    if(mode==='replace')for(const [key] of snapshots)storage.removeItem(key);
    for(const [key,value] of plan.writes)if(value===null)storage.removeItem(key);else storage.setItem(key,value);
  } catch {
    let failed=false;
    for(const [key] of snapshots)try {storage.removeItem(key);} catch {failed=true;}
    for(const [key,value] of snapshots)if(value!==null)try {storage.setItem(key,value);} catch {failed=true;}
    throw new Error(failed?'Import failed and browser storage prevented full recovery. Keep this page open and retain your export file.':'Import failed because browser storage is unavailable or full. Your previous data was restored.');
  }
  return plan.counts;
}
