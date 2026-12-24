import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceBlock } from '../lib/evidence';
import type { Block } from '../lib/structured';
const blocks: Block[] = [{kind:'heading',text:'Dummy'}, ...Array.from({length:10},(_,i)=>({kind:'paragraph' as const,label:String.fromCharCode(65+i),text:'Synthetic paragraph'}))];
test('explicit evidence references resolve paragraph blocks, skipping headings',()=>{
 for(const text of ['Paragraph C','paragraph 3','3rd paragraph','third paragraph','第3段','第三段']) assert.equal(evidenceBlock(text,blocks),3);
 assert.equal(evidenceBlock('tenth paragraph',blocks),10);
 for(const text of ['No reference','Paragraph Z','paragraph 99','paragraph 0']) assert.equal(evidenceBlock(text,blocks),undefined);
});

import { validEvidence, locatedSegments } from '../lib/evidence';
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
