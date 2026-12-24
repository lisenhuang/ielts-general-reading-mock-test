export function optionReview(data: {selected:string[];wrong:number[]} | null, numbers: number[], value: string) {
 if (!data) return '';
 const selected = numbers.filter(n => data.selected[n-1]?.trim().toLowerCase() === value.trim().toLowerCase());
 if (!selected.length) return '';
 return selected.some(n=>!data.wrong.includes(n)) ? 'review-selected-correct' : 'review-selected-wrong';
}
