import type { TestContent } from './tests';
import type { StructuredContent, TaskType } from './structured';
/** Original practice data adapted to the same read-only layout as private tests. */
export function reviewContent(content: TestContent): StructuredContent {
  const types: Record<string,TaskType> = { 'multiple-choice':'mcq', 'true-false-not-given':'tfng', 'yes-no-not-given':'ynng', matching:'matching', completion:'completion', 'short-answer':'short' };
  const opts = (values?: string[]) => values?.map(value=>({value,text:value}));
  return {sections:content.sections.map(s=>({blocks:[{kind:'heading',text:s.passageTitle || s.title},...s.passage.split(/\n\s*\n/).filter(Boolean).map(text=>{const match=/^([A-Z])(?:\n| — )/.exec(text);return {kind:'paragraph' as const,text:match?text.slice(match[0].length):text,...(match?{label:match[1]}:{})};})],groups:s.questionGroups.map(g=>({type:types[g.type],instruction:g.instruction,matchingStyle:g.matchingStyle,options:opts(g.options),questions:g.questions.map(q=>({number:q.number,prompt:g.type==='completion'?q.prompt.replace(/_{3,}|\{\{answer\}\}/,`{{${q.number}}}`):q.prompt,options:opts(q.options)}))}))}))};
}
