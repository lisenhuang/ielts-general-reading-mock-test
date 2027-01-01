import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectData, dataKeys, exportFilename, importData, parseDataFile, planImport, validateDataFile } from '../lib/data-transfer';
const rk='ielts-mock:c19-1:history',wk='ielts-mock:writing-history:c18-writing-3';
const note={id:'n',anchor:'p0-8',start:0,end:5,note:'My note'};
const reading={id:'r',date:'2027-01-01T00:00:00Z',score:20,answers:Array(40).fill('my answer'),wrong:[1],mode:'auto',annotations:[note]};
const writing={id:'w',date:reading.date,texts:{1:'My words',2:''},task1Words:2,task2Words:0,durationSeconds:30,annotations:[{...note,anchor:'t1-prompt-0'}]};
const draft={id:'d',startedAt:1000,deadline:3601000,answers:reading.answers,review:[2],current:2,page:1,annotations:[note]};
class Memory {
  values=new Map<string,string>();failAt=0;calls=0;
  getItem(k:string){return this.values.get(k)??null;}
  setItem(k:string,v:string){if(++this.calls===this.failAt)throw new Error('Full');this.values.set(k,v);}
  removeItem(k:string){this.values.delete(k);}
}
function seeded(){const s=new Memory();for(const [k,v] of Object.entries({[rk]:[reading],[wk]:[writing],'ielts-mock:c19-1:draft':draft,'ielts-mock:c19-1:draft-backup':draft,'ielts-mock:c19-1:result':reading,'ielts-mock:c19-1:settings':{size:'large',contrast:'dark'},'ielts-mock:settings:display':{size:'regular',scheme:'yellow'},'ielts:pane-ratio':45}))s.setItem(k,JSON.stringify(v));return s;}
test('export collects only explicit human keys, preserves notes and excludes cached content and secrets',()=>{
 const s=seeded();for(const k of ['ielts-mock:content:c19-1','ielts-mock:c19-1:content','session','password','ielts-mock:c99-1:history'])s.setItem(k,'dummy passage question explanation');
 const file=collectData(s);assert.equal(file.version,1);assert.equal(Object.keys(file.data).length,8);assert.deepEqual(file.data[rk],[reading]);assert.deepEqual(file.data[wk],[writing]);assert.ok(!JSON.stringify(file).includes('dummy passage'));assert.equal(dataKeys.length,74);assert.equal(exportFilename(new Date(2027,0,2)),'ielts-mock-data-2027-01-02.json');
});
test('validation rejects malformed JSON, version, keys and nested content without writes',()=>{
 const s=seeded(),file=collectData(s),before=[...s.values];assert.throws(()=>parseDataFile('{'),/Invalid JSON/);
 for(const bad of [{...file,version:2},{...file,data:{unknown:[]}},{...file,data:{[rk]:[{...reading,explanation:'content'}]}},{...file,data:{[rk]:[{...reading,annotations:[{...note,text:'passage'}]}]}},{...file,data:{[wk]:[{...writing,task1Words:99}]}},{...file,data:{'ielts-mock:c19-1:draft':{...draft,review:[41]}}},{...file,data:{[rk]:[reading,reading]}}])assert.throws(()=>validateDataFile(bad));
 assert.deepEqual([...s.values],before);
 s.setItem(rk,JSON.stringify([{...reading,passage:'content'}]));assert.throws(()=>collectData(s),/invalid/);
});
test('merge dedupes by id, keeps conflicts and only fills missing drafts/settings/results',()=>{
 const s=seeded(),file=collectData(s);file.data[rk]=[{...reading,score:40},{...reading,id:'new'}];
 const counts=importData(s,file,'merge');assert.deepEqual(counts['Reading attempts'],{added:1,skipped:1});assert.equal(JSON.parse(s.getItem(rk)!)[0].score,20);assert.equal(counts.Settings.skipped,3);
 assert.equal(planImport(s,file,'merge').counts['Reading attempts'].added,0);
 const empty=new Memory();importData(empty,file,'merge');assert.deepEqual(collectData(empty).data,file.data);
});
test('replace removes only whitelisted data, including keys absent from file',()=>{
 const s=seeded();s.setItem('unrelated','keep');const file={version:1 as const,exportedAt:reading.date,data:{[wk]:[writing]}};
 importData(s,file,'replace');assert.equal(s.getItem(rk),null);assert.equal(s.getItem('unrelated'),'keep');assert.deepEqual(collectData(s).data,file.data);
});
test('failed merge and replace restore exact raw state, including removed keys',()=>{
 for(const mode of ['merge','replace'] as const){const s=seeded();s.setItem('unrelated','keep');const before=[...s.values].sort();const file=collectData(s);file.data[rk]=[{...reading,id:'new'}];file.data['ielts-mock:c19-2:history']=[reading];s.failAt=s.calls+2;assert.throws(()=>importData(s,file,mode),/previous data was restored/);assert.deepEqual([...s.values].sort(),before);}
});
test('every allowed test and kind round-trips with validators and annotations',()=>{
 const s=new Memory();
 for(const spec of dataKeys){
  const value=spec.kind==='ratio'?50:spec.kind==='display'?{size:'regular',scheme:'light'}:spec.kind==='settings'?{size:'extra',contrast:'yellow'}:spec.kind==='history'?[spec.writing?writing:reading]:spec.kind==='result'?reading:spec.writing?{id:'wd',startedAt:1000,deadline:3601000,currentTask:1,texts:writing.texts,annotations:writing.annotations}:draft;
  s.setItem(spec.key,JSON.stringify(value));
 }
 const file=collectData(s),target=new Memory();importData(target,parseDataFile(JSON.stringify(file)),'merge');assert.deepEqual(collectData(target).data,file.data);
});
test('invalid local history blocks merge without changing any key',()=>{
 const file=collectData(seeded()),s=new Memory();s.setItem(rk,'broken');const before=[...s.values];assert.throws(()=>importData(s,file,'merge'),/Existing history is unreadable/);assert.deepEqual([...s.values],before);
});
