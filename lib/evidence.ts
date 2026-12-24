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
