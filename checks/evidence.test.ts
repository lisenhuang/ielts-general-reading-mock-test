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
