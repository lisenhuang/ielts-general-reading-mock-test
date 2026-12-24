export type PrivateTestId = 'c19-1' | 'c18-1';
export const privateTests = {
  'c19-1': { title: 'Cambridge IELTS 19 — General Training Reading — Test 1 (C19-1)', directory: 'c19-test1', env: 'C19' },
  'c18-1': { title: 'Cambridge IELTS 18 — General Training Reading — Test 1 (C18-1)', directory: 'c18-test1', env: 'C18' },
} as const;
export const privateKey = (id: PrivateTestId, kind: string) => `ielts-mock:${id}:${kind}`;
