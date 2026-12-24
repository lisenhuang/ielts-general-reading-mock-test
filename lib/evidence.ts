import type { Block } from './structured';
/** Resolve an explicit paragraph reference; never infer evidence from answer text. */
export function evidenceBlock(explanation: string, blocks: Block[]): number | undefined {
  const label = /\bparagraph\s+([a-z])\b/i.exec(explanation)?.[1];
  if (label) {
    const index = blocks.findIndex(b => b.kind === 'paragraph' && b.label?.toLowerCase() === label.toLowerCase());
    return index < 0 ? undefined : index;
  }
  const words = ['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'];
  const numeric = /\bparagraph\s+(\d+)\b|\b(\d+)(?:st|nd|rd|th)\s+paragraph\b|第\s*(\d+)\s*段/i.exec(explanation);
  const ordinal = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+paragraph\b/i.exec(explanation);
  const chinese = /第([一二三四五六七八九十])段/.exec(explanation);
  const n = numeric ? Number(numeric[1] || numeric[2] || numeric[3]) : ordinal ? words.indexOf(ordinal[1].toLowerCase()) + 1 : chinese ? '一二三四五六七八九十'.indexOf(chinese[1]) + 1 : 0;
  return blocks.map((b,i)=>({b,i})).filter(({b})=>b.kind === 'paragraph')[n-1]?.i;
}

export interface Evidence { section: number; blockIndex: number; start: number; end: number; kind: 'sentence' | 'paragraph' | 'absence' }
export function validEvidence(value: unknown, sections: {blocks: Block[]}[]): value is Evidence {
 const e = value as Evidence;
 const text = sections[e?.section]?.blocks[e?.blockIndex]?.text;
 return !!e && [e.section,e.blockIndex,e.start,e.end].every(Number.isInteger) && ['sentence','paragraph','absence'].includes(e.kind) && typeof text === 'string' && e.start >= 0 && e.start < e.end && e.end <= text.length && !!text.slice(e.start,e.end).trim();
}
/** Split at both evidence and annotation boundaries, preserving overlapping notes. */
export function locatedSegments(text: string, annotations: {start:number;end:number;note?:string}[], evidence?: Pick<Evidence,'start'|'end'>) {
 const cuts = [...new Set([0,text.length,...annotations.flatMap(a=>[a.start,a.end]),...(evidence?[evidence.start,evidence.end]:[])])].filter(n=>n>=0&&n<=text.length).sort((a,b)=>a-b);
 return cuts.slice(0,-1).map((start,i)=>({start,end:cuts[i+1],text:text.slice(start,cuts[i+1]),located:!!evidence&&start>=evidence.start&&cuts[i+1]<=evidence.end,annotation:annotations.find(a=>a.start<=start&&a.end>=cuts[i+1])}));
}
