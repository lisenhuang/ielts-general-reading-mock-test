import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceBlock } from '../lib/evidence';
import type { Block } from '../lib/structured';
const blocks: Block[] = [{kind:'heading',text:'Dummy'}, ...Array.from({length:10},(_,i)=>({kind:'paragraph' as const,label:String.fromCharCode(65+i),text:'Synthetic paragraph'}))];
test('explicit evidence references resolve paragraph blocks, skipping headings',()=>{
 for(const text of ['Paragraph C','paragraph 3','3rd paragraph','third paragraph']) assert.equal(evidenceBlock(text,blocks),3);
 assert.equal(evidenceBlock('tenth paragraph',blocks),10);
 for(const text of ['No reference','Paragraph Z','paragraph 99','paragraph 0']) assert.equal(evidenceBlock(text,blocks),undefined);
});

import { blockText, listItemEvidence, validEvidence, locatedSegments } from '../lib/evidence';
import { optionReview } from '../lib/review';
test('evidence offsets reject invalid spans and preserve overlapping annotations',()=>{
 const sections=[{blocks:[{kind:'paragraph' as const,text:'One sentence. Two sentences.'}]}];
 const e={section:0,blockIndex:0,start:0,end:13,kind:'sentence'};
 assert.ok(validEvidence(e,sections));
 for(const patch of [{start:-1},{end:99},{end:0},{section:1},{blockIndex:3},{kind:'unknown'},{start:0.5}])assert.ok(!validEvidence({...e,...patch},sections));
 const segments=locatedSegments('abcdefgh',[{start:1,end:5,note:'Dummy'}],{start:3,end:7});
 assert.equal(segments.map(s=>s.text).join(''),'abcdefgh');assert.equal(segments.filter(s=>s.located).map(s=>s.text).join(''),'defg');assert.ok(segments.some(s=>s.located&&s.annotation?.note==='Dummy'));
});
test('review marks only selected results, never unselected correct options',()=>{
 const data={answers:[{answer:'A',explanation:'Dummy'}],selected:['B'],wrong:[1]};
 assert.equal(optionReview(data,[1],'A'),'');assert.equal(optionReview(data,[1],'B'),'review-selected-wrong');
 assert.equal(optionReview({...data,selected:['A'],wrong:[]},[1],'A'),'review-selected-correct');
 assert.equal(optionReview(null,[1],'A'),'');
});

test('list evidence uses newline-joined items and rejects invalid or empty spans',()=>{
 const block: Block={kind:'list',items:['Alpha item','Beta item','Gamma item']};
 const sections=[{blocks:[block]}];
 const joined=blockText(block)!;
 assert.equal(joined,'Alpha item\nBeta item\nGamma item');
 const e={section:0,blockIndex:0,start:11,end:20,kind:'sentence'};
 assert.ok(validEvidence(e,sections));
 assert.equal(joined.slice(e.start,e.end),block.items![1]);
 assert.ok(validEvidence({...e,start:13,end:17},sections));
 assert.ok(validEvidence({...e,start:6,end:15},sections));
 for(const patch of [{start:-1},{end:joined.length+1},{end:11},{end:10},{start:10,end:11},{start:11.5}]) {
  assert.equal(validEvidence({...e,...patch},sections),false);
 }
 for(const items of [[],[''],['',''],['   ']]) {
  assert.equal(validEvidence({...e,start:0,end:1},[{blocks:[{kind:'list',items}]}]),false);
 }
 assert.equal(validEvidence(e,[{blocks:[{kind:'list'}]}]),false);
});

test('list evidence clips whole, partial and cross-item spans while preserving annotations',()=>{
 const items=['Alpha item','Beta item','Gamma item'];
 assert.deepEqual(listItemEvidence(items,{start:11,end:20}),[undefined,{start:0,end:9},undefined]);
 assert.deepEqual(listItemEvidence(items,{start:13,end:17}),[undefined,{start:2,end:6},undefined]);
 assert.deepEqual(listItemEvidence(items,{start:6,end:24}),[{start:6,end:10},{start:0,end:9},{start:0,end:3}]);
 assert.deepEqual(listItemEvidence(items,{start:10,end:11}),[undefined,undefined,undefined]);
 assert.deepEqual(listItemEvidence(items),[undefined,undefined,undefined]);
 assert.deepEqual(listItemEvidence(['A','','B'],{start:0,end:4}),[{start:0,end:1},undefined,{start:0,end:1}]);
 const evidence=listItemEvidence(items,{start:13,end:17})[1];
 const segments=locatedSegments(items[1],[{start:1,end:4,note:'Dummy note'},{start:6,end:9}],evidence);
 assert.equal(segments.map(s=>s.text).join(''),items[1]);
 assert.equal(segments.filter(s=>s.located).map(s=>s.text).join(''),'ta i');
 assert.ok(segments.some(s=>s.located&&s.annotation?.note==='Dummy note'));
 assert.ok(segments.some(s=>!s.located&&s.annotation?.note==='Dummy note'));
 assert.ok(segments.some(s=>!s.located&&s.annotation&&!s.annotation.note));
});
