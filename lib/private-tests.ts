export const privateTests = {
  'c19-1': { title: 'Cambridge IELTS 19 — General Training Reading — Test 1 (C19-1)', directory: 'c19-test1', env: 'C19', book: 19, testNumber: 1 },
  'c19-2': { title: 'Cambridge IELTS 19 — General Training Reading — Test 2 (C19-2)', directory: 'c19-test2', env: 'C19T2', book: 19, testNumber: 2 },
  'c19-3': { title: 'Cambridge IELTS 19 — General Training Reading — Test 3 (C19-3)', directory: 'c19-test3', env: 'C19T3', book: 19, testNumber: 3 },
  'c19-4': { title: 'Cambridge IELTS 19 — General Training Reading — Test 4 (C19-4)', directory: 'c19-test4', env: 'C19T4', book: 19, testNumber: 4 },
  'c18-1': { title: 'Cambridge IELTS 18 — General Training Reading — Test 1 (C18-1)', directory: 'c18-test1', env: 'C18', book: 18, testNumber: 1 },
  'c18-2': { title: 'Cambridge IELTS 18 — General Training Reading — Test 2 (C18-2)', directory: 'c18-test2', env: 'C18T2', book: 18, testNumber: 2 },
  'c18-3': { title: 'Cambridge IELTS 18 — General Training Reading — Test 3 (C18-3)', directory: 'c18-test3', env: 'C18T3', book: 18, testNumber: 3 },
  'c18-4': { title: 'Cambridge IELTS 18 — General Training Reading — Test 4 (C18-4)', directory: 'c18-test4', env: 'C18T4', book: 18, testNumber: 4 },
} as const;
export type PrivateTestId = keyof typeof privateTests;
export const privateTestIds = ['c19-1', 'c19-2', 'c19-3', 'c19-4', 'c18-1', 'c18-2', 'c18-3', 'c18-4'] as const satisfies readonly PrivateTestId[];
export function isPrivateTestId(id: string): id is PrivateTestId {
  return Object.prototype.hasOwnProperty.call(privateTests, id);
}
export const privateKey = (id: PrivateTestId, kind: string) => `ielts-mock:${id}:${kind}`;
