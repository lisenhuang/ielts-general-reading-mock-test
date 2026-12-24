import practice1 from './tests/practice-1.json';
import practice2 from './tests/practice-2.json';

export const TESTS = [
  { id: 'practice-1', label: 'Practice Test 1', title: 'General Training Reading — Practice Test 1', topics: 'Community services · Museum work · Public seating' },
  { id: 'practice-2', label: 'Practice Test 2', title: 'General Training Reading — Practice Test 2', topics: 'Local activities · Nursery work · Rainfall records' },
] as const;
export type TestId = typeof TESTS[number]['id'];
export const TYPES = ['multiple-choice', 'true-false-not-given', 'yes-no-not-given', 'matching', 'completion', 'short-answer'] as const;
export type QuestionType = typeof TYPES[number];
export interface Question { number: number; prompt: string; options?: string[]; answer: string; alternatives?: string[]; explanation?: string; evidence?: string }
export interface QuestionGroup { matchingStyle?: 'table' | 'dropdown' | 'bank'; instruction: string; type: QuestionType; options?: string[]; questions: Question[] }
export interface Section { id: string; title: string; instructions: string; passageTitle: string; passage: string; questionGroups: QuestionGroup[] }
export interface TestContent { id: TestId; title: string; sections: Section[] }
export const BUILT_IN_TESTS: Record<TestId, TestContent> = { 'practice-1': practice1 as TestContent, 'practice-2': practice2 as TestContent };
export const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
export function isCorrect(question: Question, answer: string) {
  return !!normalize(answer) && [question.answer, ...(question.alternatives ?? [])].some(a => normalize(a) === normalize(answer));
}
export const allQuestions = (content: TestContent) => content.sections.flatMap(s => s.questionGroups.flatMap(g => g.questions));
export function choices(group: QuestionGroup, question: Question): string[] {
  if (group.type === 'true-false-not-given') return ['TRUE', 'FALSE', 'NOT GIVEN'];
  if (group.type === 'yes-no-not-given') return ['YES', 'NO', 'NOT GIVEN'];
  return (group.type === 'matching' ? group.options : question.options) ?? [];
}
export function template(id: TestId) {
  let number = 0;
  return { id, title: '', sections: [14, 13, 13].map((count, i) => ({ id: `part-${i + 1}`, title: '', instructions: '', passageTitle: '', passage: '', questionGroups: [{ instruction: '', type: 'completion', questions: Array.from({ length: count }, () => ({ number: ++number, prompt: '', answer: '', alternatives: [], explanation: '', evidence: '' })) }] })) };
}
export function validateContent(input: unknown, id: TestId): { content?: TestContent; errors: string[] } {
  const errors: string[] = [];
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const string = (v: unknown, path: string, required = false): string => {
    if (typeof v !== 'string') { errors.push(`${path} must be a string.`); return ''; }
    if (required && !v.trim()) errors.push(`${path} must not be empty.`);
    return v;
  };
  const strings = (v: unknown, path: string): string[] | undefined => {
    if (v === undefined) return undefined;
    if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !x.trim())) { errors.push(`${path} must be an array of non-empty strings.`); return []; }
    if (new Set(v.map(normalize)).size !== v.length) errors.push(`${path} contains duplicate choices.`);
    return v;
  };
  if (!object(input)) return { errors: ['The JSON root must be an object.'] };
  if (input.id !== id) errors.push(`id must be "${id}" for this slot.`);
  const title = string(input.title, 'title', true);
  if (!Array.isArray(input.sections) || input.sections.length !== 3) return { errors: [...errors, 'Exactly 3 sections are required.'] };
  const numbers: number[] = [];
  const sections: Section[] = input.sections.map((s: unknown, si: number) => {
    const path = `Section ${si + 1}`;
    if (!object(s)) { errors.push(`${path} must be an object.`); s = {}; }
    const section = s as Record<string, unknown>;
    const result: Section = { id: string(section.id, `${path} id`, true), title: string(section.title, `${path} title`, true), instructions: string(section.instructions, `${path} instructions`), passageTitle: string(section.passageTitle, `${path} passageTitle`), passage: string(section.passage, `${path} passage`, true), questionGroups: [] };
    if (!Array.isArray(section.questionGroups) || !section.questionGroups.length) { errors.push(`${path} needs at least one question group.`); return result; }
    result.questionGroups = section.questionGroups.map((g: unknown, gi: number) => {
      const gp = `${path}, group ${gi + 1}`;
      if (!object(g)) { errors.push(`${gp} must be an object.`); g = {}; }
      const group = g as Record<string, unknown>;
      if (!TYPES.includes(group.type as QuestionType)) errors.push(`${gp} has an unsupported type. Supported types: ${TYPES.join(', ')}.`);
      const output: QuestionGroup = { instruction: string(group.instruction, `${gp} instruction`), type: group.type as QuestionType, options: strings(group.options, `${gp} options`), questions: [] };
      if (output.type === 'matching' && !output.options?.length) errors.push(`${gp} matching needs shared options.`);
      if (!Array.isArray(group.questions) || !group.questions.length) { errors.push(`${gp} needs questions.`); return output; }
      output.questions = group.questions.map((q: unknown) => {
        if (!object(q)) { errors.push(`${gp} question must be an object.`); q = {}; }
        const question = q as Record<string, unknown>;
        const qp = `${gp}, question ${question.number}`;
        if (!Number.isInteger(question.number) || Number(question.number) < 1 || Number(question.number) > 40) errors.push(`${qp}: number must be an integer from 1 to 40.`);
        numbers.push(Number(question.number));
        const item: Question = { number: Number(question.number), prompt: string(question.prompt, `${qp} prompt`, true), answer: string(question.answer, `${qp} answer`, true), options: strings(question.options, `${qp} options`), alternatives: strings(question.alternatives, `${qp} alternatives`) };
        for (const key of ['explanation', 'evidence'] as const) if (question[key] !== undefined) item[key] = string(question[key], `${qp} ${key}`);
        if (!item.explanation?.trim()) errors.push(`${qp} needs an explanation.`);
        if (['completion', 'short-answer'].includes(output.type) && !Array.isArray(question.alternatives)) errors.push(`${qp} typed answers need an alternatives array (which may be empty).`);
        if (output.type === 'multiple-choice' && (item.options?.length ?? 0) < 2) errors.push(`${qp} needs at least two options.`);
        if (['multiple-choice', 'matching', 'true-false-not-given', 'yes-no-not-given'].includes(output.type) && item.answer && !choices(output, item).some(c => normalize(c) === normalize(item.answer))) errors.push(`${qp} answer must match one of its options (use the complete option string).`);
        return item;
      });
      return output;
    });
    return result;
  });
  if (new Set(sections.map(s => s.id)).size !== 3) errors.push('Section ids must be unique.');
  if (numbers.length !== 40 || new Set(numbers).size !== 40 || numbers.some((n, i) => n !== i + 1)) errors.push('Exactly 40 questions numbered 1–40 in order are required, with no duplicates or gaps.');
  return errors.length ? { errors } : { content: { id, title, sections }, errors };
}
