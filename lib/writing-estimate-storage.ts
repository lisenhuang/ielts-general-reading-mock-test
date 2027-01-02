import {readWritingHistory,validWritingHistory,writingKey,type WritingAttempt} from './writing';
import {cleanEstimateAdvice,validEstimate,type WritingEstimate} from './estimate';
export function saveWritingEstimate(storage:Pick<Storage,'getItem'|'setItem'>,testId:string,attemptId:string,estimate:WritingEstimate):WritingAttempt {
 const key=writingKey(testId,'history');
 const history=readWritingHistory(JSON.parse(storage.getItem(key)||'[]'),'merge');
 const current=history.find(a=>a.id===attemptId);
 if(!current)throw new Error('This attempt is no longer saved');
 const cleaned=cleanEstimateAdvice(estimate,current.texts);
 if(!validEstimate(cleaned))throw new Error('Invalid estimate');
 const next={...current,estimate:cleaned};
 if(!validWritingHistory([next]))throw new Error('Estimate does not match the saved writing');
 storage.setItem(key,JSON.stringify(history.map(a=>a.id===attemptId?next:a)));
 return next;
}
