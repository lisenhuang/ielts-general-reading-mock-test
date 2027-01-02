import {wordCount,type WritingAttempt} from '../lib/writing';
import {criterionKeys,overallBand,writingEstimateModel,type WritingEstimate} from '../lib/estimate';
import type {WritingExamples} from '../lib/examples';

export function syntheticExamples(id='c19-writing-1'):WritingExamples {
 return {id,tasks:([1,2] as const).map(task=>{
  const paragraphs=['Dear practice reader,\nThis is a synthetic example for interface testing.', 'First, a clear main point helps the reader follow the message.', 'Next, a specific detail supports the main point and explains its purpose.', 'Another short paragraph provides an invented example and a useful explanation.', 'Finally, the response closes with a clear summary.\nBest wishes,\nPractice candidate'];
  return {task,band:7,wordCount:wordCount(paragraphs.join('\n')),paragraphs,notes:paragraphs.map((_,i)=>({n:i+1,title:['Opening','Main point','Supporting detail','Development','Closing'][i],text:'Explain one idea clearly and connect it to the purpose of this synthetic response.'})),keyPhrases:['First of all','For example','In addition','As a result','In my view','To conclude']};
 })};
}
export function syntheticEstimate(texts:{1:string;2:string}={1:'Synthetic letter.',2:'Synthetic essay.'}):WritingEstimate {
 return {overall:overallBand(6,6.5),tasks:([1,2] as const).map(task=>({task,band:task===1?6:6.5,wordCount:wordCount(texts[task]),underlength:wordCount(texts[task])<(task===1?150:250),criteria:{task:6,coherence:6.5,lexical:6,grammar:task===1?6:6.5},reasons:Object.fromEntries(criterionKeys.map(k=>[k,`The synthetic response demonstrates ${k} with room for clearer development.`])) as WritingEstimate['tasks'][number]['reasons'],topFixes:['Develop the main point with a specific example.','Link the supporting details more clearly.','Check verb agreement and punctuation.']})),estimatedAt:'2027-01-02T10:00:00.000Z',model:writingEstimateModel};
}
export function syntheticAttempt():WritingAttempt {
 const texts={1:`Dear Manager,

I am writing about the stand mixer I bought at your kitchen shop last Tuesday. I used it to make a cake on Saturday but something went wrong. The two speed buttons does not work. The machine starts at the highest speed as soon as I turn it on, so flour goes all over the kitchen.

I need it back very fast. My sister and I are baking sixty small cakes for a school fair on Friday. Also, the box is still in my car. I can bring the mixer and the receipt to your shop on Monday afternoon.

Could you do something about it? A friend told me that your shop has a workshop at the back. If the repair will take more than a few days, I would be happy to borrow another machine until mine is ready. Please let me know by email.

Yours faithfully,
Alex Green`,
 2:`Some public libraries now lend tools as well as books. I think this is a good thing because tools can be expensive and people do not use them very often.

For example, last month I wanted to put up two shelves in my kitchen. I bought a drill for this job and only used it for ten minutes. It is now in a box under my bed. If the library had a drill I could borrow, I would have saved money. This is good for the environment too.

Another reason is that a tool library can bring people together. Some neighbours knows how to fix chairs or build a table. They could show other people what to do on a Saturday morning. The library near my house already has a large room for groups and it is empty most weekends. People could bring a broken chair there and take it home in the afternoon, ready to use again at dinner.

On the other hand, some tools are dangerous and there can be problems if someone gets hurt. A new user may not know how to use a saw. I think the library should give people some information first. Also, staff would need to check that the tools still work when people return them.

In conclusion, I support lending tools because it can help people to save money and learn new skills from their neighbours. Libraries could start with a few simple tools and ask users which ones they want to borrow next.`};
 return {id:'synthetic-band-review',date:'2027-01-02T09:00:00Z',durationSeconds:2400,texts,task1Words:wordCount(texts[1]),task2Words:wordCount(texts[2]),annotations:[],estimate:syntheticEstimate(texts)};
}

export function syntheticAdvisedEstimate(texts=syntheticAttempt().texts):WritingEstimate {
 const estimate=syntheticEstimate(texts);
 estimate.tasks[0].advice={
  weaknesses:{
   task:{quote:'Could you do something about it?',issue:'The manager has to guess whether you want a repair or a replacement.'},
   coherence:{quote:'Also, the box is still in my car.',issue:'This interrupts the explanation of why you need the mixer before Friday.'},
   lexical:{quote:'very fast',issue:'Use a deadline to tell the shop exactly how urgent the repair is.'},
   grammar:{quote:'buttons does not work',issue:'The plural subject “buttons” needs the auxiliary “do”.'}
  },
  rewrites:[
   {original:'The two speed buttons does not work.',improved:'Neither speed button works.',why:'“Neither” takes a singular noun and verb and makes clear that both buttons have failed.'},
   {original:'I need it back very fast.',improved:'Could you return the mixer by Thursday so I can bake for the school fair?',why:'A polite request connects a clear deadline to the reason for it.'}
  ],
  vocabulary:[
   {original:'something went wrong',improved:'the speed control failed'},
   {original:'goes all over the kitchen',improved:'scatters across the kitchen'},
   {original:'do something about it',improved:'arrange a repair'}
  ],
  structure:'Open with the fault and the repair you want. Keep the fair and its deadline together, then close with your Monday drop-off and a request for a loan mixer.',
  nextSteps:['Rewrite your opening in two sentences. Name the mixer, the fault and the action you want.','Circle every subject in the letter and check its verb, starting with “buttons”.']
 };
 estimate.tasks[1].advice={
  weaknesses:{
   task:{quote:'This is good for the environment too.',issue:'The environmental claim needs an explanation of how sharing a drill reduces waste.'},
   coherence:{quote:'Also, staff would need to check',issue:'Connect equipment checks to the safety concern at the start of the paragraph.'},
   lexical:{quote:'a good thing',issue:'Name the practical benefit of lending tools in your opening claim.'},
   grammar:{quote:'Some neighbours knows',issue:'The plural subject “neighbours” needs the base form “know”.'}
  },
  rewrites:[
   {original:'Some neighbours knows how to fix chairs or build a table.',improved:'Some neighbours know how to repair chairs or build a table.',why:'Match the verb to the plural subject and choose a precise verb for the skill.'},
   {original:'This is good for the environment too.',improved:'When neighbours share one drill, fewer households buy tools that sit unused.',why:'The drill example now shows why sharing can reduce waste.'}
  ],
  vocabulary:[{original:'a good thing',improved:'a practical way to cut costs'},{original:'give people some information',improved:'offer a safety briefing'}],
  structure:'Develop the drill example before moving on to community workshops. Pair each safety risk with a safeguard in the final body paragraph.',
  nextSteps:['Write two sentences linking the unused drill to waste. Check that the second explains the first.','Replace each use of “good” with a specific benefit for library users.']
 };
 estimate.advice={
  priorities:['Explain how sharing tools reduces waste in Task 2.','Ask the shop for a specific repair and return date in Task 1.','Check plural subjects against their verbs in both responses.'],
  band7Gap:'Your position on lending tools is clear, but the environmental claim needs support. The letter needs a precise request, and repeated agreement errors in both tasks reduce accuracy.'
 };
 return estimate;
}
