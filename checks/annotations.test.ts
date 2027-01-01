import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyAnnotations, recoverAnnotations, validAnnotations } from '../lib/structured';
import { writingAttempt, validWritingHistory, type WritingDraft } from '../lib/writing';
import { validReadingAttempt } from '../lib/records';
import { restoreAttemptAnnotations, deleteAttemptData, saveAttemptAnnotations } from '../lib/annotation-storage';
const marks = [{id:'note',anchor:'t1-prompt-0',start:0,end:5,note:'Dummy note'}];
const reading: import('../lib/c19').C19Attempt = {id:'saved',date:'2027-01-01T00:00:00Z',answers:Array(40).fill(''),wrong:[],score:40,mode:'auto' as const};
function storage(seed: Record<string, unknown>) {
  const data = new Map(Object.entries(seed).map(([k,v])=>[k,JSON.stringify(v)]));
  return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
}
test('submission copies annotations and nested draft data independently',()=>{
  const d: WritingDraft={id:'saved',startedAt:1000,deadline:3601000,currentTask:1,texts:{1:'Dummy',2:''},annotations:copyAnnotations(marks)};
  const a=writingAttempt(d,2000), copied=copyAnnotations(d.annotations);
  d.annotations[0].note='Changed';d.annotations.length=0;d.texts[1]='Changed';
  assert.deepEqual(a.annotations,marks);assert.deepEqual(copied,marks);assert.equal(a.texts[1],'Dummy');
  assert.ok(validWritingHistory([a]));assert.ok(validWritingHistory([{...a,annotations:undefined}]));
  assert.ok(validReadingAttempt(reading));assert.ok(validReadingAttempt({...reading,annotations:marks}));
  for(const annotations of [null,{},[null],[{...marks[0],start:-1}],[{...marks[0],end:0}],[{...marks[0],end:Infinity}],[{...marks[0],note:'x'.repeat(5001)}],Array(2001).fill(marks[0])]) {
    assert.equal(validAnnotations(annotations),false);assert.equal(validReadingAttempt({...reading,annotations}),false);assert.equal(validWritingHistory([{...a,annotations}]),false);
  }
  assert.ok(validAnnotations(Array(2000).fill({...marks[0],note:'x'.repeat(5000)})));
  assert.equal(validAnnotations([{...marks[0],anchor:'p0-1'}],true),false);
});
test('recovery is exact-id, immutable, idempotent and preserves explicit empty annotations',()=>{
  const sources=[{id:'other',annotations:marks},{id:'saved',annotations:marks},{id:'saved',annotations:marks}];
  const recovered=recoverAnnotations(reading,sources);
  assert.deepEqual(recovered.annotations,marks);assert.equal('annotations' in reading,false);
  assert.notEqual(recovered.annotations![0],marks[0]);assert.equal(recoverAnnotations(recovered,sources),recovered);
  const cleared={...reading,annotations:[]};assert.equal(recoverAnnotations(cleared,sources),cleared);
  assert.equal(recoverAnnotations(reading,[sources[0],{id:'saved',annotations:[null]}]),reading);
});
test('load recovers each surviving source and persists history and matching result',()=>{
  for(const writing of [false,true])for(const source of writing?['progress','progress-backup']:['draft','draft-backup','result']) {
    const s=storage({history:[reading],result:reading,[source]:{...reading,annotations:marks}});
    restoreAttemptAnnotations(s,k=>k,writing);
    assert.deepEqual(JSON.parse(s.getItem('history')!)[0].annotations,marks);
    if(!writing)assert.deepEqual(JSON.parse(s.getItem('result')!).annotations,marks);
    const before=s.getItem('history');restoreAttemptAnnotations(s,k=>k,writing);assert.equal(s.getItem('history'),before);
  }
});
test('deletion removes annotations and matching recovery keys, retaining unrelated data',()=>{
  for(const writing of [false,true]) {
    const s=storage({history:[{...reading,annotations:marks},{...reading,id:'other'}],result:{...reading,annotations:marks},draft:{...reading,annotations:marks},'draft-backup':{id:'other',annotations:marks},progress:{...reading,annotations:marks},'progress-backup':{id:'other',annotations:marks}});
    deleteAttemptData(s,k=>k,['saved'],writing);
    assert.deepEqual(JSON.parse(s.getItem('history')!).map((a:{id:string})=>a.id),['other']);
    assert.equal(s.getItem(writing?'progress':'draft'),null);
    assert.ok(s.getItem(writing?'progress-backup':'draft-backup'));
    if(!writing)assert.equal(s.getItem('result'),null);
  }
});

test('empty storage starts with empty history, and failed deletion rolls back recovery copies',()=>{
  const empty=storage({});assert.deepEqual(restoreAttemptAnnotations(empty,k=>k,true),[]);
  const s=storage({history:[reading],draft:{...reading,annotations:marks},result:reading});
  const before=['history','draft','result'].map(k=>s.getItem(k));
  const remove=s.removeItem;
  s.removeItem=k=>{if(k==='result')throw new Error('Dummy storage failure');remove(k);};
  assert.throws(()=>deleteAttemptData(s,k=>k,['saved']));
  assert.deepEqual(['history','draft','result'].map(k=>s.getItem(k)),before);
});

test('review saves annotations only, updates matching copies and preserves unrelated attempts',()=>{
  for(const writing of [false,true]) {
    const s=storage({history:[reading,{...reading,id:'other'}],result:reading,draft:reading,'draft-backup':{id:'other'},progress:reading});
    const next=saveAttemptAnnotations(s,k=>k,reading.id,marks,writing);
    assert.deepEqual(next,[{...reading,annotations:marks},{...reading,id:'other'}]);
    assert.deepEqual(JSON.parse(s.getItem(writing?'progress':'result')!),{...reading,annotations:marks});
    assert.deepEqual(JSON.parse(s.getItem('draft-backup')!),{id:'other'});
    saveAttemptAnnotations(s,k=>k,reading.id,[],writing);
    restoreAttemptAnnotations(s,k=>k,writing);
    assert.deepEqual(JSON.parse(s.getItem('history')!)[0].annotations,[]);
    assert.throws(()=>saveAttemptAnnotations(s,k=>k,'missing',marks,writing));
  }
});
test('review save failure is thrown and earlier writes roll back',()=>{
  const s=storage({history:[reading],result:reading});const before=s.getItem('history');
  const set=s.setItem;let fail=true;
  s.setItem=(k,v)=>{if(k==='result'&&fail){fail=false;throw new Error('Dummy quota failure');}set(k,v);};
  assert.throws(()=>saveAttemptAnnotations(s,k=>k,reading.id,marks));
  assert.equal(s.getItem('history'),before);assert.deepEqual(JSON.parse(s.getItem('result')!),reading);
});

test('overlap segments retain note identity, preferring an exact note over other highlights', async()=>{
  const { locatedSegments } = await import('../lib/evidence');
  const plain={id:'plain',start:0,end:12};
  const wide={id:'wide',start:0,end:12,note:'Wide dummy note'};
  const exact={id:'exact',start:3,end:6,note:'Exact dummy note'};
  const segments=locatedSegments('Dummy phrase',[plain,wide,exact],{start:3,end:6});
  assert.equal(segments[1].annotation?.id,'exact');
  assert.equal(segments[1].located,true);
  assert.equal(segments[0].annotation?.id,'wide');
  const deleted=locatedSegments('Dummy phrase',[{...exact,note:undefined}]);
  assert.equal(deleted[1].annotation?.id,'exact');
  assert.equal(deleted[1].annotation?.note,undefined);
});
