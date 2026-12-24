import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readingBand } from '../lib/band';
test('General Training approximate bands: every boundary, both sides, and all 41 scores',()=>{
  const ranges = [[0,1,1],[2,3,1.5],[4,5,2],[6,8,2.5],[9,11,3],[12,14,3.5],[15,18,4],[19,22,4.5],[23,26,5],[27,29,5.5],[30,31,6],[32,33,6.5],[34,35,7],[36,36,7.5],[37,38,8],[39,39,8.5],[40,40,9]];
  for(const [lo,hi,band] of ranges) for(let score=lo;score<=hi;score++) assert.equal(readingBand(score),band,`score ${score}`);
  for(const invalid of [-1,41,NaN,Infinity,0.5]) assert.throws(()=>readingBand(invalid),RangeError);
});
