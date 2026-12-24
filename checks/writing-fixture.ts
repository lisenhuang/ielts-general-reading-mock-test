import {writingTests,type WritingContent} from '../lib/writing';
export function syntheticWriting(id='c19-writing-1'):WritingContent {
 return {id,title:writingTests[id].title,tasks:[{task:1,minutes:20,minWords:150,instructions:['Synthetic timing instruction.'],prompt:['Invented letter exercise for interface testing.','Respond to the dummy recipient.'],bullets:['Synthetic point alpha','Synthetic point beta','Synthetic point gamma'],question:[],closing:['Synthetic minimum guidance.','Dummy opening guidance.']},{task:2,minutes:40,minWords:250,instructions:['Synthetic essay instructions.'],prompt:['Invented essay topic for browser checks only.'],bullets:[],question:['Discuss this synthetic topic.'],closing:['Synthetic response guidance.']}]};
}
