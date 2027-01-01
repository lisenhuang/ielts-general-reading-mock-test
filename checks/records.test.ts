import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRecords, recordSources, filterRecords, groupRecords, recordChip, recordCount, formatDuration, formatTime, localDate } from '../lib/records';
import { readingTiming, validDraft, type C19Draft } from '../lib/c19';
import { wordCount } from '../lib/writing';

const reading = (id='reading', date='2027-01-01T05:33:00Z', score=32) => ({id,date,score,answers:Array(40).fill('dummy'),wrong:Array.from({length:40-score},(_,i)=>i+score+1),mode:'auto',durationSeconds:1970});
const texts = {1:'Synthetic letter response.',2:'Synthetic essay response for checks.'};
const writing = {id:'writing',date:'2027-01-01T04:57:00Z',durationSeconds:2100,texts,task1Words:wordCount(texts[1]),task2Words:wordCount(texts[2])};
const histories = {'ielts-mock:c19-1:history':[reading('old','2026-12-31T11:00:00Z',28),reading()], 'ielts-mock:writing-history:c18-writing-3':[writing]};

test('records aggregate, sort and filter both skills without changing histories',()=>{
  const before=JSON.stringify(histories), items=buildRecords(histories);
  assert.deepEqual(items.map(i=>i.attempt.id),['reading','writing','old']);
  assert.equal(filterRecords(items,'All').length,3);
  assert.equal(filterRecords(items,'Reading').length,2);
  assert.equal(filterRecords(items,'Writing').length,1);
  assert.equal(JSON.stringify(histories),before);
});
test('grouping uses local dates, newest groups and newest attempts first',()=>{
  const original=process.env.TZ;
  try {
    process.env.TZ='UTC';
    const items=buildRecords(histories).reverse();
    assert.deepEqual(groupRecords(items).map(g=>g.heading),['2027-01-01 (2 records)','2026-12-31 (1 record)']);
    assert.deepEqual(groupRecords(items)[0].records.map(i=>i.attempt.id),['reading','writing']);
    assert.deepEqual(groupRecords(items,'Reading').map(g=>g.heading),['2027-01-01 (1 record)','2026-12-31 (1 record)']);
    assert.equal(recordCount(0),'0 records');
    assert.equal(formatTime('2027-01-01T05:33:00Z'),'05:33');
    process.env.TZ='America/Los_Angeles';
    assert.equal(localDate('2027-01-01T05:33:00Z'),'2026-12-31');
    assert.equal(groupRecords(buildRecords(histories))[0].heading,'2026-12-31 (3 records)');
    assert.equal(formatTime('2027-01-01T05:33:00Z'),'21:33');
  } finally { if(original===undefined)delete process.env.TZ;else process.env.TZ=original; }
});
test('chips use one decimal bands or validated word counts; durations include hours',()=>{
  const items=buildRecords(histories);
  assert.equal(recordChip(items[0]),'Reading Band 6.5 · 32/40');
  assert.equal(recordChip(items[1]),'Writing · Task 1: 3 + Task 2: 5 words');
  assert.equal(recordChip(items[2]),'Reading Band 5.5 · 28/40');
  assert.equal(recordChip(buildRecords({'ielts-mock:c19-1:history':[reading('six',undefined,30)]})[0]),'Reading Band 6.0 · 30/40');
  assert.equal(formatDuration(1970),'00:32:50');
  assert.equal(formatDuration(3600),'01:00:00');
  assert.equal(formatDuration(0),'00:00:00');
  assert.equal(formatDuration(),'—');
});
test('malformed entries are skipped individually and unknown keys ignored',()=>{
  const bad=[null,{},'bad',...([{id:4},{date:'bad'},{score:41},{score:0.5},{answers:[]},{durationSeconds:-1}].map(p=>({...reading(),...p})))];
  const source={'ielts-mock:c19-1:history':[...bad,reading(),reading()], 'ielts-mock:c19-2:history':'unparseable', 'ielts-mock:c19-3:history':{}, 'ielts-mock:writing-history:c18-writing-3':[null,{...writing,task1Words:42},writing], unknown:[reading()]};
  assert.equal(buildRecords(source).length,2);
  assert.equal(buildRecords({'ielts-mock:c19-1:history':[{...reading(),durationSeconds:undefined}]}).length,1);
  assert.deepEqual(buildRecords({}),[]);
  assert.deepEqual(groupRecords([]),[]);
  assert.deepEqual(filterRecords([],'Reading'),[]);
});
test('Reading duration supports legacy drafts, expiry and clock bounds',()=>{
  const d:C19Draft={id:'dummy',startedAt:1000000,deadline:4600000,answers:Array(40).fill(''),review:[],current:1,page:1};
  assert.equal(validDraft(d),true);
  assert.equal(validDraft({...d,startedAt:undefined}),true);
  for(const startedAt of [NaN,Infinity,-1,4600001,'bad',null])assert.equal(validDraft({...d,startedAt}),false);
  assert.equal(readingTiming(d,2970000).durationSeconds,1970);
  assert.equal(readingTiming({...d,startedAt:undefined},2970000).durationSeconds,1970);
  assert.deepEqual(readingTiming(d,5000000),{date:new Date(d.deadline).toISOString(),durationSeconds:3600});
  assert.equal(readingTiming(d,0).durationSeconds,0);
  assert.equal(readingTiming({...d,startedAt:1},4600000).durationSeconds,3600);
});

test('every Reading and Writing test contributes through its existing history key',()=>{
  assert.equal(recordSources.length,16);
  const all=buildRecords(Object.fromEntries(recordSources.map(source=>[source.historyKey,[source.skill==='Reading'?reading():writing]])));
  assert.equal(all.length,16);
  assert.equal(filterRecords(all,'Reading').length,8);
  assert.equal(filterRecords(all,'Writing').length,8);
});
