/** Approximate General Training Reading conversion; varies by test version. */
export function readingBand(score: number): number {
  if (!Number.isInteger(score) || score < 0 || score > 40) throw new RangeError('Score must be an integer from 0 to 40');
  const thresholds = [[40,9],[39,8.5],[37,8],[36,7.5],[34,7],[32,6.5],[30,6],[27,5.5],[23,5],[19,4.5],[15,4],[12,3.5],[9,3],[6,2.5],[4,2],[2,1.5],[0,1]];
  return thresholds.find(([minimum]) => score >= minimum)![1];
}
