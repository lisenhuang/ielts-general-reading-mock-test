import {validWritingHistory,writingKey,type WritingAttempt} from './writing';
import {validEstimate,type WritingEstimate} from './estimate';
export function saveWritingEstimate(storage:Pick<Storage,'getItem'|'setItem'>,testId:string,attemptId:string,estimate:WritingEstimate):WritingAttempt {
 if(!validEstimate(estimate))throw new Error('Invalid estimate');
 const key=writingKey(testId,'history');
 const history:unknown=JSON.parse(storage.getItem(key)||'[]');
 if(!validWritingHistory(history))throw new Error('History could not be read');
 const current=history.find(a=>a.id===attemptId);
 if(!current)throw new Error('This attempt is no longer saved');
 const next={...current,estimate};
 if(!validWritingHistory([next]))throw new Error('Estimate does not match the saved writing');
 storage.setItem(key,JSON.stringify(history.map(a=>a.id===attemptId?next:a)));
 return next;
}
