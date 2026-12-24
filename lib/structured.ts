export type TaskType = 'tfng' | 'ynng' | 'matching' | 'mcq' | 'completion' | 'short';
export interface Option { value: string; text: string }
export interface Block { kind: 'heading' | 'subheading' | 'paragraph' | 'list' | 'table'; text?: string; label?: string; items?: string[]; rows?: string[][] }
export interface Question { number: number; prompt: string; options?: Option[] }
export interface Group { type: TaskType; instruction: string; title?: string; options?: Option[]; questions: Question[]; blocks?: Block[] }
export interface StructuredContent { sections: { blocks: Block[]; groups: Group[] }[] }
export interface Annotation { id: string; anchor: string; start: number; end: number; note?: string }
export const partFor = (number: number) => number <= 14 ? 0 : number <= 27 ? 1 : 2;
export function annotationSegments(text: string, annotations: Annotation[]) {
  const points = [...new Set([0, text.length, ...annotations.flatMap(a => [Math.max(0, a.start), Math.min(text.length, a.end)])])].filter(n => n >= 0 && n <= text.length).sort((a, b) => a - b);
  return points.slice(0, -1).map((start, i) => ({ start, end: points[i + 1], text: text.slice(start, points[i + 1]), marked: annotations.some(a => a.start <= start && a.end >= points[i + 1]) }));
}
export function validateContent(value: unknown): asserts value is StructuredContent {
  const c = value as StructuredContent;
  const fail = () => { throw new Error('Invalid structured content'); };
  if (!c || !Array.isArray(c.sections) || c.sections.length !== 3) fail();
  let number = 1;
  const nonempty = (s: unknown) => typeof s === 'string' && !!s.trim();
  const blocks = (bs: Block[]) => {
    if (!Array.isArray(bs) || !bs.length) fail();
    bs.forEach(b => {
      if (!['heading', 'subheading', 'paragraph', 'list', 'table'].includes(b.kind)) fail();
      if (b.kind === 'list' ? !b.items?.length || !b.items.every(nonempty) : b.kind === 'table' ? !b.rows?.length || !b.rows.every(r => r.length && r.every(nonempty)) : !nonempty(b.text)) fail();
    });
  };
  c.sections.forEach((s, si) => {
    blocks(s.blocks);
    if (!Array.isArray(s.groups) || !s.groups.length || s.groups.flatMap(g => g.questions).length !== [14, 13, 13][si]) fail();
    s.groups.forEach(g => {
      if (!['tfng', 'ynng', 'matching', 'mcq', 'completion', 'short'].includes(g.type) || !nonempty(g.instruction) || !g.questions?.length) fail();
      if (g.blocks) blocks(g.blocks);
      g.questions.forEach(q => {
        if (q.number !== number++ || !nonempty(q.prompt)) fail();
        if (g.type === 'mcq' || g.type === 'matching') {
          const opts = q.options || g.options;
          if (!opts?.length || !opts.every(o => nonempty(o.value) && nonempty(o.text)) || new Set(opts.map(o => o.value)).size !== opts.length) fail();
        }
        if (g.type === 'completion') {
          const source = g.blocks ? JSON.stringify(g.blocks) : q.prompt;
          if (source.split(`{{${q.number}}}`).length !== 2) fail();
        }
      });
    });
  });
  if (/ieltsxpress|watermark/i.test(JSON.stringify(c))) fail();
}
