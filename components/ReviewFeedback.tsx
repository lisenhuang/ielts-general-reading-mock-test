'use client';
import { createContext, useContext } from 'react';
export interface ReviewAnswer { answer: string; explanation: string; accepted?: string[] }
export interface ReviewData { answers: ReviewAnswer[]; selected: string[]; wrong: number[]; evidence?: { section: number; blockIndex: number } }
export const ReviewContext = createContext<ReviewData | null>(null);
export function useReview() { return useContext(ReviewContext); }
export function optionReview(data: ReviewData | null, numbers: number[], value: string) {
  if (!data) return '';
  const equal = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const correct = numbers.some(n => (!data.wrong.includes(n) && equal(data.selected[n-1], value)) || [data.answers[n-1].answer, ...(data.answers[n-1].accepted || [])].some(a => equal(a,value)));
  const selected = numbers.some(n => equal(data.selected[n-1], value));
  return `${correct ? 'review-correct-option' : ''} ${selected ? correct ? 'review-selected-correct' : 'review-selected-wrong' : ''}`;
}
export function ReviewFeedback({ number }: { number: number }) {
  const data = useReview();
  if (!data) return null;
  const entry = data.answers[number-1];
  return <span className="review-feedback"><details><summary>解析 Explanation <span className="sr-only">for question {number}</span></summary><span className={data.wrong.includes(number) ? 'review-wrong' : 'review-right'}>Your answer: {data.selected[number-1] || '(blank)'} {data.wrong.includes(number) ? '✗' : '✓'}</span><span className="review-right">Correct answer: {entry.answer}</span><span>{entry.explanation || 'No explanation available for this saved attempt.'}</span></details></span>;
}

export function selectedReview(data: ReviewData | null, number: number) { return data ? data.wrong.includes(number) ? "review-selected-wrong" : "review-selected-correct" : ""; }
