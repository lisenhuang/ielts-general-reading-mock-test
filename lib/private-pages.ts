export function isPrivatePage(name: string): boolean {
  return /^(reading-(0[1-9]|1[0-3])|answer-key)\.jpg$/.test(name);
}
